import crypto from 'node:crypto';
import express from 'express';
import { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';
import { logAuditEvent } from '../utils/auditLogger.js';
import { ensureMedicineWithCode } from '../utils/medicineHelper.js';

const router = express.Router();

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(dateStr) {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function getUtcTodayString() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysToIsoDate(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return dt.toISOString().slice(0, 10);
}

function computeBatchStatus(quantity, minThreshold, expiryDate) {
  const today = getUtcTodayString();
  const nearExpiryCutoff = addDaysToIsoDate(today, 30);

  if (expiryDate < today) return 'expired';
  if (quantity <= 0) return 'depleted';
  if (quantity <= Math.ceil(minThreshold * 0.5)) return 'critical';
  if (quantity <= minThreshold) return 'low_stock';
  if (expiryDate <= nearExpiryCutoff) return 'near_expiry';
  return 'active';
}

function normalizeMedicineName(name) {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function validateInitialStockItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'At least one medicine stock item is required.');
  }
  if (items.length > 500) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'A maximum of 500 stock items can be submitted in a single batch.',
    );
  }

  return items.map((raw, index) => {
    const rowLabel = `Item #${index + 1}`;
    const medicineName = typeof raw?.medicineName === 'string' ? raw.medicineName.trim() : '';
    const quantity = Number(raw?.quantity);
    const expiryDate = typeof raw?.expiryDate === 'string' ? raw.expiryDate.trim() : '';

    if (!medicineName || medicineName.length > 200) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `${rowLabel}: Medicine name is required and must be at most 200 characters.`,
      );
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `${rowLabel}: Quantity must be a positive whole number.`,
      );
    }
    if (!isValidCalendarDate(expiryDate)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `${rowLabel}: Expiry date must be a valid YYYY-MM-DD date.`,
      );
    }

    const minThreshold =
      raw?.minThreshold != null && raw.minThreshold !== '' ? Number(raw.minThreshold) : 20;
    const maxThreshold =
      raw?.maxThreshold != null && raw.maxThreshold !== '' ? Number(raw.maxThreshold) : 500;

    if (!Number.isInteger(minThreshold) || minThreshold < 0) {
      throw new AppError(400, 'VALIDATION_ERROR', `${rowLabel}: Invalid minThreshold.`);
    }
    if (!Number.isInteger(maxThreshold) || maxThreshold < minThreshold) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `${rowLabel}: maxThreshold must be greater than or equal to minThreshold.`,
      );
    }

    const unitPrice =
      raw?.unitPrice != null && raw.unitPrice !== '' ? Number(raw.unitPrice) : null;
    if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) {
      throw new AppError(400, 'VALIDATION_ERROR', `${rowLabel}: unitPrice must be non-negative.`);
    }

    const batchNumber =
      typeof raw?.batchNumber === 'string' && raw.batchNumber.trim()
        ? raw.batchNumber.trim().slice(0, 100)
        : `INIT-${Date.now().toString(36).toUpperCase()}-${index + 1}-${crypto
            .randomBytes(2)
            .toString('hex')
            .toUpperCase()}`;

    return {
      medicineName,
      normalizedName: normalizeMedicineName(medicineName),
      quantity,
      expiryDate,
      batchNumber,
      minThreshold,
      maxThreshold,
      unitPrice,
      genericName: typeof raw?.genericName === 'string' ? raw.genericName.trim().slice(0, 200) || null : null,
      category: typeof raw?.category === 'string' ? raw.category.trim().slice(0, 100) || null : null,
      dosageForm: typeof raw?.dosageForm === 'string' ? raw.dosageForm.trim().slice(0, 80) || null : null,
      strength: typeof raw?.strength === 'string' ? raw.strength.trim().slice(0, 80) || null : null,
      unit: typeof raw?.unit === 'string' && raw.unit.trim() ? raw.unit.trim().slice(0, 40) : 'units',
      remarks: typeof raw?.remarks === 'string' ? raw.remarks.trim().slice(0, 500) || null : null,
    };
  });
}

/**
 * POST /api/facility/initial-stock
 * Records initial facility medicine batches into medicines, medicine_batches,
 * stock_transactions, and audit_logs strictly under req.user.facilityId.
 */
router.post(
  '/initial-stock',
  authenticate,
  requireRole('facility_manager'),
  requireFacilityScope,
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;
    const items = validateInitialStockItems(req.body?.items);
    const today = getUtcTodayString();

    const insertedBatches = await withTransaction(async (conn) => {
      const [facRows] = await conn.query('SELECT id FROM facilities WHERE id = ? LIMIT 1', [
        facilityId,
      ]);
      if (facRows.length === 0) {
        throw new AppError(404, 'FACILITY_NOT_FOUND', 'Linked facility record does not exist.');
      }

      const created = [];
      let totalUnits = 0;

      for (const item of items) {
        // Ensure medicine exists in shared medicines catalogue with canonical medicine_code
        const { medicineId } = await ensureMedicineWithCode(conn, {
          medicineName: item.medicineName,
          genericName: item.genericName,
          category: item.category,
          dosageForm: item.dosageForm,
          strength: item.strength,
          unit: item.unit,
          defaultMinThreshold: item.minThreshold,
          defaultMaxThreshold: item.maxThreshold,
        });
        const status = computeBatchStatus(item.quantity, item.minThreshold, item.expiryDate);

        const [batchResult] = await conn.query(
          `INSERT INTO medicine_batches
             (facility_id, medicine_id, batch_number, quantity, initial_quantity,
              min_threshold, max_threshold, unit_price, expiry_date, received_at, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            facilityId,
            medicineId,
            item.batchNumber,
            item.quantity,
            item.quantity,
            item.minThreshold,
            item.maxThreshold,
            item.unitPrice,
            item.expiryDate,
            today,
            status,
          ],
        );
        const batchId = batchResult.insertId;

        await conn.query(
          `INSERT INTO stock_transactions
             (facility_id, medicine_id, batch_id, performed_by, transaction_type,
              quantity, balance_after, reference_id, reference_type, remarks)
           VALUES (?, ?, ?, ?, 'initial_stock', ?, ?, ?, 'initial_stock', ?)`,
          [
            facilityId,
            medicineId,
            batchId,
            userId,
            item.quantity,
            item.quantity,
            batchId,
            item.remarks || 'Initial stock onboarding entry',
          ],
        );

        totalUnits += item.quantity;
        created.push({
          batchId,
          medicineId,
          medicineName: item.medicineName,
          batchNumber: item.batchNumber,
          quantity: item.quantity,
          expiryDate: item.expiryDate,
          status,
        });
      }

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'INITIAL_STOCK_RECORDED',
        entityType: 'facility',
        entityId: facilityId,
        details: {
          itemCount: created.length,
          totalUnits,
          batchIds: created.map((entry) => entry.batchId),
        },
        req,
      });

      return created;
    });

    return res.status(201).json({
      ok: true,
      message: `Recorded ${insertedBatches.length} initial stock batch(es) successfully.`,
      facilityId,
      insertedCount: insertedBatches.length,
      batches: insertedBatches,
    });
  }),
);

export default router;
