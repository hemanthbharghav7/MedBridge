import express from 'express';
import pool, { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';
import { logAuditEvent } from '../utils/auditLogger.js';

const router = express.Router();

router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

const VALID_HORIZONS = new Set([7, 30, 90]);
const CONSUMPTION_TYPES = "'consumption', 'dispensed', 'internal_usage'";

function addDaysToIsoDate(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return dt.toISOString().slice(0, 10);
}

function computeBatchStatus(quantity, minThreshold, expiryDate) {
  const today = new Date().toISOString().slice(0, 10);
  const nearExpiryCutoff = addDaysToIsoDate(today, 30);

  if (expiryDate < today) return 'expired';
  if (quantity <= 0) return 'depleted';
  if (quantity <= Math.ceil(minThreshold * 0.5)) return 'critical';
  if (quantity <= minThreshold) return 'low_stock';
  if (expiryDate <= nearExpiryCutoff) return 'near_expiry';
  return 'active';
}

/**
 * GET /api/forecasting?horizon=30&search=
 * Calculates medicine-wise historical consumption and 7/30/90-day demand forecasts
 * from actual MySQL stock_transactions and medicine_batches.
 * Clearly distinguishes actual consumption from predicted demand and flags insufficient history.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const requestedHorizon = Number(req.query?.horizon || 30);
    const horizon = VALID_HORIZONS.has(requestedHorizon) ? requestedHorizon : 30;
    const search = typeof req.query?.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const [
      [stockRows],
      [consumptionStatsRows],
      [dailySeriesRows],
      [supplierLeadRows],
    ] = await Promise.all([
      pool.query(
        `SELECT
           m.id AS medicine_id,
           m.medicine_name,
           m.generic_name,
           m.strength,
           m.dosage_form,
           m.unit,
           COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity ELSE 0 END), 0) AS usable_stock,
           COALESCE(MIN(mb.min_threshold), m.default_min_threshold) AS safety_stock
         FROM medicine_batches mb
         INNER JOIN medicines m ON m.id = mb.medicine_id
         WHERE mb.facility_id = ?
         GROUP BY m.id, m.medicine_name, m.generic_name, m.strength, m.dosage_form, m.unit, m.default_min_threshold
         ORDER BY m.medicine_name ASC`,
        [facilityId],
      ),

      pool.query(
        `SELECT
           medicine_id,
           COALESCE(SUM(CASE WHEN transaction_date >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN ABS(quantity) ELSE 0 END), 0) AS consumed_30d,
           COALESCE(SUM(CASE WHEN transaction_date >= DATE_SUB(NOW(), INTERVAL 90 DAY) THEN ABS(quantity) ELSE 0 END), 0) AS consumed_90d,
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
           DATE_FORMAT(transaction_date, '%Y-%m-%d') AS day_date,
           COALESCE(SUM(ABS(quantity)), 0) AS actual_consumed
         FROM stock_transactions
         WHERE facility_id = ?
           AND transaction_type IN (${CONSUMPTION_TYPES})
           AND transaction_date >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
         GROUP BY DATE_FORMAT(transaction_date, '%Y-%m-%d')
         ORDER BY day_date ASC`,
        [facilityId],
      ),

      pool.query(
        `SELECT COALESCE(ROUND(AVG(lead_time_days)), 5) AS avg_lead_time
         FROM suppliers
         WHERE (facility_id = ? OR facility_id IS NULL) AND is_active = TRUE`,
        [facilityId],
      ),
    ]);

    const defaultLeadTimeDays = Number(supplierLeadRows[0]?.avg_lead_time || 5);
    const statsByMedicine = new Map(
      consumptionStatsRows.map((row) => [Number(row.medicine_id), row]),
    );

    let items = stockRows.map((row) => {
      const medId = Number(row.medicine_id);
      const currentStock = Number(row.usable_stock || 0);
      const safetyStock = Number(row.safety_stock || 20);
      const stats = statsByMedicine.get(medId);

      const actualConsumed30d = stats ? Number(stats.consumed_30d || 0) : 0;
      const actualConsumed90d = stats ? Number(stats.consumed_90d || 0) : 0;
      const activeConsumptionDays = stats ? Number(stats.active_days || 0) : 0;
      const spanDays = stats ? Math.min(90, Math.max(1, Number(stats.span_days || 1))) : 0;

      const hasSufficientHistory = activeConsumptionDays >= 3 && actualConsumed90d > 0;
      const avgDailyConsumption =
        activeConsumptionDays > 0 && actualConsumed90d > 0
          ? Number((actualConsumed90d / Math.max(spanDays, activeConsumptionDays)).toFixed(2))
          : 0;

      const forecast7d = hasSufficientHistory ? Math.ceil(avgDailyConsumption * 7) : null;
      const forecast30d = hasSufficientHistory ? Math.ceil(avgDailyConsumption * 30) : null;
      const forecast90d = hasSufficientHistory ? Math.ceil(avgDailyConsumption * 90) : null;

      const forecastedForHorizon =
        horizon === 7 ? forecast7d : horizon === 90 ? forecast90d : forecast30d;

      const expectedStockRequirement =
        forecastedForHorizon !== null
          ? Math.max(0, forecastedForHorizon + safetyStock - currentStock)
          : Math.max(0, safetyStock - currentStock);

      const estimatedDaysRemaining =
        hasSufficientHistory && avgDailyConsumption > 0
          ? Math.floor(currentStock / avgDailyConsumption)
          : null;

      let stockoutRisk = 'insufficient_data';
      if (hasSufficientHistory) {
        if (estimatedDaysRemaining !== null && estimatedDaysRemaining <= defaultLeadTimeDays) {
          stockoutRisk = 'critical';
        } else if (
          estimatedDaysRemaining !== null &&
          estimatedDaysRemaining <= defaultLeadTimeDays * 2
        ) {
          stockoutRisk = 'high';
        } else if (currentStock <= safetyStock || (estimatedDaysRemaining !== null && estimatedDaysRemaining <= horizon)) {
          stockoutRisk = 'moderate';
        } else {
          stockoutRisk = 'low';
        }
      } else if (currentStock <= safetyStock) {
        stockoutRisk = 'low_stock_no_trend';
      }

      const limitationNote = hasSufficientHistory
        ? null
        : activeConsumptionDays === 0
          ? 'No historical consumption logged yet. Record daily usage to generate demand predictions.'
          : `Only ${activeConsumptionDays} day(s) of logged consumption found (need at least 3 distinct days for reliable trend estimation).`;

      return {
        medicineId: medId,
        medicineName: row.medicine_name,
        genericName: row.generic_name || null,
        strength: row.strength || null,
        dosageForm: row.dosage_form || null,
        unit: row.unit || 'units',
        currentStock,
        safetyStock,
        leadTimeDays: defaultLeadTimeDays,
        actualConsumed30d,
        actualConsumed90d,
        activeConsumptionDays,
        avgDailyConsumption,
        hasSufficientHistory,
        forecast7d,
        forecast30d,
        forecast90d,
        forecastedForHorizon,
        expectedStockRequirement,
        estimatedDaysRemaining,
        stockoutRisk,
        limitationNote,
      };
    });

    const totalDailyProjected = items
      .filter((i) => i.hasSufficientHistory)
      .reduce((sum, i) => sum + i.avgDailyConsumption, 0);

    const chartSeries = [
      ...dailySeriesRows.map((d) => ({
        date: d.day_date,
        actualConsumed: Number(d.actual_consumed || 0),
        predictedDailyDemand: null,
      })),
    ];

    // Append projected future points ONLY if at least 1 medicine has sufficient history
    if (totalDailyProjected > 0) {
      const today = new Date().toISOString().slice(0, 10);
      const previewDays = Math.min(horizon, 14);
      for (let step = 1; step <= previewDays; step += 1) {
        chartSeries.push({
          date: addDaysToIsoDate(today, step),
          actualConsumed: null,
          predictedDailyDemand: Number(totalDailyProjected.toFixed(1)),
        });
      }
    }

    if (search) {
      items = items.filter(
        (i) =>
          i.medicineName.toLowerCase().includes(search) ||
          (i.genericName && i.genericName.toLowerCase().includes(search)),
      );
    }

    return res.status(200).json({
      ok: true,
      horizon,
      summary: {
        medicinesTracked: items.length,
        withSufficientData: items.filter((i) => i.hasSufficientHistory).length,
        insufficientDataCount: items.filter((i) => !i.hasSufficientHistory).length,
        atRiskCount: items.filter(
          (i) => i.stockoutRisk === 'critical' || i.stockoutRisk === 'high',
        ).length,
      },
      chartSeries,
      items,
    });
  }),
);

/**
 * POST /api/forecasting/consumption
 * Records daily medicine consumption manually, deducts batch quantity (FEFO if batchId omitted),
 * prevents negative stock, and writes an immutable 'consumption' transaction + audit log.
 */
router.post(
  '/consumption',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    const medicineId = Number(req.body?.medicineId);
    const batchIdInput = req.body?.batchId ? Number(req.body.batchId) : null;
    const quantity = Number(req.body?.quantity);
    const consumptionDate =
      typeof req.body?.consumptionDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.consumptionDate.trim())
        ? req.body.consumptionDate.trim()
        : new Date().toISOString().slice(0, 10);
    const remarks =
      typeof req.body?.remarks === 'string' && req.body.remarks.trim()
        ? req.body.remarks.trim().slice(0, 500)
        : 'Daily consumption logged';

    if (!Number.isInteger(medicineId) || medicineId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Select a valid medicine.');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Consumed quantity must be a positive whole number.');
    }

    const result = await withTransaction(async (conn) => {
      const [medRows] = await conn.query(
        'SELECT id, medicine_name, unit FROM medicines WHERE id = ? LIMIT 1',
        [medicineId],
      );
      const med = medRows[0];
      if (!med) {
        throw new AppError(404, 'NOT_FOUND', 'Medicine not found.');
      }

      const [batchRows] = await conn.query(
        `SELECT id, batch_number, quantity, min_threshold, expiry_date
         FROM medicine_batches
         WHERE facility_id = ? AND medicine_id = ? AND quantity > 0 AND expiry_date >= CURDATE()
         ${batchIdInput ? 'AND id = ?' : ''}
         ORDER BY expiry_date ASC, id ASC
         FOR UPDATE`,
        batchIdInput ? [facilityId, medicineId, batchIdInput] : [facilityId, medicineId],
      );

      if (batchRows.length === 0) {
        throw new AppError(
          400,
          'INSUFFICIENT_STOCK',
          `No usable non-expired stock available for ${med.medicine_name}.`,
        );
      }

      const totalUsable = batchRows.reduce((sum, b) => sum + Number(b.quantity), 0);
      if (quantity > totalUsable) {
        throw new AppError(
          400,
          'INSUFFICIENT_STOCK',
          `Cannot record ${quantity} consumed units. Only ${totalUsable} usable units available.`,
        );
      }

      let remainingToDeduct = quantity;
      const deductedBatches = [];
      const txTimestamp = `${consumptionDate} 12:00:00`;

      for (const batch of batchRows) {
        if (remainingToDeduct <= 0) break;
        const available = Number(batch.quantity);
        const deduct = Math.min(available, remainingToDeduct);
        const nextQty = available - deduct;
        const nextStatus = computeBatchStatus(
          nextQty,
          Number(batch.min_threshold),
          batch.expiry_date,
        );

        await conn.query(
          'UPDATE medicine_batches SET quantity = ?, status = ? WHERE id = ? AND facility_id = ?',
          [nextQty, nextStatus, batch.id, facilityId],
        );

        await conn.query(
          `INSERT INTO stock_transactions
             (facility_id, medicine_id, batch_id, performed_by, transaction_type,
              quantity, balance_after, reference_id, reference_type, remarks, transaction_date)
           VALUES (?, ?, ?, ?, 'consumption', ?, ?, ?, 'daily_consumption', ?, ?)`,
          [
            facilityId,
            medicineId,
            batch.id,
            userId,
            -deduct,
            nextQty,
            batch.id,
            remarks,
            txTimestamp,
          ],
        );

        deductedBatches.push({
          batchId: Number(batch.id),
          batchNumber: batch.batch_number,
          deducted: deduct,
          balanceAfter: nextQty,
        });
        remainingToDeduct -= deduct;
      }

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'DAILY_CONSUMPTION_RECORDED',
        entityType: 'medicine',
        entityId: medicineId,
        details: {
          medicineName: med.medicine_name,
          quantity,
          consumptionDate,
          deductedBatches,
          remarks,
        },
        req,
      });

      return {
        medicineName: med.medicine_name,
        unit: med.unit || 'units',
        quantity,
        consumptionDate,
        deductedBatches,
      };
    });

    return res.status(201).json({
      ok: true,
      message: `Recorded ${result.quantity} ${result.unit} consumption for ${result.medicineName}.`,
      ...result,
    });
  }),
);

export default router;
