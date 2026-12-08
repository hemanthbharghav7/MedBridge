import express from 'express';
import pool from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  if (
    lat1 == null ||
    lon1 == null ||
    lat2 == null ||
    lon2 == null ||
    !Number.isFinite(Number(lat1)) ||
    !Number.isFinite(Number(lon1)) ||
    !Number.isFinite(Number(lat2)) ||
    !Number.isFinite(Number(lon2))
  ) {
    return null;
  }

  const toRad = (deg) => (Number(deg) * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLon = toRad(Number(lon2) - Number(lon1));
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * GET /api/network
 * Returns registered healthcare facilities with operational coordination summaries
 * (location, distance, shortage/surplus indicators, and transferable medicines).
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const search = typeof req.query?.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const cityFilter = typeof req.query?.city === 'string' ? req.query.city.trim().toLowerCase() : '';
    const stateFilter = typeof req.query?.state === 'string' ? req.query.state.trim().toLowerCase() : '';
    const medicineQuery =
      typeof req.query?.medicine === 'string' ? req.query.medicine.trim().toLowerCase() : '';
    const indicator = typeof req.query?.indicator === 'string' ? req.query.indicator.trim() : 'all';
    const maxDistanceKm =
      req.query?.maxDistanceKm && Number(req.query.maxDistanceKm) > 0
        ? Number(req.query.maxDistanceKm)
        : null;

    const [[facilityRows], [stockSummaryRows], [shortageRows]] = await Promise.all([
      pool.query(
        `SELECT id, facility_name, facility_type, pin_code, city, state, latitude, longitude
         FROM facilities
         WHERE is_active = TRUE
         ORDER BY facility_name ASC`,
      ),
      pool.query(
        `SELECT
           mb.facility_id,
           m.id AS medicine_id,
           m.medicine_code,
           m.medicine_name,
           m.strength,
           m.dosage_form,
           m.unit,
           COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity ELSE 0 END), 0) AS usable_qty,
           COALESCE(SUM(CASE WHEN DATEDIFF(mb.expiry_date, CURDATE()) >= 15 THEN mb.quantity ELSE 0 END), 0) AS transferable_eligible_qty,
           COALESCE(MIN(mb.min_threshold), m.default_min_threshold) AS min_threshold,
           MIN(CASE WHEN mb.quantity > 0 AND DATEDIFF(mb.expiry_date, CURDATE()) >= 15 THEN mb.expiry_date ELSE NULL END) AS nearest_expiry
         FROM medicine_batches mb
         INNER JOIN medicines m ON m.id = mb.medicine_id
         GROUP BY mb.facility_id, m.id, m.medicine_code, m.medicine_name, m.strength, m.dosage_form, m.unit, m.default_min_threshold`,
      ),
      pool.query(
        `SELECT facility_id, medicine_id, medicine_code, medicine_name, quantity_needed, unit, urgency
         FROM shortage_requests
         WHERE status = 'open'`,
      ),
    ]);

    const currentRow = facilityRows.find((f) => Number(f.id) === facilityId);
    if (!currentRow) {
      throw new AppError(404, 'FACILITY_NOT_FOUND', 'Current facility not found.');
    }

    const currentFacility = {
      id: Number(currentRow.id),
      facilityName: currentRow.facility_name,
      facilityType: currentRow.facility_type,
      pinCode: currentRow.pin_code,
      city: currentRow.city,
      state: currentRow.state,
      latitude: currentRow.latitude != null ? Number(currentRow.latitude) : null,
      longitude: currentRow.longitude != null ? Number(currentRow.longitude) : null,
    };

    const stockByFacility = new Map();
    for (const row of stockSummaryRows) {
      const fId = Number(row.facility_id);
      if (!stockByFacility.has(fId)) stockByFacility.set(fId, []);
      stockByFacility.get(fId).push(row);
    }

    const shortagesByFacility = new Map();
    for (const sr of shortageRows) {
      const fId = Number(sr.facility_id);
      if (!shortagesByFacility.has(fId)) shortagesByFacility.set(fId, []);
      shortagesByFacility.get(fId).push({
        medicineId: sr.medicine_id ? Number(sr.medicine_id) : null,
        medicineCode: sr.medicine_code || null,
        medicineName: sr.medicine_name,
        quantityNeeded: Number(sr.quantity_needed),
        unit: sr.unit || 'units',
        urgency: sr.urgency,
      });
    }

    let otherFacilities = facilityRows
      .filter((f) => Number(f.id) !== facilityId)
      .map((f) => {
        const fId = Number(f.id);
        const fLat = f.latitude != null ? Number(f.latitude) : null;
        const fLon = f.longitude != null ? Number(f.longitude) : null;
        const distanceKm = haversineDistanceKm(
          currentFacility.latitude,
          currentFacility.longitude,
          fLat,
          fLon,
        );

        const stockRows = stockByFacility.get(fId) || [];
        const availableMedicines = [];
        let lowStockCount = 0;

        for (const s of stockRows) {
          const usableQty = Number(s.usable_qty || 0);
          const minThreshold = Number(s.min_threshold || 20);
          const eligibleQty = Number(s.transferable_eligible_qty || 0);
          const surplusQty = Math.max(0, eligibleQty - minThreshold);

          if (usableQty <= minThreshold) {
            lowStockCount += 1;
          }
          if (surplusQty > 0) {
            availableMedicines.push({
              medicineId: Number(s.medicine_id),
              medicineCode:
                s.medicine_code || `MB-MED-${String(s.medicine_id).padStart(4, '0')}`,
              medicineName: s.medicine_name,
              strength: s.strength || null,
              dosageForm: s.dosage_form || null,
              unit: s.unit || 'units',
              transferableQuantity: surplusQty,
              nearestExpiryDate: s.nearest_expiry || null,
            });
          }
        }

        const openShortageNeeds = shortagesByFacility.get(fId) || [];
        const shortageCount = Math.max(lowStockCount, openShortageNeeds.length);
        const surplusCount = availableMedicines.length;

        return {
          id: fId,
          facilityName: f.facility_name,
          facilityType: f.facility_type,
          pinCode: f.pin_code,
          city: f.city,
          state: f.state,
          latitude: fLat,
          longitude: fLon,
          distanceKm,
          shortageCount,
          surplusCount,
          hasShortage: shortageCount > 0,
          hasSurplus: surplusCount > 0,
          availableMedicines,
          openShortageNeeds,
        };
      });

    if (search) {
      otherFacilities = otherFacilities.filter(
        (f) =>
          f.facilityName.toLowerCase().includes(search) ||
          f.city.toLowerCase().includes(search) ||
          f.state.toLowerCase().includes(search) ||
          f.pinCode.toLowerCase().includes(search) ||
          f.availableMedicines.some(
            (m) =>
              m.medicineName.toLowerCase().includes(search) ||
              m.medicineCode.toLowerCase().includes(search),
          ),
      );
    }

    if (cityFilter) {
      otherFacilities = otherFacilities.filter((f) =>
        f.city.toLowerCase().includes(cityFilter),
      );
    }
    if (stateFilter) {
      otherFacilities = otherFacilities.filter((f) =>
        f.state.toLowerCase().includes(stateFilter),
      );
    }
    if (medicineQuery) {
      otherFacilities = otherFacilities.filter((f) =>
        f.availableMedicines.some(
          (m) =>
            m.medicineName.toLowerCase().includes(medicineQuery) ||
            m.medicineCode.toLowerCase().includes(medicineQuery),
        ),
      );
    }
    if (indicator === 'surplus') {
      otherFacilities = otherFacilities.filter((f) => f.hasSurplus);
    } else if (indicator === 'shortage') {
      otherFacilities = otherFacilities.filter((f) => f.hasShortage);
    }
    if (maxDistanceKm !== null) {
      otherFacilities = otherFacilities.filter(
        (f) => f.distanceKm !== null && f.distanceKm <= maxDistanceKm,
      );
    }

    otherFacilities.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.distanceKm !== null) return -1;
      if (b.distanceKm !== null) return 1;
      return a.facilityName.localeCompare(b.facilityName);
    });

    return res.status(200).json({
      ok: true,
      currentFacility,
      facilities: otherFacilities,
    });
  }),
);

export default router;
