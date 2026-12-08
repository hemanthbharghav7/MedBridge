import express from 'express';
import pool, { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';
import { logAuditEvent } from '../utils/auditLogger.js';
import { ensureMedicineWithCode } from '../utils/medicineHelper.js';

const router = express.Router();

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const REMOVE_TYPES = new Set([
  'dispensed',
  'internal_usage',
  'damaged',
  'expired',
  'adjustment',
]);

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

function deriveMedicineStatus({
  totalAvailableQuantity,
  minimumStockLevel,
  nearestUsableExpiry,
  hasExpiredWithStock,
}) {
  const today = getUtcTodayString();
  const nearExpiryCutoff = addDaysToIsoDate(today, 30);

  if (totalAvailableQuantity <= 0) {
    return hasExpiredWithStock ? 'expired' : 'out_of_stock';
  }
  if (totalAvailableQuantity <= Math.ceil(minimumStockLevel * 0.5)) {
    return 'critical';
  }
  if (totalAvailableQuantity <= minimumStockLevel) {
    return 'low_stock';
  }
  if (nearestUsableExpiry && nearestUsableExpiry <= nearExpiryCutoff) {
    return 'near_expiry';
  }
  return 'in_stock';
}

// All inventory routes require authenticated Facility Manager with valid facilityId
router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

/**
 * GET /api/inventory/catalogue?q=
 * Searches the shared central medicines master catalogue in MySQL.
 */
router.get(
  '/catalogue',
  asyncHandler(async (req, res) => {
    const q = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
    const like = `%${q}%`;

    const [rows] = await pool.query(
      `SELECT id, medicine_code, medicine_name, generic_name, category, dosage_form, strength, unit,
              default_min_threshold, default_max_threshold
       FROM medicines
       ${q ? 'WHERE medicine_name LIKE ? OR generic_name LIKE ? OR strength LIKE ? OR medicine_code LIKE ?' : ''}
       ORDER BY medicine_name ASC
       LIMIT 50`,
      q ? [like, like, like, like] : [],
    );

    return res.status(200).json({
      ok: true,
      items: rows.map((row) => ({
        id: Number(row.id),
        medicineCode: row.medicine_code || `MB-MED-${String(row.id).padStart(4, '0')}`,
        medicineName: row.medicine_name,
        genericName: row.generic_name,
        category: row.category,
        dosageForm: row.dosage_form,
        strength: row.strength,
        unit: row.unit,
        defaultMinThreshold: Number(row.default_min_threshold),
        defaultMaxThreshold: Number(row.default_max_threshold),
      })),
    });
  }),
);

/**
 * GET /api/inventory/catalogue/requests
 * Lists new medicine catalogue requests submitted by this facility.
 */
router.get(
  '/catalogue/requests',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT mr.id, mr.medicine_name, mr.generic_name, mr.strength, mr.dosage_form,
              mr.unit, mr.reason, mr.status, mr.created_at, u.full_name AS requested_by_name
       FROM medicine_requests mr
       LEFT JOIN users u ON u.id = mr.requested_by
       WHERE mr.facility_id = ?
       ORDER BY mr.created_at DESC
       LIMIT 50`,
      [req.user.facilityId],
    );

    return res.status(200).json({
      ok: true,
      items: rows.map((r) => ({
        id: Number(r.id),
        medicineName: r.medicine_name,
        genericName: r.generic_name,
        strength: r.strength,
        dosageForm: r.dosage_form,
        unit: r.unit,
        reason: r.reason,
        status: r.status,
        requestedByName: r.requested_by_name || 'Facility Manager',
        createdAt: r.created_at,
      })),
    });
  }),
);

/**
 * POST /api/inventory/catalogue/request
 * Allows a facility to request a new medicine unavailable in the master catalogue.
 */
router.post(
  '/catalogue/request',
  asyncHandler(async (req, res) => {
    const medicineName =
      typeof req.body?.medicineName === 'string' ? req.body.medicineName.trim() : '';
    const genericName =
      typeof req.body?.genericName === 'string' ? req.body.genericName.trim() || null : null;
    const strength =
      typeof req.body?.strength === 'string' ? req.body.strength.trim() || null : null;
    const dosageForm =
      typeof req.body?.dosageForm === 'string' ? req.body.dosageForm.trim() || null : null;
    const unit =
      typeof req.body?.unit === 'string' && req.body.unit.trim()
        ? req.body.unit.trim().slice(0, 40)
        : 'units';
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) || null : null;

    if (!medicineName || medicineName.length < 2 || medicineName.length > 200) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Medicine name must be between 2 and 200 characters.');
    }

    const [insertResult] = await pool.query(
      `INSERT INTO medicine_requests
         (facility_id, requested_by, medicine_name, generic_name, strength, dosage_form, unit, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        req.user.facilityId,
        req.user.userId,
        medicineName,
        genericName,
        strength,
        dosageForm,
        unit,
        reason,
      ],
    );

    await logAuditEvent(pool, {
      userId: req.user.userId,
      facilityId: req.user.facilityId,
      action: 'NEW_MEDICINE_REQUESTED',
      entityType: 'medicine_request',
      entityId: insertResult.insertId,
      details: { medicineName, genericName, strength, dosageForm, unit },
      req,
    });

    return res.status(201).json({
      ok: true,
      message: 'New medicine request submitted for catalogue review.',
      request: {
        id: Number(insertResult.insertId),
        medicineName,
        genericName,
        strength,
        dosageForm,
        unit,
        reason,
        status: 'pending',
      },
    });
  }),
);

/**
 * GET /api/inventory
 * Returns aggregated medicine-level inventory for the authenticated facility,
 * supporting search, stock status filter, and sorting by name/quantity/expiry.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const search = typeof req.query?.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const statusFilter = typeof req.query?.status === 'string' ? req.query.status.trim() : 'all';
    const sortBy = typeof req.query?.sortBy === 'string' ? req.query.sortBy.trim() : 'name';
    const sortDir = req.query?.sortDir === 'desc' ? 'desc' : 'asc';

    const [rows] = await pool.query(
      `SELECT
         m.id AS medicine_id,
         m.medicine_code,
         m.medicine_name,
         m.generic_name,
         m.strength,
         m.dosage_form,
         m.unit AS medicine_unit,
         m.default_min_threshold,
         m.default_max_threshold,
         COUNT(mb.id) AS total_batches,
         SUM(CASE WHEN mb.quantity > 0 THEN 1 ELSE 0 END) AS active_batches,
         COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity ELSE 0 END), 0) AS usable_qty,
         COALESCE(SUM(mb.quantity), 0) AS raw_qty,
         COALESCE(MIN(mb.min_threshold), m.default_min_threshold) AS min_threshold,
         COALESCE(MAX(mb.max_threshold), m.default_max_threshold) AS max_threshold,
         MIN(CASE WHEN mb.quantity > 0 AND mb.expiry_date >= CURDATE() THEN mb.expiry_date ELSE NULL END) AS nearest_usable_expiry,
         SUM(CASE WHEN mb.quantity > 0 AND mb.expiry_date < CURDATE() THEN 1 ELSE 0 END) AS expired_batches_with_stock
       FROM medicine_batches mb
       INNER JOIN medicines m ON m.id = mb.medicine_id
       WHERE mb.facility_id = ?
       GROUP BY m.id, m.medicine_code, m.medicine_name, m.generic_name, m.strength, m.dosage_form,
                m.unit, m.default_min_threshold, m.default_max_threshold`,
      [facilityId],
    );

    let items = rows.map((row) => {
      const totalAvailableQuantity = Number(row.usable_qty || 0);
      const minimumStockLevel = Number(row.min_threshold || 20);
      const maximumStockLevel = Number(row.max_threshold || 500);
      const nearestExpiryDate = row.nearest_usable_expiry || null;
      const hasExpiredWithStock = Number(row.expired_batches_with_stock || 0) > 0;

      const stockStatus = deriveMedicineStatus({
        totalAvailableQuantity,
        minimumStockLevel,
        nearestUsableExpiry: nearestExpiryDate,
        hasExpiredWithStock,
      });

      return {
        medicineId: Number(row.medicine_id),
        medicineCode:
          row.medicine_code || `MB-MED-${String(row.medicine_id).padStart(4, '0')}`,
        medicineName: row.medicine_name,
        genericName: row.generic_name || null,
        strength: row.strength || null,
        dosageForm: row.dosage_form || null,
        totalAvailableQuantity,
        unit: row.medicine_unit || 'units',
        numberOfBatches: Number(row.total_batches || 0),
        activeBatches: Number(row.active_batches || 0),
        minimumStockLevel,
        maximumStockLevel,
        nearestExpiryDate,
        stockStatus,
      };
    });

    const summary = {
      totalMedicines: items.length,
      inStockCount: items.filter((i) => i.stockStatus === 'in_stock').length,
      lowStockCount: items.filter(
        (i) => i.stockStatus === 'low_stock' || i.stockStatus === 'critical',
      ).length,
      nearExpiryCount: items.filter((i) => i.stockStatus === 'near_expiry').length,
      outOfStockOrExpiredCount: items.filter(
        (i) => i.stockStatus === 'out_of_stock' || i.stockStatus === 'expired',
      ).length,
      totalAvailableUnits: items.reduce((sum, i) => sum + i.totalAvailableQuantity, 0),
    };

    if (search) {
      items = items.filter(
        (item) =>
          item.medicineName.toLowerCase().includes(search) ||
          item.medicineCode.toLowerCase().includes(search) ||
          (item.genericName && item.genericName.toLowerCase().includes(search)) ||
          (item.strength && item.strength.toLowerCase().includes(search)) ||
          (item.dosageForm && item.dosageForm.toLowerCase().includes(search)),
      );
    }

    if (statusFilter && statusFilter !== 'all') {
      items = items.filter((item) => item.stockStatus === statusFilter);
    }

    const dir = sortDir === 'desc' ? -1 : 1;
    items.sort((a, b) => {
      if (sortBy === 'quantity') {
        return (a.totalAvailableQuantity - b.totalAvailableQuantity) * dir;
      }
      if (sortBy === 'expiry') {
        const expA = a.nearestExpiryDate || '9999-12-31';
        const expB = b.nearestExpiryDate || '9999-12-31';
        return expA.localeCompare(expB) * dir;
      }
      return a.medicineName.localeCompare(b.medicineName) * dir;
    });

    return res.status(200).json({
      ok: true,
      items,
      summary,
    });
  }),
);

/**
 * GET /api/inventory/:medicineId
 * Returns full medicine details, all batches ordered FEFO (earliest expiry first),
 * and recent transactions for the facility.
 */
router.get(
  '/:medicineId',
  asyncHandler(async (req, res) => {
    const medicineId = Number(req.params.medicineId);
    const facilityId = req.user.facilityId;

    if (!Number.isInteger(medicineId) || medicineId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid medicineId.');
    }

    const [medRows] = await pool.query(
      `SELECT id, medicine_name, generic_name, category, dosage_form, strength, unit,
              default_min_threshold, default_max_threshold
       FROM medicines
       WHERE id = ?
       LIMIT 1`,
      [medicineId],
    );
    const med = medRows[0];
    if (!med) {
      throw new AppError(404, 'NOT_FOUND', 'Medicine not found.');
    }

    const [batchRows] = await pool.query(
      `SELECT id, batch_number, quantity, initial_quantity, unit, supplier_name,
              min_threshold, max_threshold, expiry_date, received_at, status, created_at
       FROM medicine_batches
       WHERE facility_id = ? AND medicine_id = ?
       ORDER BY expiry_date ASC, id ASC`,
      [facilityId, medicineId],
    );

    const today = getUtcTodayString();
    let fefoAssigned = false;

    const batches = batchRows.map((b) => {
      const qty = Number(b.quantity);
      const minThreshold = Number(b.min_threshold);
      const isExpired = b.expiry_date < today;
      const isFefoRecommended = !fefoAssigned && !isExpired && qty > 0;
      if (isFefoRecommended) {
        fefoAssigned = true;
      }

      return {
        id: Number(b.id),
        batchNumber: b.batch_number,
        quantity: qty,
        initialQuantity: Number(b.initial_quantity),
        unit: b.unit || med.unit || 'units',
        supplierName: b.supplier_name || null,
        minThreshold,
        maxThreshold: Number(b.max_threshold),
        expiryDate: b.expiry_date,
        receivedAt: b.received_at || null,
        status: computeBatchStatus(qty, minThreshold, b.expiry_date),
        isFefoRecommended,
        createdAt: b.created_at,
      };
    });

    const [txRows] = await pool.query(
      `SELECT st.id, st.transaction_type, st.quantity, st.balance_after,
              st.transaction_date, st.remarks, mb.batch_number, u.full_name AS performed_by_name
       FROM stock_transactions st
       LEFT JOIN medicine_batches mb ON mb.id = st.batch_id
       LEFT JOIN users u ON u.id = st.performed_by
       WHERE st.facility_id = ? AND st.medicine_id = ?
       ORDER BY st.transaction_date DESC, st.id DESC
       LIMIT 15`,
      [facilityId, medicineId],
    );

    return res.status(200).json({
      ok: true,
      medicine: {
        id: Number(med.id),
        medicineName: med.medicine_name,
        genericName: med.generic_name || null,
        category: med.category || null,
        dosageForm: med.dosage_form || null,
        strength: med.strength || null,
        unit: med.unit || 'units',
        defaultMinThreshold: Number(med.default_min_threshold),
        defaultMaxThreshold: Number(med.default_max_threshold),
      },
      batches,
      recentTransactions: txRows.map((tx) => ({
        id: Number(tx.id),
        transactionType: tx.transaction_type,
        quantity: Number(tx.quantity),
        balanceAfter: tx.balance_after !== null ? Number(tx.balance_after) : null,
        batchNumber: tx.batch_number || null,
        performedByName: tx.performed_by_name || 'System',
        transactionDate: tx.transaction_date,
        remarks: tx.remarks || null,
      })),
    });
  }),
);

/**
 * PATCH /api/inventory/:medicineId
 * Updates medicine metadata / facility minimum & maximum stock thresholds.
 */
router.patch(
  '/:medicineId',
  asyncHandler(async (req, res) => {
    const medicineId = Number(req.params.medicineId);
    const facilityId = req.user.facilityId;

    if (!Number.isInteger(medicineId) || medicineId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid medicineId.');
    }

    const genericName =
      req.body?.genericName !== undefined
        ? (typeof req.body.genericName === 'string' ? req.body.genericName.trim() || null : null)
        : undefined;
    const strength =
      req.body?.strength !== undefined
        ? (typeof req.body.strength === 'string' ? req.body.strength.trim() || null : null)
        : undefined;
    const dosageForm =
      req.body?.dosageForm !== undefined
        ? (typeof req.body.dosageForm === 'string' ? req.body.dosageForm.trim() || null : null)
        : undefined;
    const unit =
      req.body?.unit !== undefined
        ? (typeof req.body.unit === 'string' && req.body.unit.trim() ? req.body.unit.trim().slice(0, 40) : 'units')
        : undefined;

    const minThreshold =
      req.body?.minThreshold !== undefined ? Number(req.body.minThreshold) : undefined;
    const maxThreshold =
      req.body?.maxThreshold !== undefined ? Number(req.body.maxThreshold) : undefined;

    if (minThreshold !== undefined && (!Number.isInteger(minThreshold) || minThreshold < 0)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Minimum stock level must be a non-negative integer.');
    }
    if (
      maxThreshold !== undefined &&
      (!Number.isInteger(maxThreshold) ||
        (minThreshold !== undefined ? maxThreshold < minThreshold : maxThreshold < 0))
    ) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid maximum stock level.');
    }

    await withTransaction(async (conn) => {
      const [medRows] = await conn.query('SELECT id FROM medicines WHERE id = ? LIMIT 1', [
        medicineId,
      ]);
      if (medRows.length === 0) {
        throw new AppError(404, 'NOT_FOUND', 'Medicine not found.');
      }

      const medUpdates = [];
      const medValues = [];
      if (genericName !== undefined) {
        medUpdates.push('generic_name = ?');
        medValues.push(genericName);
      }
      if (strength !== undefined) {
        medUpdates.push('strength = ?');
        medValues.push(strength);
      }
      if (dosageForm !== undefined) {
        medUpdates.push('dosage_form = ?');
        medValues.push(dosageForm);
      }
      if (unit !== undefined) {
        medUpdates.push('unit = ?');
        medValues.push(unit);
      }
      if (minThreshold !== undefined) {
        medUpdates.push('default_min_threshold = ?');
        medValues.push(minThreshold);
      }
      if (maxThreshold !== undefined) {
        medUpdates.push('default_max_threshold = ?');
        medValues.push(maxThreshold);
      }

      if (medUpdates.length > 0) {
        await conn.query(`UPDATE medicines SET ${medUpdates.join(', ')} WHERE id = ?`, [
          ...medValues,
          medicineId,
        ]);
      }

      const batchUpdates = [];
      const batchValues = [];
      if (minThreshold !== undefined) {
        batchUpdates.push('min_threshold = ?');
        batchValues.push(minThreshold);
      }
      if (maxThreshold !== undefined) {
        batchUpdates.push('max_threshold = ?');
        batchValues.push(maxThreshold);
      }
      if (unit !== undefined) {
        batchUpdates.push('unit = ?');
        batchValues.push(unit);
      }

      if (batchUpdates.length > 0) {
        await conn.query(
          `UPDATE medicine_batches SET ${batchUpdates.join(', ')} WHERE facility_id = ? AND medicine_id = ?`,
          [...batchValues, facilityId, medicineId],
        );
      }

      await logAuditEvent(conn, {
        userId: req.user.userId,
        facilityId,
        action: 'MEDICINE_DETAILS_UPDATED',
        entityType: 'medicine',
        entityId: medicineId,
        details: { genericName, strength, dosageForm, unit, minThreshold, maxThreshold },
        req,
      });
    });

    return res.status(200).json({ ok: true, message: 'Medicine settings updated.' });
  }),
);

/**
 * POST /api/inventory/stock/add
 * Adds a new batch to facility inventory from the central catalogue + logs stock_in transaction.
 */
router.post(
  '/stock/add',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    const medicineIdInput = req.body?.medicineId ? Number(req.body.medicineId) : null;
    const medicineName =
      typeof req.body?.medicineName === 'string' ? req.body.medicineName.trim() : '';
    const genericName =
      typeof req.body?.genericName === 'string' ? req.body.genericName.trim() || null : null;
    const strength =
      typeof req.body?.strength === 'string' ? req.body.strength.trim() || null : null;
    const dosageForm =
      typeof req.body?.dosageForm === 'string' ? req.body.dosageForm.trim() || null : null;

    const batchNumber =
      typeof req.body?.batchNumber === 'string' ? req.body.batchNumber.trim().slice(0, 100) : '';
    const quantity = Number(req.body?.quantity);
    const unit =
      typeof req.body?.unit === 'string' && req.body.unit.trim()
        ? req.body.unit.trim().slice(0, 40)
        : 'units';
    const expiryDate =
      typeof req.body?.expiryDate === 'string' ? req.body.expiryDate.trim() : '';
    const receivedDate =
      typeof req.body?.receivedDate === 'string' && req.body.receivedDate.trim()
        ? req.body.receivedDate.trim()
        : getUtcTodayString();
    const supplierName =
      typeof req.body?.supplierName === 'string'
        ? req.body.supplierName.trim().slice(0, 150) || null
        : null;
    const minThreshold =
      req.body?.minThreshold !== undefined && req.body.minThreshold !== ''
        ? Number(req.body.minThreshold)
        : 20;
    const remarks =
      typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 500) || null : null;

    if (!medicineIdInput && (!medicineName || medicineName.length < 2)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Select a medicine from the catalogue.');
    }
    if (!batchNumber) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Batch number is required.');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Quantity must be a positive whole number.');
    }
    if (!isValidCalendarDate(expiryDate)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Expiry date must be a valid YYYY-MM-DD date.');
    }
    if (!isValidCalendarDate(receivedDate)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Received date must be a valid YYYY-MM-DD date.');
    }
    if (!Number.isInteger(minThreshold) || minThreshold < 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Minimum stock level must be 0 or greater.');
    }

    const created = await withTransaction(async (conn) => {
      let resolvedMedicineId = medicineIdInput;
      let resolvedMedicineName = medicineName;

      if (resolvedMedicineId) {
        const [medRows] = await conn.query(
          'SELECT id, medicine_name FROM medicines WHERE id = ? LIMIT 1',
          [resolvedMedicineId],
        );
        if (medRows.length === 0) {
          throw new AppError(404, 'NOT_FOUND', 'Selected catalogue medicine was not found.');
        }
        resolvedMedicineName = medRows[0].medicine_name;
      } else {
        const ensured = await ensureMedicineWithCode(conn, {
          medicineName,
          genericName,
          dosageForm,
          strength,
          unit,
          defaultMinThreshold: minThreshold,
        });
        resolvedMedicineId = ensured.medicineId;
        resolvedMedicineName = ensured.medicineName;
      }

      const [existingBatch] = await conn.query(
        `SELECT id FROM medicine_batches
         WHERE facility_id = ? AND medicine_id = ? AND batch_number = ?
         LIMIT 1`,
        [facilityId, resolvedMedicineId, batchNumber],
      );
      if (existingBatch.length > 0) {
        throw new AppError(
          409,
          'DUPLICATE_BATCH',
          `Batch "${batchNumber}" already exists for ${resolvedMedicineName}. Use a distinct batch number or edit the existing batch.`,
        );
      }

      const status = computeBatchStatus(quantity, minThreshold, expiryDate);
      const [batchInsert] = await conn.query(
        `INSERT INTO medicine_batches
           (facility_id, medicine_id, batch_number, quantity, initial_quantity, unit,
            supplier_name, min_threshold, expiry_date, received_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          facilityId,
          resolvedMedicineId,
          batchNumber,
          quantity,
          quantity,
          unit,
          supplierName,
          minThreshold,
          expiryDate,
          receivedDate,
          status,
        ],
      );
      const batchId = batchInsert.insertId;

      await conn.query(
        `INSERT INTO stock_transactions
           (facility_id, medicine_id, batch_id, performed_by, transaction_type,
            quantity, balance_after, reference_id, reference_type, remarks)
         VALUES (?, ?, ?, ?, 'stock_in', ?, ?, ?, 'stock_addition', ?)`,
        [
          facilityId,
          resolvedMedicineId,
          batchId,
          userId,
          quantity,
          quantity,
          batchId,
          remarks || (supplierName ? `Received from ${supplierName}` : 'Manual stock addition'),
        ],
      );

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'STOCK_ADDED',
        entityType: 'medicine_batch',
        entityId: batchId,
        details: {
          medicineId: resolvedMedicineId,
          medicineName: resolvedMedicineName,
          batchNumber,
          quantity,
          unit,
          expiryDate,
          receivedDate,
          supplierName,
        },
        req,
      });

      return {
        batchId: Number(batchId),
        medicineId: Number(resolvedMedicineId),
        medicineName: resolvedMedicineName,
        batchNumber,
        quantity,
        unit,
        expiryDate,
        receivedAt: receivedDate,
        supplierName,
        status,
      };
    });

    return res.status(201).json({
      ok: true,
      message: `Added ${created.quantity} ${created.unit} of ${created.medicineName} (Batch ${created.batchNumber}).`,
      batch: created,
    });
  }),
);

/**
 * POST /api/inventory/stock/bulk-add
 * Imports multiple medicine stock batches in a single fast MySQL transaction.
 */
router.post(
  '/stock/bulk-add',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;
    const rawRows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const sourceFile =
      typeof req.body?.sourceFile === 'string' ? req.body.sourceFile.trim().slice(0, 120) : 'CSV/Excel';

    if (rawRows.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'No stock rows provided.');
    }
    if (rawRows.length > 500) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Maximum 500 rows per upload.');
    }

    const receivedDate = new Date().toISOString().slice(0, 10);

    const importedCount = await withTransaction(async (conn) => {
      let count = 0;

      for (const item of rawRows) {
        const medicineName = typeof item?.medicineName === 'string' ? item.medicineName.trim() : '';
        const quantity = Number(item?.quantity);
        const expiryDate = typeof item?.expiryDate === 'string' ? item.expiryDate.trim() : '';
        const batchNumber =
          typeof item?.batchNumber === 'string' && item.batchNumber.trim()
            ? item.batchNumber.trim().slice(0, 100)
            : `IMP-${Date.now().toString().slice(-5)}-${count + 1}`;
        const unit =
          typeof item?.unit === 'string' && item.unit.trim() ? item.unit.trim().slice(0, 40) : 'units';
        const minThreshold =
          Number.isInteger(Number(item?.minThreshold)) && Number(item.minThreshold) >= 0
            ? Number(item.minThreshold)
            : 20;
        const supplierName =
          typeof item?.supplierName === 'string' && item.supplierName.trim()
            ? item.supplierName.trim().slice(0, 150)
            : null;

        if (!medicineName || !Number.isInteger(quantity) || quantity <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
          continue;
        }

        const ensured = await ensureMedicineWithCode(conn, {
          medicineName,
          unit,
          defaultMinThreshold: minThreshold,
        });

        const [[existingBatch]] = await conn.query(
          `SELECT id, quantity FROM medicine_batches
           WHERE facility_id = ? AND medicine_id = ? AND batch_number = ?
           LIMIT 1`,
          [facilityId, ensured.medicineId, batchNumber],
        );

        let batchId;
        let balanceAfter;
        if (existingBatch) {
          balanceAfter = Number(existingBatch.quantity) + quantity;
          const nextStatus = computeBatchStatus(balanceAfter, minThreshold, expiryDate);
          await conn.query(
            `UPDATE medicine_batches SET quantity = ?, status = ? WHERE id = ?`,
            [balanceAfter, nextStatus, existingBatch.id],
          );
          batchId = Number(existingBatch.id);
        } else {
          balanceAfter = quantity;
          const status = computeBatchStatus(quantity, minThreshold, expiryDate);
          const [batchInsert] = await conn.query(
            `INSERT INTO medicine_batches
               (facility_id, medicine_id, batch_number, quantity, initial_quantity, unit,
                supplier_name, min_threshold, expiry_date, received_at, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              facilityId,
              ensured.medicineId,
              batchNumber,
              quantity,
              quantity,
              unit,
              supplierName,
              minThreshold,
              expiryDate,
              receivedDate,
              status,
            ],
          );
          batchId = Number(batchInsert.insertId);
        }

        await conn.query(
          `INSERT INTO stock_transactions
             (facility_id, medicine_id, batch_id, performed_by, transaction_type,
              quantity, balance_after, reference_id, reference_type, remarks)
           VALUES (?, ?, ?, ?, 'stock_in', ?, ?, ?, 'stock_addition', ?)`,
          [
            facilityId,
            ensured.medicineId,
            batchId,
            userId,
            quantity,
            balanceAfter,
            batchId,
            `Imported via ${sourceFile}`,
          ],
        );

        count += 1;
      }

      if (count > 0) {
        await logAuditEvent(conn, {
          userId,
          facilityId,
          action: 'STOCK_BULK_IMPORTED',
          entityType: 'medicine_batch',
          entityId: facilityId,
          details: { importedCount: count, sourceFile },
          req,
        });
      }

      return count;
    });

    return res.status(201).json({
      ok: true,
      importedCount,
      message: `Imported ${importedCount} medicine batch(es) successfully.`,
    });
  }),
);

/**
 * POST /api/inventory/stock/remove
 * Deducts stock from a selected batch, preventing negative inventory and logging an immutable transaction.
 */
router.post(
  '/stock/remove',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    const batchId = Number(req.body?.batchId);
    const quantity = Number(req.body?.quantity);
    const transactionType =
      typeof req.body?.transactionType === 'string' ? req.body.transactionType.trim().toLowerCase() : '';
    const remarks =
      typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 500) || null : null;

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Select a valid batch.');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Removal quantity must be a positive whole number.');
    }
    if (!REMOVE_TYPES.has(transactionType)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Transaction type must be Dispensed, Internal Usage, Damaged, Expired, or Adjustment.',
      );
    }

    const result = await withTransaction(async (conn) => {
      const [batchRows] = await conn.query(
        `SELECT mb.id, mb.medicine_id, mb.batch_number, mb.quantity, mb.min_threshold, mb.expiry_date,
                m.medicine_name
         FROM medicine_batches mb
         INNER JOIN medicines m ON m.id = mb.medicine_id
         WHERE mb.id = ? AND mb.facility_id = ?
         LIMIT 1
         FOR UPDATE`,
        [batchId, facilityId],
      );

      const batch = batchRows[0];
      if (!batch) {
        throw new AppError(404, 'NOT_FOUND', 'Batch not found in your facility inventory.');
      }

      const currentQty = Number(batch.quantity);
      if (quantity > currentQty) {
        throw new AppError(
          400,
          'INSUFFICIENT_STOCK',
          `Cannot remove ${quantity} units from Batch ${batch.batch_number}. Only ${currentQty} units available.`,
        );
      }

      const nextQty = currentQty - quantity;
      const nextStatus = computeBatchStatus(nextQty, Number(batch.min_threshold), batch.expiry_date);

      await conn.query(
        'UPDATE medicine_batches SET quantity = ?, status = ? WHERE id = ? AND facility_id = ?',
        [nextQty, nextStatus, batchId, facilityId],
      );

      const [txInsert] = await conn.query(
        `INSERT INTO stock_transactions
           (facility_id, medicine_id, batch_id, performed_by, transaction_type,
            quantity, balance_after, reference_id, reference_type, remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'stock_removal', ?)`,
        [
          facilityId,
          batch.medicine_id,
          batchId,
          userId,
          transactionType,
          -quantity,
          nextQty,
          batchId,
          remarks,
        ],
      );

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'STOCK_REMOVED',
        entityType: 'medicine_batch',
        entityId: batchId,
        details: {
          medicineId: Number(batch.medicine_id),
          medicineName: batch.medicine_name,
          batchNumber: batch.batch_number,
          transactionType,
          removedQuantity: quantity,
          balanceAfter: nextQty,
          remarks,
        },
        req,
      });

      return {
        transactionId: Number(txInsert.insertId),
        batchId: Number(batch.id),
        medicineName: batch.medicine_name,
        batchNumber: batch.batch_number,
        balanceAfter: nextQty,
        status: nextStatus,
      };
    });

    return res.status(200).json({
      ok: true,
      message: `Removed ${quantity} units from ${result.medicineName} (Batch ${result.batchNumber}). Remaining: ${result.balanceAfter}.`,
      ...result,
    });
  }),
);

/**
 * PATCH /api/inventory/batches/:batchId
 * Edits batch metadata or adjusts quantity (logging an immutable adjustment transaction if qty changes).
 */
router.patch(
  '/batches/:batchId',
  asyncHandler(async (req, res) => {
    const batchId = Number(req.params.batchId);
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid batchId.');
    }

    const batchNumber =
      typeof req.body?.batchNumber === 'string' ? req.body.batchNumber.trim().slice(0, 100) : undefined;
    const expiryDate =
      typeof req.body?.expiryDate === 'string' ? req.body.expiryDate.trim() : undefined;
    const receivedAt =
      req.body?.receivedAt !== undefined
        ? (typeof req.body.receivedAt === 'string' && req.body.receivedAt.trim()
            ? req.body.receivedAt.trim()
            : null)
        : undefined;
    const supplierName =
      req.body?.supplierName !== undefined
        ? (typeof req.body.supplierName === 'string'
            ? req.body.supplierName.trim().slice(0, 150) || null
            : null)
        : undefined;
    const minThreshold =
      req.body?.minThreshold !== undefined ? Number(req.body.minThreshold) : undefined;
    const quantity =
      req.body?.quantity !== undefined ? Number(req.body.quantity) : undefined;
    const remarks =
      typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 500) || null : null;

    if (batchNumber !== undefined && !batchNumber) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Batch number cannot be empty.');
    }
    if (expiryDate !== undefined && !isValidCalendarDate(expiryDate)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Expiry date must be YYYY-MM-DD.');
    }
    if (receivedAt !== undefined && receivedAt !== null && !isValidCalendarDate(receivedAt)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Received date must be YYYY-MM-DD.');
    }
    if (minThreshold !== undefined && (!Number.isInteger(minThreshold) || minThreshold < 0)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Minimum threshold must be a non-negative integer.');
    }
    if (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 0)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Quantity cannot be negative.');
    }

    await withTransaction(async (conn) => {
      const [rows] = await conn.query(
        `SELECT id, medicine_id, batch_number, quantity, min_threshold, expiry_date
         FROM medicine_batches
         WHERE id = ? AND facility_id = ?
         LIMIT 1
         FOR UPDATE`,
        [batchId, facilityId],
      );
      const current = rows[0];
      if (!current) {
        throw new AppError(404, 'NOT_FOUND', 'Batch not found.');
      }

      const nextQty = quantity !== undefined ? quantity : Number(current.quantity);
      const nextMin = minThreshold !== undefined ? minThreshold : Number(current.min_threshold);
      const nextExpiry = expiryDate !== undefined ? expiryDate : current.expiry_date;
      const nextBatchNumber = batchNumber !== undefined ? batchNumber : current.batch_number;
      const nextStatus = computeBatchStatus(nextQty, nextMin, nextExpiry);

      const updates = ['batch_number = ?', 'quantity = ?', 'min_threshold = ?', 'expiry_date = ?', 'status = ?'];
      const values = [nextBatchNumber, nextQty, nextMin, nextExpiry, nextStatus];

      if (receivedAt !== undefined) {
        updates.push('received_at = ?');
        values.push(receivedAt);
      }
      if (supplierName !== undefined) {
        updates.push('supplier_name = ?');
        values.push(supplierName);
      }

      await conn.query(
        `UPDATE medicine_batches SET ${updates.join(', ')} WHERE id = ? AND facility_id = ?`,
        [...values, batchId, facilityId],
      );

      const qtyDelta = nextQty - Number(current.quantity);
      if (qtyDelta !== 0) {
        await conn.query(
          `INSERT INTO stock_transactions
             (facility_id, medicine_id, batch_id, performed_by, transaction_type,
              quantity, balance_after, reference_id, reference_type, remarks)
           VALUES (?, ?, ?, ?, 'adjustment', ?, ?, ?, 'batch_edit', ?)`,
          [
            facilityId,
            current.medicine_id,
            batchId,
            userId,
            qtyDelta,
            nextQty,
            batchId,
            remarks || `Batch quantity adjusted from ${current.quantity} to ${nextQty}`,
          ],
        );
      }

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'BATCH_UPDATED',
        entityType: 'medicine_batch',
        entityId: batchId,
        details: { batchNumber: nextBatchNumber, quantity: nextQty, expiryDate: nextExpiry, supplierName },
        req,
      });
    });

    return res.status(200).json({ ok: true, message: 'Batch updated successfully.' });
  }),
);

/**
 * DELETE /api/inventory/batches/:batchId
 * Deletes a batch while preserving historical stock_transactions audit records.
 */
router.delete(
  '/batches/:batchId',
  asyncHandler(async (req, res) => {
    const batchId = Number(req.params.batchId);
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid batchId.');
    }

    await withTransaction(async (conn) => {
      const [rows] = await conn.query(
        `SELECT mb.id, mb.medicine_id, mb.batch_number, mb.quantity, m.medicine_name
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

      if (Number(batch.quantity) > 0) {
        await conn.query(
          `INSERT INTO stock_transactions
             (facility_id, medicine_id, batch_id, performed_by, transaction_type,
              quantity, balance_after, reference_id, reference_type, remarks)
           VALUES (?, ?, ?, ?, 'adjustment', ?, 0, ?, 'batch_deleted', ?)`,
          [
            facilityId,
            batch.medicine_id,
            batchId,
            userId,
            -Number(batch.quantity),
            batchId,
            `Batch ${batch.batch_number} removed from active inventory`,
          ],
        );
      }

      await conn.query('DELETE FROM medicine_batches WHERE id = ? AND facility_id = ?', [
        batchId,
        facilityId,
      ]);

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'BATCH_DELETED',
        entityType: 'medicine_batch',
        entityId: batchId,
        details: {
          medicineId: Number(batch.medicine_id),
          medicineName: batch.medicine_name,
          batchNumber: batch.batch_number,
          previousQuantity: Number(batch.quantity),
        },
        req,
      });
    });

    return res.status(200).json({ ok: true, message: 'Batch deleted cleanly.' });
  }),
);

/**
 * POST /api/inventory/parse-stock-ai
 * Worst-case smart parser: extracts structured medicine batch rows from messy
 * CSV/Excel text using Gemini AI (with a deterministic line-parser fallback).
 */
router.post(
  '/parse-stock-ai',
  asyncHandler(async (req, res) => {
    const rawText =
      typeof req.body?.rawText === 'string' ? req.body.rawText.trim().slice(0, 12000) : '';
    if (!rawText) {
      throw new AppError(400, 'VALIDATION_ERROR', 'No spreadsheet text provided to parse.');
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const defaultFutureIso = `${new Date().getFullYear() + 1}-12-31`;
    const stamp = Date.now().toString().slice(-5);

    const normalizeParsedRows = (items) => {
      const valid = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i] || {};
        const medicineName = String(item.medicineName || '').trim().slice(0, 180);
        const qty = Number(item.quantity);
        let expiryDate = String(item.expiryDate || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) || expiryDate < todayIso) {
          expiryDate = defaultFutureIso;
        }
        if (!medicineName || !Number.isFinite(qty) || qty <= 0) continue;

        const minNum = Number(item.minThreshold);
        valid.push({
          medicineName,
          quantity: Math.round(qty),
          expiryDate,
          batchNumber: String(item.batchNumber || '').trim() || `AI-${stamp}-${i + 1}`,
          unit: String(item.unit || '').trim() || 'units',
          minThreshold: Number.isInteger(minNum) && minNum >= 0 ? minNum : 20,
          supplierName: item.supplierName ? String(item.supplierName).trim().slice(0, 120) : undefined,
        });
      }
      return valid;
    };

    const deterministicExtract = () => {
      const lines = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const extracted = [];
      for (const line of lines) {
        if (/medicine|item|drug|quantity|qty|expiry/i.test(line) && !/\d{4}-\d{2}-\d{2}/.test(line)) {
          continue;
        }
        const parts = line.split(/[,\t|;]+/).map((p) => p.trim()).filter(Boolean);
        if (parts.length < 2) continue;
        const namePart = parts.find((p) => /[a-zA-Z]{2,}/.test(p) && !/^\d{4}-\d{2}-\d{2}$/.test(p));
        const qtyPart = parts.find((p) => /^\d+$/.test(p) && Number(p) > 0 && Number(p) < 1000000);
        const datePart = parts.find((p) => /^\d{4}-\d{2}-\d{2}$/.test(p));
        if (namePart && qtyPart) {
          extracted.push({
            medicineName: namePart,
            quantity: Number(qtyPart),
            expiryDate: datePart || defaultFutureIso,
          });
        }
      }
      return normalizeParsedRows(extracted);
    };

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.status(200).json({
        ok: true,
        usedAi: false,
        rows: deterministicExtract(),
        message: 'Parsed rows using smart fallback.',
      });
    }

    const prompt = [
      'Extract medicine inventory rows from the messy spreadsheet text below.',
      'Return ONLY valid JSON matching: {"rows":[{"medicineName":"string","quantity":number,"expiryDate":"YYYY-MM-DD","batchNumber":"string","unit":"string","minThreshold":number,"supplierName":"string"}]}',
      `If expiryDate is missing or unclear, use "${defaultFutureIso}".`,
      'If batchNumber is missing, omit or leave empty. Quantity must be a positive integer.',
      '',
      'SPREADSHEET_TEXT:',
      rawText,
    ].join('\n');

    const candidateModels = ['gemini-3.5-flash-lite', 'gemini-flash-latest'];
    for (const modelName of candidateModels) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 2048,
                responseMimeType: 'application/json',
              },
            }),
          },
        );
        clearTimeout(timeout);
        if (!response.ok) continue;

        const data = await response.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text)
            .filter(Boolean)
            .join('\n')
            .trim() || '';
        const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsed = JSON.parse(cleaned);
        if (Array.isArray(parsed?.rows)) {
          const rows = normalizeParsedRows(parsed.rows);
          if (rows.length > 0) {
            return res.status(200).json({
              ok: true,
              usedAi: true,
              model: modelName,
              rows,
              message: `AI extracted ${rows.length} medicine row(s).`,
            });
          }
        }
      } catch {
        clearTimeout(timeout);
        // try next model or fall back
      }
    }

    return res.status(200).json({
      ok: true,
      usedAi: false,
      rows: deterministicExtract(),
      message: 'Parsed rows using smart fallback.',
    });
  }),
);

export default router;
