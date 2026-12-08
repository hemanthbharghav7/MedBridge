import express from 'express';
import pool, { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';
import { ensureMedicineWithCode } from '../utils/medicineHelper.js';
import { logAuditEvent } from '../utils/auditLogger.js';

const router = express.Router();
router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

const VALID_URGENCIES = new Set(['critical', 'high', 'normal']);
const VALID_STATUS_UPDATES = new Set(['matched', 'fulfilled', 'cancelled']);

/**
 * GET /api/shortages/network
 * Lists open shortage needs posted by other healthcare facilities, enriched with
 * whether the current facility holds usable stock of the same medicine_code.
 */
router.get(
  '/network',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const search = typeof req.query?.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const [rows] = await pool.query(
      `SELECT
         sr.id,
         sr.facility_id,
         f.facility_name,
         f.facility_type,
         f.city,
         f.state,
         f.pin_code,
         sr.medicine_id,
         sr.medicine_code,
         sr.medicine_name,
         sr.quantity_needed,
         sr.unit,
         sr.urgency,
         sr.needed_by_date,
         sr.notes,
         sr.status,
         sr.created_at,
         COALESCE((
           SELECT SUM(mb.quantity)
           FROM medicine_batches mb
           WHERE mb.facility_id = ?
             AND mb.medicine_id = sr.medicine_id
             AND mb.expiry_date >= CURDATE()
         ), 0) AS your_available_qty
       FROM shortage_requests sr
       INNER JOIN facilities f ON f.id = sr.facility_id
       WHERE sr.status = 'open'
         AND sr.facility_id != ?
       ORDER BY FIELD(sr.urgency, 'critical', 'high', 'normal'), sr.created_at DESC
       LIMIT 100`,
      [facilityId, facilityId],
    );

    let items = rows.map((r) => {
      const yourAvailableQty = Number(r.your_available_qty || 0);
      return {
        id: Number(r.id),
        facilityId: Number(r.facility_id),
        facilityName: r.facility_name,
        facilityType: r.facility_type,
        city: r.city,
        state: r.state,
        pinCode: r.pin_code,
        medicineId: r.medicine_id ? Number(r.medicine_id) : null,
        medicineCode: r.medicine_code || null,
        medicineName: r.medicine_name,
        quantityNeeded: Number(r.quantity_needed),
        unit: r.unit || 'units',
        urgency: r.urgency,
        neededByDate: r.needed_by_date || null,
        notes: r.notes || null,
        status: r.status,
        yourAvailableQty,
        canHelp: yourAvailableQty > 0,
        createdAt: r.created_at,
      };
    });

    if (search) {
      items = items.filter(
        (i) =>
          i.medicineName.toLowerCase().includes(search) ||
          (i.medicineCode && i.medicineCode.toLowerCase().includes(search)) ||
          i.facilityName.toLowerCase().includes(search) ||
          i.city.toLowerCase().includes(search),
      );
    }

    return res.status(200).json({ ok: true, items });
  }),
);

/**
 * GET /api/shortages/mine
 * Lists shortage needs posted by the authenticated facility.
 */
router.get(
  '/mine',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT id, medicine_id, medicine_code, medicine_name, quantity_needed, unit,
              urgency, needed_by_date, notes, status, created_at
       FROM shortage_requests
       WHERE facility_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.facilityId],
    );

    return res.status(200).json({
      ok: true,
      items: rows.map((r) => ({
        id: Number(r.id),
        medicineId: r.medicine_id ? Number(r.medicine_id) : null,
        medicineCode: r.medicine_code || null,
        medicineName: r.medicine_name,
        quantityNeeded: Number(r.quantity_needed),
        unit: r.unit || 'units',
        urgency: r.urgency,
        neededByDate: r.needed_by_date || null,
        notes: r.notes || null,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  }),
);

/**
 * POST /api/shortages
 * Publishes an urgent or planned medicine shortage need so other facilities can see and help.
 */
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    const medicineName =
      typeof req.body?.medicineName === 'string' ? req.body.medicineName.trim() : '';
    const quantityNeeded = Number(req.body?.quantityNeeded);
    const unit =
      typeof req.body?.unit === 'string' && req.body.unit.trim()
        ? req.body.unit.trim().slice(0, 40)
        : 'units';
    const urgency =
      typeof req.body?.urgency === 'string' && VALID_URGENCIES.has(req.body.urgency)
        ? req.body.urgency
        : 'high';
    const neededByDate =
      typeof req.body?.neededByDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.neededByDate.trim())
        ? req.body.neededByDate.trim()
        : null;
    const notes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) || null : null;

    if (!medicineName || medicineName.length < 2 || medicineName.length > 200) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Medicine name is required.');
    }
    if (!Number.isInteger(quantityNeeded) || quantityNeeded <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Quantity needed must be a positive integer.');
    }

    const created = await withTransaction(async (conn) => {
      const med = await ensureMedicineWithCode(conn, { medicineName, unit });

      const [insertRes] = await conn.query(
        `INSERT INTO shortage_requests
           (facility_id, medicine_id, medicine_code, medicine_name, quantity_needed, unit,
            urgency, needed_by_date, notes, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
        [
          facilityId,
          med.medicineId,
          med.medicineCode,
          med.medicineName,
          quantityNeeded,
          unit,
          urgency,
          neededByDate,
          notes,
          userId,
        ],
      );

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'SHORTAGE_NEED_POSTED',
        entityType: 'shortage_request',
        entityId: insertRes.insertId,
        details: {
          medicineCode: med.medicineCode,
          medicineName: med.medicineName,
          quantityNeeded,
          urgency,
        },
        req,
      });

      return {
        id: Number(insertRes.insertId),
        medicineId: med.medicineId,
        medicineCode: med.medicineCode,
        medicineName: med.medicineName,
        quantityNeeded,
        unit,
        urgency,
        neededByDate,
        notes,
        status: 'open',
      };
    });

    return res.status(201).json({
      ok: true,
      message: `Shortage need posted for ${created.medicineName} (${created.medicineCode}).`,
      shortage: created,
    });
  }),
);

/**
 * PATCH /api/shortages/:id
 * Updates status ('matched', 'fulfilled', 'cancelled') of a shortage posted by this facility.
 */
router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid shortage ID.');
    }
    if (!VALID_STATUS_UPDATES.has(status)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Status must be matched, fulfilled, or cancelled.');
    }

    const [updateRes] = await pool.query(
      'UPDATE shortage_requests SET status = ? WHERE id = ? AND facility_id = ?',
      [status, id, req.user.facilityId],
    );

    if (updateRes.affectedRows === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Shortage listing not found for your facility.');
    }

    return res.status(200).json({ ok: true, message: `Shortage status updated to ${status}.` });
  }),
);

export default router;
