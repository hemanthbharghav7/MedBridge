import express from 'express';
import pool from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/dashboard/overview
 * Returns real-time, facility-scoped metrics aggregated directly from MySQL.
 * Strictly enforces req.user.facilityId on every query.
 */
router.get(
  '/overview',
  authenticate,
  requireRole('facility_manager'),
  requireFacilityScope,
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;

    const [
      [facilityRows],
      [medicineStockRows],
      [expiryRows],
      [trendRows],
      [topConsumedRows],
      [insightRows],
      [pendingActionRows],
      [activityRows],
    ] = await Promise.all([
      pool.query(
        `SELECT id, facility_name, facility_type, pin_code, city, state, latitude, longitude
         FROM facilities
         WHERE id = ?
         LIMIT 1`,
        [facilityId],
      ),

      pool.query(
        `SELECT
           COUNT(*) AS totalMedicines,
           COALESCE(SUM(usable_qty), 0) AS totalUnits,
           SUM(CASE WHEN usable_qty > min_threshold THEN 1 ELSE 0 END) AS inStockCount,
           SUM(CASE WHEN usable_qty > CEIL(min_threshold * 0.5) AND usable_qty <= min_threshold THEN 1 ELSE 0 END) AS lowStockCount,
           SUM(CASE WHEN usable_qty <= CEIL(min_threshold * 0.5) THEN 1 ELSE 0 END) AS criticalCount,
           SUM(CASE WHEN usable_qty <= min_threshold THEN 1 ELSE 0 END) AS lowStockMedicines,
           SUM(CASE WHEN usable_qty > max_threshold THEN 1 ELSE 0 END) AS surplusMedicines
         FROM (
           SELECT
             mb.medicine_id,
             COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity ELSE 0 END), 0) AS usable_qty,
             MIN(mb.min_threshold) AS min_threshold,
             MAX(mb.max_threshold) AS max_threshold
           FROM medicine_batches mb
           WHERE mb.facility_id = ?
           GROUP BY mb.medicine_id
         ) AS per_medicine`,
        [facilityId],
      ),

      pool.query(
        `SELECT
           SUM(CASE WHEN quantity > 0 AND expiry_date < CURDATE() THEN 1 ELSE 0 END) AS expired,
           SUM(CASE WHEN quantity > 0 AND DATEDIFF(expiry_date, CURDATE()) BETWEEN 0 AND 30 THEN 1 ELSE 0 END) AS within30Days,
           SUM(CASE WHEN quantity > 0 AND DATEDIFF(expiry_date, CURDATE()) BETWEEN 31 AND 60 THEN 1 ELSE 0 END) AS within60Days,
           SUM(CASE WHEN quantity > 0 AND DATEDIFF(expiry_date, CURDATE()) BETWEEN 61 AND 90 THEN 1 ELSE 0 END) AS within90Days
         FROM medicine_batches
         WHERE facility_id = ?`,
        [facilityId],
      ),

      pool.query(
        `SELECT
           DATE_FORMAT(transaction_date, '%b %Y') AS label,
           COALESCE(SUM(ABS(quantity)), 0) AS consumed
         FROM stock_transactions
         WHERE facility_id = ?
           AND transaction_type IN ('consumption', 'dispensed', 'internal_usage')
           AND transaction_date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
         GROUP BY DATE_FORMAT(transaction_date, '%Y-%m'), DATE_FORMAT(transaction_date, '%b %Y')
         ORDER BY DATE_FORMAT(transaction_date, '%Y-%m') ASC`,
        [facilityId],
      ),

      pool.query(
        `SELECT
           m.medicine_name AS medicineName,
           COALESCE(SUM(ABS(st.quantity)), 0) AS quantity
         FROM stock_transactions st
         INNER JOIN medicines m ON m.id = st.medicine_id
         WHERE st.facility_id = ?
           AND st.transaction_type IN ('consumption', 'dispensed', 'internal_usage')
         GROUP BY m.id, m.medicine_name
         ORDER BY quantity DESC
         LIMIT 5`,
        [facilityId],
      ),

      pool.query(
        `SELECT id, title, message, severity, created_at AS createdAt
         FROM ai_insights
         WHERE facility_id = ?
           AND is_dismissed = FALSE
           AND (expires_at IS NULL OR expires_at > NOW())
         ORDER BY FIELD(severity, 'critical', 'warning', 'info'), created_at DESC
         LIMIT 5`,
        [facilityId],
      ),

      pool.query(
        `SELECT
           (SELECT COUNT(*) FROM transfer_requests
            WHERE to_facility_id = ? AND status IN ('suggested', 'awaiting_approval', 'approved', 'dispatched', 'pending', 'in_transit')) AS incomingTransfers,
           (SELECT COUNT(*) FROM transfer_requests
            WHERE from_facility_id = ? AND status IN ('suggested', 'awaiting_approval', 'approved', 'dispatched', 'pending', 'in_transit')) AS outgoingTransfers,
           (SELECT COUNT(*) FROM purchase_orders
            WHERE facility_id = ? AND status IN ('draft', 'pending', 'approved', 'ordered', 'partially_received')) AS pendingProcurements,
           (SELECT COUNT(*) FROM notifications
            WHERE facility_id = ? AND is_read = FALSE) AS unreadNotifications`,
        [facilityId, facilityId, facilityId, facilityId],
      ),

      pool.query(
        `SELECT
           st.id,
           st.transaction_type AS transactionType,
           m.medicine_name AS medicineName,
           mb.batch_number AS batchNumber,
           st.quantity,
           st.created_at AS createdAt,
           st.remarks
         FROM stock_transactions st
         INNER JOIN medicines m ON m.id = st.medicine_id
         LEFT JOIN medicine_batches mb ON mb.id = st.batch_id
         WHERE st.facility_id = ?
         ORDER BY st.created_at DESC, st.id DESC
         LIMIT 10`,
        [facilityId],
      ),
    ]);

    const facilityRow = facilityRows[0];
    if (!facilityRow) {
      throw new AppError(404, 'FACILITY_NOT_FOUND', 'Facility not found.');
    }

    const stockStats = medicineStockRows[0] || {};
    const expiryStats = expiryRows[0] || {};
    const pendingStats = pendingActionRows[0] || {};

    const expired = Number(expiryStats.expired || 0);
    const within30Days = Number(expiryStats.within30Days || 0);
    const within60Days = Number(expiryStats.within60Days || 0);
    const within90Days = Number(expiryStats.within90Days || 0);

    return res.status(200).json({
      facility: {
        id: Number(facilityRow.id),
        name: facilityRow.facility_name,
        facilityType: facilityRow.facility_type,
        pinCode: facilityRow.pin_code,
        city: facilityRow.city,
        state: facilityRow.state,
        latitude: facilityRow.latitude != null ? Number(facilityRow.latitude) : null,
        longitude: facilityRow.longitude != null ? Number(facilityRow.longitude) : null,
      },
      summary: {
        totalMedicines: Number(stockStats.totalMedicines || 0),
        lowStockMedicines: Number(stockStats.lowStockMedicines || 0),
        nearExpiryBatches: within30Days + within60Days + within90Days,
        surplusMedicines: Number(stockStats.surplusMedicines || 0),
      },
      inventoryOverview: {
        totalUnits: Number(stockStats.totalUnits || 0),
        inStockCount: Number(stockStats.inStockCount || 0),
        lowStockCount: Number(stockStats.lowStockCount || 0),
        criticalCount: Number(stockStats.criticalCount || 0),
      },
      consumptionTrends: trendRows.map((row) => ({
        label: row.label,
        consumed: Number(row.consumed || 0),
      })),
      topConsumed: topConsumedRows.map((row) => ({
        medicineName: row.medicineName,
        quantity: Number(row.quantity || 0),
      })),
      expiryAlerts: {
        expired,
        within30Days,
        within60Days,
        within90Days,
      },
      aiInsights: insightRows.map((row) => ({
        id: Number(row.id),
        title: row.title,
        message: row.message,
        severity: row.severity,
        createdAt: row.createdAt,
      })),
      pendingActions: {
        incomingTransfers: Number(pendingStats.incomingTransfers || 0),
        outgoingTransfers: Number(pendingStats.outgoingTransfers || 0),
        pendingProcurements: Number(pendingStats.pendingProcurements || 0),
        unreadNotifications: Number(pendingStats.unreadNotifications || 0),
      },
      recentActivities: activityRows.map((row) => ({
        id: Number(row.id),
        transactionType: row.transactionType,
        medicineName: row.medicineName,
        batchNumber: row.batchNumber ?? null,
        quantity: Number(row.quantity),
        createdAt: row.createdAt,
        remarks: row.remarks ?? null,
      })),
    });
  }),
);

export default router;
