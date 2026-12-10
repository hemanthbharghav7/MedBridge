import express from 'express';
import pool from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

const CONSUMPTION_TYPES = "'consumption', 'dispensed', 'internal_usage'";

function addDaysToIsoDate(days) {
  const dt = new Date(Date.now() + days * 86400000);
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes validated backend intelligence metrics strictly from MySQL tables.
 * Gemini never invents or alters these numbers.
 */
async function buildFacilityIntelligence(facilityId) {
  const [
    [facilityRows],
    [stockRows],
    [consumptionRows],
    [lastRestockRows],
    [supplierLeadRows],
    [openShortageRows],
  ] = await Promise.all([
    pool.query(
      'SELECT id, facility_name, facility_type, city, state, pin_code FROM facilities WHERE id = ? LIMIT 1',
      [facilityId],
    ),
    pool.query(
      `SELECT
         m.id AS medicine_id,
         m.medicine_code,
         m.medicine_name,
         m.unit,
         COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity ELSE 0 END), 0) AS usable_qty,
         COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() AND DATEDIFF(mb.expiry_date, CURDATE()) <= 30 THEN mb.quantity ELSE 0 END), 0) AS near_expiry_qty,
         COALESCE(SUM(CASE WHEN mb.expiry_date < CURDATE() THEN mb.quantity ELSE 0 END), 0) AS expired_qty,
         COALESCE(MIN(mb.min_threshold), m.default_min_threshold) AS safety_stock,
         COALESCE(MAX(mb.max_threshold), m.default_max_threshold) AS max_threshold
       FROM medicine_batches mb
       INNER JOIN medicines m ON m.id = mb.medicine_id
       WHERE mb.facility_id = ?
       GROUP BY m.id, m.medicine_code, m.medicine_name, m.unit, m.default_min_threshold, m.default_max_threshold
       ORDER BY m.medicine_name ASC`,
      [facilityId],
    ),
    pool.query(
      `SELECT
         medicine_id,
         COALESCE(SUM(CASE WHEN transaction_date >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN ABS(quantity) ELSE 0 END), 0) AS consumed_7d,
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
      `SELECT medicine_id, DATEDIFF(CURDATE(), MAX(DATE(transaction_date))) AS days_since_restock
       FROM stock_transactions
       WHERE facility_id = ? AND transaction_type IN ('initial_stock', 'stock_in', 'transfer_in')
       GROUP BY medicine_id`,
      [facilityId],
    ),
    pool.query(
      `SELECT COALESCE(ROUND(AVG(lead_time_days)), 5) AS avg_lead_time
       FROM suppliers WHERE (facility_id = ? OR facility_id IS NULL) AND is_active = TRUE`,
      [facilityId],
    ),
    pool.query(
      `SELECT COUNT(*) AS open_needs FROM shortage_requests WHERE facility_id = ? AND status = 'open'`,
      [facilityId],
    ),
  ]);

  const facility = facilityRows[0] || {};
  const leadTimeDays = Number(supplierLeadRows[0]?.avg_lead_time || 5);
  const consMap = new Map(consumptionRows.map((r) => [Number(r.medicine_id), r]));
  const restockMap = new Map(lastRestockRows.map((r) => [Number(r.medicine_id), Number(r.days_since_restock)]));

  const stockoutPredictions = [];
  const rootCauses = [];
  const recommendedActions = [];
  const whatIfAnalysis = [];

  let totalUsableUnits = 0;
  let lowStockCount = 0;
  let criticalCount = 0;
  let nearExpiryMedicines = 0;

  for (const row of stockRows) {
    const medId = Number(row.medicine_id);
    const availableQuantity = Number(row.usable_qty || 0);
    const nearExpiryQty = Number(row.near_expiry_qty || 0);
    const safetyStock = Number(row.safety_stock || 20);
    const maxThreshold = Number(row.max_threshold || 500);

    totalUsableUnits += availableQuantity;
    if (availableQuantity <= Math.ceil(safetyStock * 0.5)) criticalCount += 1;
    else if (availableQuantity <= safetyStock) lowStockCount += 1;
    if (nearExpiryQty > 0) nearExpiryMedicines += 1;

    const c = consMap.get(medId);
    const activeDays = c ? Number(c.active_days || 0) : 0;
    const consumed7d = c ? Number(c.consumed_7d || 0) : 0;
    const consumed30d = c ? Number(c.consumed_30d || 0) : 0;
    const consumed90d = c ? Number(c.consumed_90d || 0) : 0;
    const spanDays = c ? Math.min(90, Math.max(1, Number(c.span_days || 1))) : 0;

    const hasTrend = activeDays >= 3 && consumed90d > 0;
    const avgDailyConsumption = hasTrend
      ? Number((consumed90d / Math.max(spanDays, activeDays)).toFixed(2))
      : 0;
    const avg7dDaily = consumed7d > 0 ? consumed7d / 7 : 0;
    const avg30dDaily = consumed30d > 0 ? consumed30d / 30 : 0;

    const estimatedCoverageDays =
      hasTrend && avgDailyConsumption > 0
        ? Math.floor(availableQuantity / avgDailyConsumption)
        : null;

    const predictedStockoutDate =
      estimatedCoverageDays !== null ? addDaysToIsoDate(estimatedCoverageDays) : null;

    let riskLevel = 'low';
    if (availableQuantity === 0) {
      riskLevel = 'critical';
    } else if (estimatedCoverageDays !== null) {
      if (estimatedCoverageDays <= leadTimeDays) riskLevel = 'critical';
      else if (estimatedCoverageDays <= leadTimeDays * 2) riskLevel = 'high';
      else if (availableQuantity <= safetyStock) riskLevel = 'moderate';
    } else if (availableQuantity <= Math.ceil(safetyStock * 0.5)) {
      riskLevel = 'critical';
    } else if (availableQuantity <= safetyStock) {
      riskLevel = 'moderate';
    }

    stockoutPredictions.push({
      medicineId: medId,
      medicineCode: row.medicine_code || `MB-MED-${String(medId).padStart(4, '0')}`,
      medicineName: row.medicine_name,
      unit: row.unit || 'units',
      availableQuantity,
      safetyStock,
      avgDailyConsumption: hasTrend ? avgDailyConsumption : null,
      estimatedCoverageDays,
      predictedStockoutDate,
      riskLevel,
      leadTimeDays,
      hasTrend,
    });

    // B. Root Cause Analysis (ONLY causes supported by real MySQL data)
    const causes = [];
    if (hasTrend && avg30dDaily > 0 && avg7dDaily > avg30dDaily * 1.2) {
      causes.push({
        factor: 'Increased consumption',
        evidence: `7-day pace (${avg7dDaily.toFixed(1)}/day) is >20% above 30-day average (${avg30dDaily.toFixed(1)}/day).`,
      });
    }
    if (availableQuantity <= safetyStock) {
      causes.push({
        factor: 'Insufficient stock',
        evidence: `Usable stock (${availableQuantity}) is at or below minimum threshold (${safetyStock}).`,
      });
    }
    if (hasTrend && safetyStock < Math.ceil(avgDailyConsumption * leadTimeDays)) {
      causes.push({
        factor: 'Inadequate safety stock',
        evidence: `Safety threshold (${safetyStock}) is below lead-time demand (~${Math.ceil(avgDailyConsumption * leadTimeDays)} over ${leadTimeDays}d).`,
      });
    }
    const daysSinceRestock = restockMap.get(medId);
    if (daysSinceRestock !== undefined && daysSinceRestock > 14 && availableQuantity <= safetyStock) {
      causes.push({
        factor: 'Irregular replenishment',
        evidence: `Last stock receipt was ${daysSinceRestock} days ago.`,
      });
    }
    if (nearExpiryQty > 0 && availableQuantity > 0 && nearExpiryQty / availableQuantity >= 0.3) {
      causes.push({
        factor: 'Near-expiry stock pressure',
        evidence: `${nearExpiryQty} of ${availableQuantity} usable units expire within 30 days.`,
      });
    }

    if (causes.length > 0 && (riskLevel === 'critical' || riskLevel === 'high' || riskLevel === 'moderate')) {
      rootCauses.push({
        medicineId: medId,
        medicineCode: row.medicine_code || `MB-MED-${String(medId).padStart(4, '0')}`,
        medicineName: row.medicine_name,
        riskLevel,
        causes,
      });
    }

    // D. Recommended Actions
    if (riskLevel === 'critical' || riskLevel === 'high') {
      recommendedActions.push({
        medicineId: medId,
        medicineName: row.medicine_name,
        actionType: 'Initiate procurement',
        priority: riskLevel,
        reason:
          estimatedCoverageDays !== null
            ? `Estimated ~${estimatedCoverageDays}d coverage vs ${leadTimeDays}d supplier lead time.`
            : `Usable stock (${availableQuantity}) is below safety threshold (${safetyStock}).`,
        targetRoute: '/app/procurement',
      });
      recommendedActions.push({
        medicineId: medId,
        medicineName: row.medicine_name,
        actionType: 'Request redistribution',
        priority: riskLevel,
        reason: `Check nearby facilities holding surplus of ${row.medicine_code || row.medicine_name} or post a Shortage Need.`,
        targetRoute: '/app/inventory',
      });
    } else if (nearExpiryQty > 0) {
      recommendedActions.push({
        medicineId: medId,
        medicineName: row.medicine_name,
        actionType: 'Review expiry batches',
        priority: 'moderate',
        reason: `${nearExpiryQty} ${row.unit || 'units'} expire within 30 days—prioritize FEFO dispensing or eligible transfer.`,
        targetRoute: '/app/expiry',
      });
    } else if (availableQuantity > maxThreshold) {
      recommendedActions.push({
        medicineId: medId,
        medicineName: row.medicine_name,
        actionType: 'Monitor surplus',
        priority: 'info',
        reason: `Stock (${availableQuantity}) exceeds max target (${maxThreshold}); available for network redistribution.`,
        targetRoute: '/app/redistribution',
      });
    }

    // E. What-If Analysis (Estimates only for at-risk items)
    if (riskLevel === 'critical' || riskLevel === 'high' || riskLevel === 'moderate') {
      const dailyRate = avgDailyConsumption > 0 ? avgDailyConsumption : Math.max(1, Math.ceil(safetyStock / 15));
      const baseDays = Math.floor(availableQuantity / dailyRate);
      const redistQty = Math.max(safetyStock, Math.ceil(dailyRate * 10));
      const procQty = Math.max(safetyStock * 2, Math.ceil(dailyRate * 30) - availableQuantity);

      whatIfAnalysis.push({
        medicineId: medId,
        medicineName: row.medicine_name,
        isEstimateNote: hasTrend
          ? 'Estimated from recorded daily consumption.'
          : 'Rough estimate (insufficient daily consumption history).',
        scenarios: [
          {
            scenario: 'No Action',
            projectedCoverageDays: baseDays,
            outcome: baseDays <= leadTimeDays ? 'High stockout risk' : 'Buffer depleting',
          },
          {
            scenario: 'Redistribution',
            projectedCoverageDays: Math.floor((availableQuantity + redistQty) / dailyRate),
            outcome: `Short-term relief (+~${redistQty} ${row.unit || 'units'})`,
          },
          {
            scenario: 'Procurement',
            projectedCoverageDays: Math.floor((availableQuantity + procQty) / dailyRate),
            outcome: `Replenished after ${leadTimeDays}d lead time (+~${procQty})`,
          },
          {
            scenario: 'Redistribution + Procurement',
            projectedCoverageDays: Math.floor((availableQuantity + redistQty + procQty) / dailyRate),
            outcome: 'Immediate bridge + sustained 30d+ safety coverage',
          },
        ],
      });
    }
  }

  return {
    situationReport: {
      facilityName: facility.facility_name || 'Facility',
      location: [facility.city, facility.state].filter(Boolean).join(', '),
      totalMedicines: stockRows.length,
      totalUsableUnits,
      lowStockCount,
      criticalCount,
      nearExpiryMedicines,
      openShortageNeeds: Number(openShortageRows[0]?.open_needs || 0),
      leadTimeDays,
    },
    rootCauses,
    stockoutPredictions,
    recommendedActions: recommendedActions.slice(0, 12),
    whatIfAnalysis: whatIfAnalysis.slice(0, 6),
  };
}

function buildDeterministicExplanation(intel) {
  const r = intel.situationReport;
  if (r.totalMedicines === 0) {
    return `${r.facilityName} currently has no active medicine batches recorded in inventory. Add medicine stock or upload your initial stock CSV to activate stockout predictions and root-cause analysis.`;
  }

  const lines = [
    `${r.facilityName} (${r.location}) currently tracks ${r.totalMedicines} medicine(s) totaling ${r.totalUsableUnits.toLocaleString()} usable units.`,
  ];

  if (r.criticalCount > 0 || r.lowStockCount > 0) {
    lines.push(
      `Immediate attention: ${r.criticalCount} critical and ${r.lowStockCount} low-stock medicine(s) require action against an average ${r.leadTimeDays}-day supplier lead time.`,
    );
  } else {
    lines.push('All tracked medicines are currently above minimum safety thresholds.');
  }

  if (r.nearExpiryMedicines > 0) {
    lines.push(
      `${r.nearExpiryMedicines} medicine(s) have batches expiring within 30 days—use oldest stock first or share extra stock with nearby facilities.`,
    );
  }

  if (intel.rootCauses.length > 0) {
    const top = intel.rootCauses[0];
    lines.push(
      `Top risk driver: ${top.medicineName} (${top.causes.map((c) => c.factor).join(', ')}).`,
    );
  }

  return lines.join(' ');
}

/**
 * GET /api/ai/intelligence
 * Returns deterministic MySQL-calculated Situation Report, Root Cause Analysis,
 * Stockout Predictions, Recommended Actions, and What-If Analysis.
 */
router.get(
  '/intelligence',
  asyncHandler(async (req, res) => {
    const intel = await buildFacilityIntelligence(req.user.facilityId);
    return res.status(200).json({
      ok: true,
      ...intel,
      deterministicSummary: buildDeterministicExplanation(intel),
    });
  }),
);

function buildDeterministicAnswer(question, intel) {
  const q = question.toLowerCase();
  const r = intel.situationReport;

  if (r.totalMedicines === 0) {
    return `${r.facilityName} has no medicine batches added yet. Add your first medicine batch in Medicine Inventory to get stock, expiry, and order guidance.`;
  }

  if (q.includes('expir') || q.includes('waste') || q.includes('old')) {
    const expItems = intel.recommendedActions.filter((a) =>
      String(a.action || '').toLowerCase().includes('expir') ||
      String(a.reason || '').toLowerCase().includes('expir'),
    );
    if (r.nearExpiryMedicines === 0 && expItems.length === 0) {
      return `Good news: ${r.facilityName} has no medicines expiring within the next 30 days.`;
    }
    const names = expItems
      .slice(0, 4)
      .map((a) => `${a.medicineName} (${a.reason})`)
      .join('; ');
    return `${r.nearExpiryMedicines} medicine(s) are expiring within 30 days. ${names ? `Focus on: ${names}. ` : ''}Use the oldest batches first or offer extra units to nearby facilities on Surplus & Redistribution.`;
  }

  if (q.includes('low') || q.includes('run out') || q.includes('stockout') || q.includes('short')) {
    const atRisk = intel.stockoutPredictions.filter((p) => p.riskLevel !== 'low');
    if (atRisk.length === 0) {
      return `All ${r.totalMedicines} tracked medicines are currently above safe stock levels.`;
    }
    const list = atRisk
      .slice(0, 4)
      .map((p) =>
        p.daysUntilStockout !== null
          ? `${p.medicineName} (${p.usableQuantity} left, ~${p.daysUntilStockout} days left)`
          : `${p.medicineName} (${p.usableQuantity} left, ${p.riskLevel} risk)`,
      )
      .join('; ');
    return `${atRisk.length} medicine(s) need attention: ${list}. You can request a transfer from nearby facilities or place a restock order.`;
  }

  if (q.includes('order') || q.includes('buy') || q.includes('procure') || q.includes('restock')) {
    const orderActions = intel.recommendedActions.filter((a) => a.type === 'procurement');
    if (orderActions.length === 0) {
      return `No urgent orders are needed right now—your ${r.totalMedicines} tracked medicines are well stocked.`;
    }
    const list = orderActions
      .slice(0, 4)
      .map((a) => `${a.medicineName}: ${a.action}`)
      .join('; ');
    return `Suggested restock actions: ${list}. Visit Procurement Planning to review and confirm orders.`;
  }

  return buildDeterministicExplanation(intel);
}

async function callGeminiWithFallback(prompt, fallbackText) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      usedGemini: false,
      text: fallbackText,
      fallbackReason: 'AI summary is using live facility calculations.',
    };
  }

  const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'];
  let lastHttpStatus = null;

  try {
    for (const modelName of candidateModels) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 420,
            },
          }),
        },
      );

      if (!response.ok) {
        lastHttpStatus = response.status;
        continue;
      }

      const data = await response.json();
      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text)
          .filter(Boolean)
          .join('\n')
          .trim() || '';

      if (text) {
        return {
          usedGemini: true,
          model: modelName,
          text,
        };
      }
    }

    return {
      usedGemini: false,
      text: fallbackText,
      fallbackReason: lastHttpStatus
        ? `Showing live facility summary (AI service status ${lastHttpStatus}).`
        : 'Showing live facility summary.',
    };
  } catch {
    return {
      usedGemini: false,
      text: fallbackText,
      fallbackReason: 'Showing live facility summary.',
    };
  }
}

/**
 * POST /api/ai/explain
 * Calls Google Gemini API strictly from the backend using validated backend numbers.
 * Never lets Gemini invent numbers; falls back cleanly if Gemini is unavailable.
 */
router.post(
  '/explain',
  asyncHandler(async (req, res) => {
    const intel = await buildFacilityIntelligence(req.user.facilityId);
    const fallbackText = buildDeterministicExplanation(intel);

    const prompt = [
      'You are a helpful pharmacy and hospital stock assistant for MEDBRIDGE.',
      'Explain the validated facility numbers below in plain, everyday language (3-5 short bullet points or 2 short paragraphs). Avoid technical jargon.',
      'STRICT RULES:',
      '- Use ONLY the exact numbers provided in the JSON below. NEVER invent, estimate, or alter any numerical figure.',
      '- Clearly note when usage history is still limited.',
      '- Do not mention patient data.',
      '',
      'VALIDATED_BACKEND_DATA:',
      JSON.stringify({
        situationReport: intel.situationReport,
        rootCauses: intel.rootCauses.slice(0, 5),
        topAtRiskPredictions: intel.stockoutPredictions
          .filter((p) => p.riskLevel !== 'low')
          .slice(0, 6),
      }),
    ].join('\n');

    const result = await callGeminiWithFallback(prompt, fallbackText);
    return res.status(200).json({
      ok: true,
      usedGemini: result.usedGemini,
      model: result.model,
      explanation: result.text,
      fallbackReason: result.fallbackReason,
    });
  }),
);

/**
 * POST /api/ai/ask
 * Answers a facility manager's plain-English question using live facility numbers.
 */
router.post(
  '/ask',
  asyncHandler(async (req, res) => {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 400) : '';
    if (!question || question.length < 3) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please enter a question to ask the assistant.');
    }

    const intel = await buildFacilityIntelligence(req.user.facilityId);
    const fallbackText = buildDeterministicAnswer(question, intel);

    const prompt = [
      'You are a friendly, clear hospital/clinic pharmacy stock assistant for MEDBRIDGE.',
      'Answer the facility manager question using ONLY the validated facility data below.',
      'STRICT RULES:',
      '- Keep the answer concise (2-4 short sentences or bullet points) in simple, non-technical language.',
      '- Never use technical terms like SKU, FEFO, or lead time; say "medicine", "use oldest stock first", or "delivery time".',
      '- Use ONLY the exact numbers in the JSON below. Never invent numbers.',
      '- If data is missing, state that clearly and suggest the next step in the app.',
      '',
      `USER_QUESTION: ${question}`,
      '',
      'VALIDATED_FACILITY_DATA:',
      JSON.stringify({
        situationReport: intel.situationReport,
        rootCauses: intel.rootCauses.slice(0, 5),
        stockoutPredictions: intel.stockoutPredictions.slice(0, 8),
        recommendedActions: intel.recommendedActions.slice(0, 8),
      }),
    ].join('\n');

    const result = await callGeminiWithFallback(prompt, fallbackText);
    return res.status(200).json({
      ok: true,
      usedGemini: result.usedGemini,
      model: result.model,
      answer: result.text,
      fallbackReason: result.fallbackReason,
    });
  }),
);

export default router;
