import express from 'express';
import pool from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

/**
 * GET /api/stock-history
 * Returns the immutable stock transaction audit trail scoped to req.user.facilityId,
 * supporting filters by medicine, transactionType, batchNumber, date range, and search.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const medicineId = req.query?.medicineId ? Number(req.query.medicineId) : null;
    const transactionType =
      typeof req.query?.transactionType === 'string' ? req.query.transactionType.trim() : '';
    const batchNumber =
      typeof req.query?.batchNumber === 'string' ? req.query.batchNumber.trim() : '';
    const startDate =
      typeof req.query?.startDate === 'string' ? req.query.startDate.trim() : '';
    const endDate =
      typeof req.query?.endDate === 'string' ? req.query.endDate.trim() : '';
    const search =
      typeof req.query?.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const page = Math.max(1, Number(req.query?.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query?.limit) || 25));
    const offset = (page - 1) * limit;

    const whereClauses = ['st.facility_id = ?'];
    const params = [facilityId];

    if (medicineId && Number.isInteger(medicineId) && medicineId > 0) {
      whereClauses.push('st.medicine_id = ?');
      params.push(medicineId);
    }

    if (transactionType && transactionType !== 'all') {
      whereClauses.push('st.transaction_type = ?');
      params.push(transactionType);
    }

    if (batchNumber) {
      whereClauses.push('mb.batch_number LIKE ?');
      params.push(`%${batchNumber}%`);
    }

    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      whereClauses.push('DATE(st.transaction_date) >= ?');
      params.push(startDate);
    }

    if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      whereClauses.push('DATE(st.transaction_date) <= ?');
      params.push(endDate);
    }

    if (search) {
      whereClauses.push(
        '(LOWER(m.medicine_name) LIKE ? OR LOWER(COALESCE(mb.batch_number, "")) LIKE ? OR LOWER(COALESCE(st.remarks, "")) LIKE ?)',
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }

    const whereSql = whereClauses.join(' AND ');

    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM stock_transactions st
       INNER JOIN medicines m ON m.id = st.medicine_id
       LEFT JOIN medicine_batches mb ON mb.id = st.batch_id
       WHERE ${whereSql}`,
      params,
    );

    const [rows] = await pool.query(
      `SELECT
         st.id,
         st.medicine_id,
         m.medicine_name,
         m.unit,
         mb.batch_number,
         st.transaction_type,
         st.quantity,
         st.balance_after,
         st.transaction_date,
         st.remarks,
         st.reference_type,
         st.reference_id,
         u.full_name AS performed_by_name,
         u.email AS performed_by_email
       FROM stock_transactions st
       INNER JOIN medicines m ON m.id = st.medicine_id
       LEFT JOIN medicine_batches mb ON mb.id = st.batch_id
       LEFT JOIN users u ON u.id = st.performed_by
       WHERE ${whereSql}
       ORDER BY st.transaction_date DESC, st.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const [filterMeds] = await pool.query(
      `SELECT DISTINCT m.id, m.medicine_name
       FROM stock_transactions st
       INNER JOIN medicines m ON m.id = st.medicine_id
       WHERE st.facility_id = ?
       ORDER BY m.medicine_name ASC`,
      [facilityId],
    );

    const [filterBatches] = await pool.query(
      `SELECT DISTINCT mb.batch_number
       FROM medicine_batches mb
       WHERE mb.facility_id = ?
       ORDER BY mb.batch_number ASC
       LIMIT 100`,
      [facilityId],
    );

    return res.status(200).json({
      ok: true,
      total: Number(countRow?.total || 0),
      page,
      limit,
      items: rows.map((r) => ({
        id: Number(r.id),
        medicineId: Number(r.medicine_id),
        medicineName: r.medicine_name,
        unit: r.unit || 'units',
        batchNumber: r.batch_number || null,
        transactionType: r.transaction_type,
        quantity: Number(r.quantity),
        balanceAfter: r.balance_after !== null ? Number(r.balance_after) : null,
        transactionDate: r.transaction_date,
        performedByName: r.performed_by_name || 'System',
        performedByEmail: r.performed_by_email || null,
        remarks: r.remarks || null,
        referenceType: r.reference_type || null,
        referenceId: r.reference_id ? Number(r.reference_id) : null,
      })),
      filters: {
        medicines: filterMeds.map((m) => ({
          id: Number(m.id),
          medicineName: m.medicine_name,
        })),
        batches: filterBatches.map((b) => b.batch_number),
      },
    });
  }),
);

/**
 * GET /api/stock-history/:transactionId
 * Returns full audit details for a single stock transaction belonging to this facility.
 */
router.get(
  '/:transactionId',
  asyncHandler(async (req, res) => {
    const transactionId = Number(req.params.transactionId);
    if (!Number.isInteger(transactionId) || transactionId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid transactionId.');
    }

    const [rows] = await pool.query(
      `SELECT
         st.id,
         st.medicine_id,
         m.medicine_name,
         m.generic_name,
         m.strength,
         m.dosage_form,
         m.unit,
         st.batch_id,
         mb.batch_number,
         mb.expiry_date,
         mb.supplier_name,
         st.transaction_type,
         st.quantity,
         st.balance_after,
         st.transaction_date,
         st.created_at,
         st.remarks,
         st.reference_type,
         st.reference_id,
         u.full_name AS performed_by_name,
         u.email AS performed_by_email
       FROM stock_transactions st
       INNER JOIN medicines m ON m.id = st.medicine_id
       LEFT JOIN medicine_batches mb ON mb.id = st.batch_id
       LEFT JOIN users u ON u.id = st.performed_by
       WHERE st.id = ? AND st.facility_id = ?
       LIMIT 1`,
      [transactionId, req.user.facilityId],
    );

    const row = rows[0];
    if (!row) {
      throw new AppError(404, 'NOT_FOUND', 'Transaction record not found.');
    }

    return res.status(200).json({
      ok: true,
      transaction: {
        id: Number(row.id),
        medicineId: Number(row.medicine_id),
        medicineName: row.medicine_name,
        genericName: row.generic_name || null,
        strength: row.strength || null,
        dosageForm: row.dosage_form || null,
        unit: row.unit || 'units',
        batchId: row.batch_id ? Number(row.batch_id) : null,
        batchNumber: row.batch_number || null,
        expiryDate: row.expiry_date || null,
        supplierName: row.supplier_name || null,
        transactionType: row.transaction_type,
        quantity: Number(row.quantity),
        balanceAfter: row.balance_after !== null ? Number(row.balance_after) : null,
        transactionDate: row.transaction_date,
        createdAt: row.created_at,
        performedByName: row.performed_by_name || 'System',
        performedByEmail: row.performed_by_email || null,
        remarks: row.remarks || null,
        referenceType: row.reference_type || null,
        referenceId: row.reference_id ? Number(row.reference_id) : null,
      },
    });
  }),
);

export default router;
