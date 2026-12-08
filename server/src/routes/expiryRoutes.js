import express from 'express';
import pool, { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';
import { logAuditEvent } from '../utils/auditLogger.js';

const router = express.Router();

router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

function classifyExpiryBucket(daysRemaining) {
  if (daysRemaining < 0) return 'expired';
  if (daysRemaining <= 30) return 'within_30';
  if (daysRemaining <= 60) return 'within_60';
  if (daysRemaining <= 90) return 'within_90';
  return 'safe';
}

/**
 * GET /api/expiry?bucket=all&search=
 * Evaluates all facility batches with positive stock across expiry horizons,
 * assigns FEFO priority per medicine, and checks redistribution eligibility
 * without ever recommending expired or unusable stock.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const bucketFilter = typeof req.query?.bucket === 'string' ? req.query.bucket.trim() : 'all';
    const search = typeof req.query?.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const [rows] = await pool.query(
      `SELECT
         mb.id AS batch_id,
         mb.medicine_id,
         m.medicine_name,
         m.generic_name,
         m.strength,
         m.dosage_form,
         mb.batch_number,
         mb.quantity,
         mb.unit,
         mb.min_threshold,
         mb.expiry_date,
         mb.received_at,
         mb.supplier_name,
         DATEDIFF(mb.expiry_date, CURDATE()) AS days_remaining
       FROM medicine_batches mb
       INNER JOIN medicines m ON m.id = mb.medicine_id
       WHERE mb.facility_id = ? AND mb.quantity > 0
       ORDER BY mb.expiry_date ASC, mb.id ASC`,
      [facilityId],
    );

    // Track total usable stock per medicine to assess whether surplus exists above safety reserve
    const usableByMedicine = new Map();
    const fefoAssignedForMedicine = new Set();

    for (const row of rows) {
      const medId = Number(row.medicine_id);
      const days = Number(row.days_remaining);
      const qty = Number(row.quantity);
      if (days >= 0) {
        usableByMedicine.set(medId, (usableByMedicine.get(medId) || 0) + qty);
      }
    }

    let items = rows.map((row) => {
      const medId = Number(row.medicine_id);
      const qty = Number(row.quantity);
      const minThreshold = Number(row.min_threshold || 20);
      const daysRemaining = Number(row.days_remaining);
      const bucket = classifyExpiryBucket(daysRemaining);

      let isFefoRecommended = false;
      if (daysRemaining >= 0 && !fefoAssignedForMedicine.has(medId)) {
        fefoAssignedForMedicine.add(medId);
        isFefoRecommended = true;
      }

      const totalUsableForMed = usableByMedicine.get(medId) || 0;
      const surplusAboveReserve = Math.max(0, totalUsableForMed - minThreshold);

      let redistributionEligible = false;
      let redistributionNote = '';

      if (daysRemaining < 0) {
        redistributionEligible = false;
        redistributionNote = 'Expired stock — do not transfer; write off safely.';
      } else if (daysRemaining < 15) {
        redistributionEligible = false;
        redistributionNote =
          'Too close to expiry (<15 days) for safe transport and receiving usability. Prioritize immediate FEFO local dispensing.';
      } else if (daysRemaining <= 90 && surplusAboveReserve > 0) {
        redistributionEligible = true;
        const suggestedQty = Math.min(qty, surplusAboveReserve);
        redistributionNote = `Eligible (${suggestedQty} ${row.unit || 'units'} above reserve, ${daysRemaining}d remaining). Verify transport time and storage conditions before transfer.`;
      } else if (daysRemaining <= 90) {
        redistributionEligible = false;
        redistributionNote =
          'Stock is within facility safety reserve. Prioritize local FEFO dispensing.';
      } else {
        redistributionEligible = false;
        redistributionNote = 'Safe shelf-life window (>90 days).';
      }

      return {
        batchId: Number(row.batch_id),
        medicineId: medId,
        medicineName: row.medicine_name,
        genericName: row.generic_name || null,
        strength: row.strength || null,
        dosageForm: row.dosage_form || null,
        batchNumber: row.batch_number,
        quantity: qty,
        unit: row.unit || 'units',
        minThreshold,
        expiryDate: row.expiry_date,
        receivedAt: row.received_at || null,
        supplierName: row.supplier_name || null,
        daysRemaining,
        bucket,
        isFefoRecommended,
        redistributionEligible,
        redistributionNote,
      };
    });

    const summary = {
      totalActiveBatches: items.length,
      expired: items.filter((i) => i.bucket === 'expired').length,
      within30: items.filter((i) => i.bucket === 'within_30').length,
      within60: items.filter((i) => i.bucket === 'within_60').length,
      within90: items.filter((i) => i.bucket === 'within_90').length,
      safe: items.filter((i) => i.bucket === 'safe').length,
      redistributableCount: items.filter((i) => i.redistributionEligible).length,
    };

    if (bucketFilter && bucketFilter !== 'all') {
      items = items.filter((i) => i.bucket === bucketFilter);
    }

    if (search) {
      items = items.filter(
        (i) =>
          i.medicineName.toLowerCase().includes(search) ||
          i.batchNumber.toLowerCase().includes(search) ||
          (i.genericName && i.genericName.toLowerCase().includes(search)),
      );
    }

    return res.status(200).json({
      ok: true,
      summary,
      items,
    });
  }),
);

/**
 * POST /api/expiry/write-off/:batchId
 * Writes off an expired batch (quantity -> 0) and records an immutable expired_writeoff transaction.
 */
router.post(
  '/write-off/:batchId',
  asyncHandler(async (req, res) => {
    const batchId = Number(req.params.batchId);
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;
    const remarks =
      typeof req.body?.remarks === 'string' && req.body.remarks.trim()
        ? req.body.remarks.trim().slice(0, 500)
        : 'Expired batch write-off from Expiry Monitoring';

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid batchId.');
    }

    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query(
        `SELECT mb.id, mb.medicine_id, mb.batch_number, mb.quantity, mb.expiry_date,
                DATEDIFF(mb.expiry_date, CURDATE()) AS days_remaining,
                m.medicine_name
         FROM medicine_batches mb
         INNER JOIN medicines m ON m.id = mb.medicine_id
         WHERE mb.id = ? AND mb.facility_id = ?
         LIMIT 1
         FOR UPDATE`,
        [batchId, facilityId],
      );

      const batch = rows[0];
      if (!batch) {
        throw new AppError(404, 'NOT_FOUND', 'Batch not found.');
      }
      if (Number(batch.days_remaining) >= 0) {
        throw new AppError(
          400,
          'NOT_EXPIRED',
          'Only expired batches can be written off using Expiry Write-off.',
        );
      }
      const prevQty = Number(batch.quantity);
      if (prevQty <= 0) {
        throw new AppError(400, 'ALREADY_DEPLETED', 'Batch quantity is already 0.');
      }

      await conn.query(
        `UPDATE medicine_batches SET quantity = 0, status = 'expired' WHERE id = ? AND facility_id = ?`,
        [batchId, facilityId],
      );

      await conn.query(
        `INSERT INTO stock_transactions
           (facility_id, medicine_id, batch_id, performed_by, transaction_type,
            quantity, balance_after, reference_id, reference_type, remarks)
         VALUES (?, ?, ?, ?, 'expired_writeoff', ?, 0, ?, 'expiry_writeoff', ?)`,
        [facilityId, batch.medicine_id, batchId, userId, -prevQty, batchId, remarks],
      );

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'EXPIRED_BATCH_WRITTEN_OFF',
        entityType: 'medicine_batch',
        entityId: batchId,
        details: {
          medicineName: batch.medicine_name,
          batchNumber: batch.batch_number,
          writtenOffQuantity: prevQty,
          expiryDate: batch.expiry_date,
        },
        req,
      });

      return {
        batchId: Number(batch.id),
        medicineName: batch.medicine_name,
        batchNumber: batch.batch_number,
        writtenOffQuantity: prevQty,
      };
    });

    return res.status(200).json({
      ok: true,
      message: `Wrote off ${result.writtenOffQuantity} expired units from ${result.medicineName} (Batch ${result.batchNumber}).`,
      ...result,
    });
  }),
);

export default router;
