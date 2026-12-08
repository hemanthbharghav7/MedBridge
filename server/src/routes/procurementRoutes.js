import crypto from 'node:crypto';
import express from 'express';
import pool, { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';
import { logAuditEvent } from '../utils/auditLogger.js';

const router = express.Router();
router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

const CONSUMPTION_TYPES = "'consumption', 'dispensed', 'internal_usage'";
const ACTIVE_PO_STATUSES = "'draft', 'pending', 'approved', 'ordered', 'partially_received'";

/**
 * GET /api/procurement
 * Calculates Reorder Point & Recommended Procurement Quantity from MySQL,
 * preventing duplicate recommendations when incoming orders already cover demand.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;

    const [[stockRows], [consumptionRows], [activeOrderRows], [supplierRows], [poListRows]] =
      await Promise.all([
        pool.query(
          `SELECT
             m.id AS medicine_id,
             m.medicine_code,
             m.medicine_name,
             m.unit,
             COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity ELSE 0 END), 0) AS usable_stock,
             COALESCE(MIN(mb.min_threshold), m.default_min_threshold) AS safety_stock
           FROM medicine_batches mb
           INNER JOIN medicines m ON m.id = mb.medicine_id
           WHERE mb.facility_id = ?
           GROUP BY m.id, m.medicine_code, m.medicine_name, m.unit, m.default_min_threshold
           ORDER BY m.medicine_name ASC`,
          [facilityId],
        ),
        pool.query(
          `SELECT
             medicine_id,
             COALESCE(SUM(ABS(quantity)), 0) AS consumed_90d,
             COUNT(DISTINCT DATE(transaction_date)) AS active_days,
             GREATEST(1, DATEDIFF(CURDATE(), MIN(DATE(transaction_date))) + 1) AS span_days
           FROM stock_transactions
           WHERE facility_id = ?
             AND transaction_type IN (${CONSUMPTION_TYPES})
             AND transaction_date >= DATE_SUB(NOW(), INTERVAL 90 DAY)
           GROUP BY medicine_id`,
          [facilityId],
        ),
        pool.query(
          `SELECT
             medicine_id,
             COALESCE(SUM(GREATEST(0, quantity_ordered - quantity_received)), 0) AS incoming_qty,
             COUNT(*) AS open_orders_count
           FROM purchase_orders
           WHERE facility_id = ?
             AND status IN (${ACTIVE_PO_STATUSES})
           GROUP BY medicine_id`,
          [facilityId],
        ),
        pool.query(
          `SELECT id, supplier_name, lead_time_days
           FROM suppliers
           WHERE (facility_id = ? OR facility_id IS NULL) AND is_active = TRUE
           ORDER BY supplier_name ASC`,
          [facilityId],
        ),
        pool.query(
          `SELECT
             po.id,
             po.order_number,
             po.medicine_id,
             m.medicine_code,
             m.medicine_name,
             m.unit,
             po.supplier_id,
             s.supplier_name,
             po.quantity_ordered,
             po.quantity_received,
             po.status,
             po.expected_delivery_date,
             po.notes,
             po.created_at
           FROM purchase_orders po
           INNER JOIN medicines m ON m.id = po.medicine_id
           LEFT JOIN suppliers s ON s.id = po.supplier_id
           WHERE po.facility_id = ?
           ORDER BY po.created_at DESC
           LIMIT 50`,
          [facilityId],
        ),
      ]);

    const defaultLeadTimeDays =
      supplierRows.length > 0
        ? Math.round(
            supplierRows.reduce((sum, s) => sum + Number(s.lead_time_days || 5), 0) /
              supplierRows.length,
          )
        : 5;

    const consMap = new Map(consumptionRows.map((r) => [Number(r.medicine_id), r]));
    const incomingMap = new Map(activeOrderRows.map((r) => [Number(r.medicine_id), r]));

    const recommendations = stockRows.map((row) => {
      const medId = Number(row.medicine_id);
      const usableStock = Number(row.usable_stock || 0);
      const safetyStock = Number(row.safety_stock || 20);
      const c = consMap.get(medId);

      const activeDays = c ? Number(c.active_days || 0) : 0;
      const consumed90d = c ? Number(c.consumed_90d || 0) : 0;
      const spanDays = c ? Math.min(90, Math.max(1, Number(c.span_days || 1))) : 0;
      const hasTrend = activeDays >= 3 && consumed90d > 0;

      const avgDaily = hasTrend
        ? consumed90d / Math.max(spanDays, activeDays)
        : 0;
      const forecastedDemand30d = hasTrend ? Math.ceil(avgDaily * 30) : 0;
      const expectedDemandDuringLeadTime = hasTrend
        ? Math.ceil(avgDaily * defaultLeadTimeDays)
        : 0;

      // Exact specified formulas:
      // Reorder Point = Expected Demand During Lead Time + Safety Stock
      const reorderPoint = expectedDemandDuringLeadTime + safetyStock;

      const incomingInfo = incomingMap.get(medId);
      const incomingStock = incomingInfo ? Number(incomingInfo.incoming_qty || 0) : 0;
      const activeOrdersCount = incomingInfo ? Number(incomingInfo.open_orders_count || 0) : 0;

      // Recommended Procurement Quantity = Forecasted Demand + Safety Stock - Usable Stock - Confirmed Incoming Stock
      const rawRecommendedQty =
        forecastedDemand30d + safetyStock - usableStock - incomingStock;
      const recommendedProcurementQuantity = Math.max(0, rawRecommendedQty);

      let priority = 'covered';
      if (recommendedProcurementQuantity > 0) {
        if (usableStock <= Math.ceil(safetyStock * 0.5) || usableStock === 0) {
          priority = 'critical';
        } else if (usableStock <= reorderPoint) {
          priority = 'high';
        } else {
          priority = 'moderate';
        }
      }

      return {
        medicineId: medId,
        medicineCode: row.medicine_code || `MB-MED-${String(medId).padStart(4, '0')}`,
        medicineName: row.medicine_name,
        unit: row.unit || 'units',
        usableStock,
        forecastedDemand30d,
        incomingStock,
        safetyStock,
        leadTimeDays: defaultLeadTimeDays,
        reorderPoint,
        recommendedProcurementQuantity,
        activeOrdersCount,
        alreadyCoveredByIncoming:
          activeOrdersCount > 0 && recommendedProcurementQuantity === 0,
        priority,
        hasForecastTrend: hasTrend,
      };
    });

    return res.status(200).json({
      ok: true,
      recommendations,
      purchaseOrders: poListRows.map((po) => ({
        id: Number(po.id),
        orderNumber: po.order_number,
        medicineId: Number(po.medicine_id),
        medicineCode: po.medicine_code || `MB-MED-${String(po.medicine_id).padStart(4, '0')}`,
        medicineName: po.medicine_name,
        unit: po.unit || 'units',
        supplierId: po.supplier_id ? Number(po.supplier_id) : null,
        supplierName: po.supplier_name || 'Standard Supplier',
        quantityOrdered: Number(po.quantity_ordered),
        quantityReceived: Number(po.quantity_received),
        status: po.status,
        expectedDeliveryDate: po.expected_delivery_date || null,
        notes: po.notes || null,
        createdAt: po.created_at,
      })),
      suppliers: supplierRows.map((s) => ({
        id: Number(s.id),
        supplierName: s.supplier_name,
        leadTimeDays: Number(s.lead_time_days),
      })),
    });
  }),
);

/**
 * POST /api/procurement/proposals
 * Creates an internal procurement proposal, preventing duplicate orders when
 * open purchase orders already cover the medicine's demand.
 */
router.post(
  '/proposals',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;
    const medicineId = Number(req.body?.medicineId);
    const quantityOrdered = Number(req.body?.quantityOrdered);
    const supplierId = req.body?.supplierId ? Number(req.body.supplierId) : null;
    const expectedDeliveryDate =
      typeof req.body?.expectedDeliveryDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(req.body.expectedDeliveryDate.trim())
        ? req.body.expectedDeliveryDate.trim()
        : null;
    const notes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) || null : null;

    if (!Number.isInteger(medicineId) || medicineId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Valid medicineId is required.');
    }
    if (!Number.isInteger(quantityOrdered) || quantityOrdered <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Quantity ordered must be a positive integer.');
    }

    const created = await withTransaction(async (conn) => {
      const [[med]] = await conn.query(
        'SELECT id, medicine_name FROM medicines WHERE id = ? LIMIT 1',
        [medicineId],
      );
      if (!med) {
        throw new AppError(404, 'NOT_FOUND', 'Medicine not found.');
      }

      // Guard against duplicate pending/draft proposals for the same medicine
      const [existingPending] = await conn.query(
        `SELECT id, order_number FROM purchase_orders
         WHERE facility_id = ? AND medicine_id = ? AND status IN ('draft', 'pending', 'approved')
         LIMIT 1`,
        [facilityId, medicineId],
      );
      if (existingPending.length > 0) {
        throw new AppError(
          409,
          'DUPLICATE_PROPOSAL',
          `An active proposal (${existingPending[0].order_number}) already exists for ${med.medicine_name}.`,
        );
      }

      const orderNumber = `PO-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;

      const [insertRes] = await conn.query(
        `INSERT INTO purchase_orders
           (facility_id, supplier_id, medicine_id, created_by, order_number,
            quantity_ordered, status, expected_delivery_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
        [
          facilityId,
          supplierId,
          medicineId,
          userId,
          orderNumber,
          quantityOrdered,
          expectedDeliveryDate,
          notes,
        ],
      );

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'PROCUREMENT_PROPOSAL_CREATED',
        entityType: 'purchase_order',
        entityId: insertRes.insertId,
        details: { orderNumber, medicineId, medicineName: med.medicine_name, quantityOrdered },
        req,
      });

      return {
        id: Number(insertRes.insertId),
        orderNumber,
        medicineName: med.medicine_name,
        quantityOrdered,
        status: 'pending',
      };
    });

    return res.status(201).json({
      ok: true,
      message: `Procurement proposal ${created.orderNumber} created for ${created.medicineName}.`,
      proposal: created,
    });
  }),
);

/**
 * PATCH /api/procurement/proposals/:id/status
 * Advances proposal workflow: pending -> approved (internally) -> ordered (submitted to supplier) or cancelled.
 */
router.patch(
  '/proposals/:id/status',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid proposal ID.');
    }
    if (!['approved', 'ordered', 'cancelled'].includes(nextStatus)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Status must be approved, ordered, or cancelled.',
      );
    }

    const [rows] = await pool.query(
      'SELECT id, order_number, status FROM purchase_orders WHERE id = ? AND facility_id = ? LIMIT 1',
      [id, req.user.facilityId],
    );
    const po = rows[0];
    if (!po) {
      throw new AppError(404, 'NOT_FOUND', 'Procurement proposal not found.');
    }

    await pool.query(
      'UPDATE purchase_orders SET status = ? WHERE id = ? AND facility_id = ?',
      [nextStatus, id, req.user.facilityId],
    );

    await logAuditEvent(pool, {
      userId: req.user.userId,
      facilityId: req.user.facilityId,
      action: 'PROCUREMENT_STATUS_UPDATED',
      entityType: 'purchase_order',
      entityId: id,
      details: { orderNumber: po.order_number, fromStatus: po.status, toStatus: nextStatus },
      req,
    });

    return res.status(200).json({
      ok: true,
      message: `Proposal ${po.order_number} marked as ${nextStatus}.`,
    });
  }),
);

export default router;
