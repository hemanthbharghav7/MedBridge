import express from 'express';
import pool, { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';
import { haversineDistanceKm } from './networkRoutes.js';
import { logAuditEvent } from '../utils/auditLogger.js';

const router = express.Router();
router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

const CONSUMPTION_TYPES = "'consumption', 'dispensed', 'internal_usage'";

/**
 * GET /api/redistribution
 * Evaluates real surplus (accounting for usable stock, forecasted consumption,
 * safety reserve, incoming/outgoing transfers, and expiry >= 15 days) and matches
 * with facilities facing shortages of the same medicine_code, strength, and dosage form.
 * Never automatically executes transfers.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;

    const [
      [facilityRows],
      [batchRows],
      [consumptionRows],
      [activeTransferRows],
      [openShortageRows],
    ] = await Promise.all([
      pool.query(
        `SELECT id, facility_name, facility_type, city, state, pin_code, latitude, longitude
         FROM facilities
         WHERE is_active = TRUE`,
      ),
      pool.query(
        `SELECT
           mb.id AS batch_id,
           mb.facility_id,
           mb.medicine_id,
           m.medicine_code,
           m.medicine_name,
           m.strength,
           m.dosage_form,
           m.unit,
           mb.batch_number,
           mb.quantity,
           mb.min_threshold,
           mb.expiry_date,
           DATEDIFF(mb.expiry_date, CURDATE()) AS days_remaining
         FROM medicine_batches mb
         INNER JOIN medicines m ON m.id = mb.medicine_id
         WHERE mb.quantity > 0
         ORDER BY mb.expiry_date ASC`,
      ),
      pool.query(
        `SELECT
           facility_id,
           medicine_id,
           COALESCE(SUM(ABS(quantity)), 0) AS consumed_30d
         FROM stock_transactions
         WHERE transaction_type IN (${CONSUMPTION_TYPES})
           AND transaction_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         GROUP BY facility_id, medicine_id`,
      ),
      pool.query(
        `SELECT id, from_facility_id, to_facility_id, medicine_id, batch_id,
                COALESCE(quantity_approved, quantity_requested) AS qty, status
         FROM transfer_requests
         WHERE status IN ('suggested', 'awaiting_approval', 'approved', 'dispatched', 'pending', 'in_transit')`,
      ),
      pool.query(
        `SELECT facility_id, medicine_id, medicine_code, medicine_name, quantity_needed, urgency
         FROM shortage_requests
         WHERE status = 'open' AND medicine_id IS NOT NULL`,
      ),
    ]);

    const facilityMap = new Map(facilityRows.map((f) => [Number(f.id), f]));
    const consMap = new Map(
      consumptionRows.map((c) => [`${c.facility_id}-${c.medicine_id}`, Number(c.consumed_30d || 0)]),
    );

    const outgoingReserved = new Map();
    const incomingExpected = new Map();
    const existingProposalKeys = new Set();

    for (const tr of activeTransferRows) {
      const outKey = `${tr.from_facility_id}-${tr.medicine_id}`;
      const inKey = `${tr.to_facility_id}-${tr.medicine_id}`;
      outgoingReserved.set(outKey, (outgoingReserved.get(outKey) || 0) + Number(tr.qty || 0));
      incomingExpected.set(inKey, (incomingExpected.get(inKey) || 0) + Number(tr.qty || 0));
      existingProposalKeys.add(
        `${tr.from_facility_id}-${tr.to_facility_id}-${tr.medicine_id}-${tr.batch_id || 'any'}`,
      );
    }

    // Aggregate facility+medicine usable totals & eligible batches (daysRemaining >= 15)
    const facMedTotals = new Map();
    for (const b of batchRows) {
      const key = `${b.facility_id}-${b.medicine_id}`;
      if (!facMedTotals.has(key)) {
        facMedTotals.set(key, {
          facilityId: Number(b.facility_id),
          medicineId: Number(b.medicine_id),
          medicineCode:
            b.medicine_code || `MB-MED-${String(b.medicine_id).padStart(4, '0')}`,
          medicineName: b.medicine_name,
          strength: b.strength || null,
          dosageForm: b.dosage_form || null,
          unit: b.unit || 'units',
          usableTotal: 0,
          safetyReserve: Number(b.min_threshold || 20),
          eligibleBatches: [],
        });
      }
      const entry = facMedTotals.get(key);
      const days = Number(b.days_remaining);
      const qty = Number(b.quantity);
      if (days >= 0) {
        entry.usableTotal += qty;
      }
      if (days >= 15) {
        entry.eligibleBatches.push({
          batchId: Number(b.batch_id),
          batchNumber: b.batch_number,
          quantity: qty,
          expiryDate: b.expiry_date,
          daysRemaining: days,
        });
      }
    }

    // Identify surplus sources and shortage destinations per medicineId
    const sourcesByMed = new Map();
    const destsByMed = new Map();

    for (const entry of facMedTotals.values()) {
      const key = `${entry.facilityId}-${entry.medicineId}`;
      const forecast30d = consMap.get(key) || 0;
      const outRes = outgoingReserved.get(key) || 0;
      const inExp = incomingExpected.get(key) || 0;

      // Surplus accounts for usable inventory, forecasted 14d buffer consumption, safety reserve, and reserved transfers
      const expectedNearTermConsumption = Math.ceil((forecast30d / 30) * 14);
      const netSurplus =
        entry.usableTotal + inExp - entry.safetyReserve - expectedNearTermConsumption - outRes;

      if (netSurplus > 0 && entry.eligibleBatches.length > 0) {
        if (!sourcesByMed.has(entry.medicineId)) sourcesByMed.set(entry.medicineId, []);
        sourcesByMed.get(entry.medicineId).push({
          ...entry,
          netSurplus,
          forecast30d,
        });
      }

      const netDeficit = entry.safetyReserve + expectedNearTermConsumption - (entry.usableTotal + inExp);
      if (netDeficit > 0) {
        if (!destsByMed.has(entry.medicineId)) destsByMed.set(entry.medicineId, []);
        destsByMed.get(entry.medicineId).push({
          ...entry,
          requiredQty: netDeficit,
          sourceReason: 'Stock below safety reserve / projected demand',
        });
      }
    }

    // Add open shortage_requests as destination needs (even when destination has 0 inventory batches)
    for (const sr of openShortageRows) {
      const medId = Number(sr.medicine_id);
      const fId = Number(sr.facility_id);
      if (!destsByMed.has(medId)) destsByMed.set(medId, []);
      const existing = destsByMed.get(medId).find((d) => d.facilityId === fId);
      if (existing) {
        existing.requiredQty = Math.max(existing.requiredQty, Number(sr.quantity_needed));
        existing.sourceReason = `Open ${sr.urgency} shortage request posted`;
      } else {
        destsByMed.get(medId).push({
          facilityId: fId,
          medicineId: medId,
          medicineCode: sr.medicine_code || `MB-MED-${String(medId).padStart(4, '0')}`,
          medicineName: sr.medicine_name,
          strength: null,
          dosageForm: null,
          unit: 'units',
          requiredQty: Number(sr.quantity_needed),
          sourceReason: `Open ${sr.urgency} shortage request posted`,
        });
      }
    }

    const recommendations = [];

    for (const [medId, sources] of sourcesByMed.entries()) {
      const destinations = destsByMed.get(medId) || [];
      for (const src of sources) {
        for (const dst of destinations) {
          if (src.facilityId === dst.facilityId) continue;
          // Only show recommendations relevant to the logged-in facility
          if (src.facilityId !== facilityId && dst.facilityId !== facilityId) continue;

          const srcFac = facilityMap.get(src.facilityId);
          const dstFac = facilityMap.get(dst.facilityId);
          if (!srcFac || !dstFac) continue;

          const bestBatch = src.eligibleBatches[0]; // Earliest valid FEFO batch >= 15d
          const transferQty = Math.min(src.netSurplus, dst.requiredQty, bestBatch.quantity);
          if (transferQty <= 0) continue;

          const distanceKm = haversineDistanceKm(
            srcFac.latitude,
            srcFac.longitude,
            dstFac.latitude,
            dstFac.longitude,
          );
          const estimatedTravelMinutes =
            distanceKm !== null ? Math.max(15, Math.round((distanceKm / 38) * 60)) : null;

          const proposalKey = `${src.facilityId}-${dst.facilityId}-${medId}-${bestBatch.batchId}`;
          const alreadyProposed = existingProposalKeys.has(proposalKey);

          const nearExpiryNote =
            bestBatch.daysRemaining <= 90
              ? `Batch expires in ${bestBatch.daysRemaining}d—redistributing prevents wastage.`
              : `Sufficient shelf life (${bestBatch.daysRemaining}d remaining).`;

          recommendations.push({
            id: `${src.facilityId}-${dst.facilityId}-${medId}-${bestBatch.batchId}`,
            direction: src.facilityId === facilityId ? 'outgoing_surplus' : 'incoming_relief',
            sourceFacilityId: src.facilityId,
            sourceFacilityName: srcFac.facility_name,
            sourceCity: srcFac.city,
            destinationFacilityId: dst.facilityId,
            destinationFacilityName: dstFac.facility_name,
            destinationCity: dstFac.city,
            medicineId: medId,
            medicineCode: src.medicineCode,
            medicineName: src.medicineName,
            strength: src.strength,
            dosageForm: src.dosageForm,
            unit: src.unit,
            batchId: bestBatch.batchId,
            batchNumber: bestBatch.batchNumber,
            transferQuantity: transferQty,
            expiryDate: bestBatch.expiryDate,
            daysRemaining: bestBatch.daysRemaining,
            distanceKm,
            estimatedTravelMinutes,
            storageNote: 'Verify transport time & temperature/storage compatibility before dispatch.',
            reason: `${dst.sourceReason}. ${nearExpiryNote}`,
            alreadyProposed,
          });
        }
      }
    }

    recommendations.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
      return a.daysRemaining - b.daysRemaining;
    });

    return res.status(200).json({
      ok: true,
      recommendations,
    });
  }),
);

/**
 * POST /api/redistribution/propose
 * Creates a transfer proposal (status: 'pending') without executing stock movement.
 */
router.post(
  '/propose',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    const sourceFacilityId = Number(req.body?.sourceFacilityId);
    const destinationFacilityId = Number(req.body?.destinationFacilityId);
    const medicineId = Number(req.body?.medicineId);
    const batchId = req.body?.batchId ? Number(req.body.batchId) : null;
    const quantity = Number(req.body?.quantity);
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) || null : null;

    if (
      !Number.isInteger(sourceFacilityId) ||
      !Number.isInteger(destinationFacilityId) ||
      sourceFacilityId === destinationFacilityId
    ) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Source and destination facilities must differ.');
    }
    if (sourceFacilityId !== facilityId && destinationFacilityId !== facilityId) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'You can only propose transfers involving your own facility.',
      );
    }
    if (!Number.isInteger(medicineId) || medicineId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Valid medicineId and positive quantity are required.');
    }

    const proposal = await withTransaction(async (conn) => {
      if (batchId) {
        const [[batch]] = await conn.query(
          `SELECT id, quantity, DATEDIFF(expiry_date, CURDATE()) AS days_remaining
           FROM medicine_batches
           WHERE id = ? AND facility_id = ? AND medicine_id = ?
           LIMIT 1`,
          [batchId, sourceFacilityId, medicineId],
        );
        if (!batch) {
          throw new AppError(404, 'NOT_FOUND', 'Source batch not found.');
        }
        if (Number(batch.days_remaining) < 0) {
          throw new AppError(400, 'EXPIRED_BATCH', 'Cannot propose transfer of an expired batch.');
        }
        if (quantity > Number(batch.quantity)) {
          throw new AppError(
            400,
            'INSUFFICIENT_STOCK',
            `Requested quantity (${quantity}) exceeds batch available (${batch.quantity}).`,
          );
        }
      }

      const [existing] = await conn.query(
        `SELECT id FROM transfer_requests
         WHERE from_facility_id = ? AND to_facility_id = ? AND medicine_id = ?
           AND status IN ('suggested', 'awaiting_approval', 'approved', 'dispatched', 'pending', 'in_transit')
         LIMIT 1`,
        [sourceFacilityId, destinationFacilityId, medicineId],
      );
      if (existing.length > 0) {
        throw new AppError(
          409,
          'DUPLICATE_TRANSFER',
          'An active transfer proposal already exists between these facilities for this medicine.',
        );
      }

      const [insertRes] = await conn.query(
        `INSERT INTO transfer_requests
           (from_facility_id, to_facility_id, medicine_id, batch_id, requested_by,
            quantity_requested, urgency, status, reason)
         VALUES (?, ?, ?, ?, ?, ?, 'high', 'pending', ?)`,
        [
          sourceFacilityId,
          destinationFacilityId,
          medicineId,
          batchId,
          userId,
          quantity,
          reason || 'Recommended via MEDBRIDGE Surplus & Redistribution',
        ],
      );

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'TRANSFER_PROPOSED',
        entityType: 'transfer_request',
        entityId: insertRes.insertId,
        details: { sourceFacilityId, destinationFacilityId, medicineId, batchId, quantity },
        req,
      });

      return { id: Number(insertRes.insertId) };
    });

    return res.status(201).json({
      ok: true,
      message: `Transfer request #${proposal.id} created.`,
      transferId: proposal.id,
    });
  }),
);

/**
 * GET /api/redistribution/surplus
 * Returns:
 * - mySurplus: surplus stock posted by the current facility
 * - networkSurplus: available surplus stock posted by nearby facilities
 * - myBatches: active non-expired batches at the current facility (for posting/sending)
 * - nearbyFacilities: other active facilities with distance (for direct sending)
 */
router.get(
  '/surplus',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;

    const [[facilityRows], [surplusRows], [myBatchRows]] = await Promise.all([
      pool.query(
        `SELECT id, facility_name, facility_type, city, state, pin_code, latitude, longitude
         FROM facilities
         WHERE is_active = TRUE
         ORDER BY facility_name ASC`,
      ),
      pool.query(
        `SELECT sl.id, sl.facility_id, sl.medicine_id, sl.batch_id, sl.medicine_code,
                sl.medicine_name, sl.batch_number, DATE_FORMAT(sl.expiry_date, '%Y-%m-%d') AS expiry_date,
                DATEDIFF(sl.expiry_date, CURDATE()) AS days_remaining,
                sl.quantity_available, sl.unit, sl.notes, sl.status, sl.created_at,
                f.facility_name, f.facility_type, f.city, f.state, f.latitude, f.longitude,
                mb.quantity AS live_batch_quantity
         FROM surplus_listings sl
         INNER JOIN facilities f ON f.id = sl.facility_id
         INNER JOIN medicine_batches mb ON mb.id = sl.batch_id
         WHERE (sl.facility_id = ? AND sl.status IN ('available', 'claimed'))
            OR (sl.facility_id <> ? AND sl.status = 'available' AND mb.quantity > 0 AND sl.expiry_date >= CURDATE())
         ORDER BY sl.created_at DESC`,
        [facilityId, facilityId],
      ),
      pool.query(
        `SELECT mb.id AS batch_id, mb.medicine_id, m.medicine_code, m.medicine_name,
                mb.batch_number, mb.quantity, mb.unit,
                DATE_FORMAT(mb.expiry_date, '%Y-%m-%d') AS expiry_date,
                DATEDIFF(mb.expiry_date, CURDATE()) AS days_remaining
         FROM medicine_batches mb
         INNER JOIN medicines m ON m.id = mb.medicine_id
         WHERE mb.facility_id = ? AND mb.quantity > 0 AND mb.expiry_date >= CURDATE()
         ORDER BY mb.expiry_date ASC, m.medicine_name ASC`,
        [facilityId],
      ),
    ]);

    const currentFacility = facilityRows.find((f) => Number(f.id) === facilityId) || null;

    const nearbyFacilities = facilityRows
      .filter((f) => Number(f.id) !== facilityId)
      .map((f) => ({
        id: Number(f.id),
        facilityName: f.facility_name,
        facilityType: f.facility_type,
        city: f.city,
        state: f.state,
        distanceKm: haversineDistanceKm(currentFacility, f),
      }))
      .sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
        return a.facilityName.localeCompare(b.facilityName);
      });

    const mySurplus = [];
    const networkSurplus = [];

    for (const row of surplusRows) {
      const item = {
        id: Number(row.id),
        facilityId: Number(row.facility_id),
        facilityName: row.facility_name,
        facilityType: row.facility_type,
        location: `${row.city}, ${row.state}`,
        medicineId: Number(row.medicine_id),
        batchId: Number(row.batch_id),
        medicineCode: row.medicine_code || '',
        medicineName: row.medicine_name,
        batchNumber: row.batch_number,
        expiryDate: row.expiry_date,
        daysRemaining: Number(row.days_remaining),
        quantityAvailable: Math.min(Number(row.quantity_available), Number(row.live_batch_quantity)),
        unit: row.unit,
        notes: row.notes || null,
        status: row.status,
        distanceKm: haversineDistanceKm(currentFacility, row),
        createdAt: row.created_at,
      };

      if (item.facilityId === facilityId) {
        mySurplus.push(item);
      } else if (item.quantityAvailable > 0) {
        networkSurplus.push(item);
      }
    }

    networkSurplus.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
      return a.daysRemaining - b.daysRemaining;
    });

    return res.status(200).json({
      ok: true,
      mySurplus,
      networkSurplus,
      myBatches: myBatchRows.map((b) => ({
        batchId: Number(b.batch_id),
        medicineId: Number(b.medicine_id),
        medicineCode: b.medicine_code || '',
        medicineName: b.medicine_name,
        batchNumber: b.batch_number,
        quantity: Number(b.quantity),
        unit: b.unit,
        expiryDate: b.expiry_date,
        daysRemaining: Number(b.days_remaining),
      })),
      nearbyFacilities,
    });
  }),
);

/**
 * POST /api/redistribution/surplus
 * Lists extra or near-expiry stock from an active batch so nearby facilities can see and request it.
 */
router.post(
  '/surplus',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    const batchId = Number(req.body?.batchId);
    const quantityAvailable = Number(req.body?.quantityAvailable);
    const notes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) || null : null;

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please select a medicine batch.');
    }
    if (!Number.isInteger(quantityAvailable) || quantityAvailable <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Quantity to share must be greater than 0.');
    }

    const [[batch]] = await pool.query(
      `SELECT mb.id, mb.medicine_id, mb.batch_number, mb.quantity, mb.unit,
              DATE_FORMAT(mb.expiry_date, '%Y-%m-%d') AS expiry_date,
              DATEDIFF(mb.expiry_date, CURDATE()) AS days_remaining,
              m.medicine_code, m.medicine_name
       FROM medicine_batches mb
       INNER JOIN medicines m ON m.id = mb.medicine_id
       WHERE mb.id = ? AND mb.facility_id = ?
       LIMIT 1`,
      [batchId, facilityId],
    );

    if (!batch) {
      throw new AppError(404, 'NOT_FOUND', 'Selected medicine batch was not found.');
    }
    if (Number(batch.days_remaining) < 0) {
      throw new AppError(400, 'EXPIRED_BATCH', 'Expired batches cannot be shared.');
    }
    if (quantityAvailable > Number(batch.quantity)) {
      throw new AppError(
        400,
        'INSUFFICIENT_STOCK',
        `You only have ${batch.quantity} ${batch.unit} available in this batch.`,
      );
    }

    const [insertRes] = await pool.query(
      `INSERT INTO surplus_listings
         (facility_id, medicine_id, batch_id, medicine_code, medicine_name,
          batch_number, expiry_date, quantity_available, unit, notes, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)`,
      [
        facilityId,
        batch.medicine_id,
        batch.id,
        batch.medicine_code || null,
        batch.medicine_name,
        batch.batch_number,
        batch.expiry_date,
        quantityAvailable,
        batch.unit,
        notes,
        userId,
      ],
    );

    await logAuditEvent(pool, {
      userId,
      facilityId,
      action: 'SURPLUS_LISTED',
      entityType: 'surplus_listing',
      entityId: insertRes.insertId,
      details: {
        batchId: batch.id,
        medicineName: batch.medicine_name,
        quantityAvailable,
      },
      req,
    });

    return res.status(201).json({
      ok: true,
      id: Number(insertRes.insertId),
      message: `Posted ${quantityAvailable} ${batch.unit} of ${batch.medicine_name} as available surplus.`,
    });
  }),
);

/**
 * PATCH /api/redistribution/surplus/:id/cancel
 * Cancels an active surplus listing owned by the current facility.
 */
router.patch(
  '/surplus/:id/cancel',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid surplus listing ID.');
    }

    const [updateRes] = await pool.query(
      `UPDATE surplus_listings
       SET status = 'cancelled'
       WHERE id = ? AND facility_id = ? AND status = 'available'`,
      [id, req.user.facilityId],
    );

    if (updateRes.affectedRows === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Active surplus listing not found.');
    }

    return res.status(200).json({ ok: true, message: 'Surplus listing removed.' });
  }),
);

/**
 * POST /api/redistribution/surplus/:id/request
 * Requests stock from another facility's posted surplus, creating a transfer request.
 */
router.post(
  '/surplus/:id/request',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid surplus listing ID.');
    }

    const result = await withTransaction(async (conn) => {
      const [[listing]] = await conn.query(
        `SELECT sl.*, mb.quantity AS live_batch_quantity, f.facility_name AS owner_name
         FROM surplus_listings sl
         INNER JOIN medicine_batches mb ON mb.id = sl.batch_id
         INNER JOIN facilities f ON f.id = sl.facility_id
         WHERE sl.id = ?
         LIMIT 1`,
        [id],
      );

      if (!listing || listing.status !== 'available') {
        throw new AppError(404, 'NOT_FOUND', 'This surplus listing is no longer available.');
      }
      if (Number(listing.facility_id) === facilityId) {
        throw new AppError(400, 'VALIDATION_ERROR', 'You cannot request your own surplus listing.');
      }

      const maxQty = Math.min(Number(listing.quantity_available), Number(listing.live_batch_quantity));
      const requestedQty = Number(req.body?.quantity || maxQty);
      if (!Number.isInteger(requestedQty) || requestedQty <= 0 || requestedQty > maxQty) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          `Enter a valid quantity between 1 and ${maxQty}.`,
        );
      }

      const [trRes] = await conn.query(
        `INSERT INTO transfer_requests
           (from_facility_id, to_facility_id, medicine_id, batch_id, requested_by,
            quantity_requested, urgency, status, reason)
         VALUES (?, ?, ?, ?, ?, ?, 'high', 'suggested', ?)`,
        [
          listing.facility_id,
          facilityId,
          listing.medicine_id,
          listing.batch_id,
          userId,
          requestedQty,
          `Requested from posted surplus (${listing.batch_number})`,
        ],
      );

      await conn.query(
        `INSERT INTO transfer_approvals (transfer_request_id, approved_by, decision, remarks)
         VALUES (?, ?, 'proposed', ?)`,
        [trRes.insertId, userId, `Requested ${requestedQty} ${listing.unit} from surplus listing`],
      );

      await conn.query(
        `INSERT INTO notifications (facility_id, type, severity, title, message)
         VALUES (?, 'transfer_request', 'info', ?, ?)`,
        [
          listing.facility_id,
          `Surplus Stock Requested (#${trRes.insertId})`,
          `A nearby facility requested ${requestedQty} ${listing.unit} of ${listing.medicine_name} from your posted surplus.`,
        ],
      );

      return { transferId: Number(trRes.insertId), medicineName: listing.medicine_name };
    });

    return res.status(201).json({
      ok: true,
      transferId: result.transferId,
      message: `Transfer request #${result.transferId} sent for ${result.medicineName}.`,
    });
  }),
);

export default router;
