import { getApiBaseUrl, isBackendConfigured } from './authService';
import type {
  AiInsightItem,
  ConsumptionTrendPoint,
  DashboardOverviewData,
  DashboardOverviewResult,
  RecentActivityItem,
  SessionFacility,
  TopConsumedMedicine,
} from '../types/dashboard';

export function createEmptyDashboardOverview(
  facility: SessionFacility | null = null,
): DashboardOverviewData {
  return {
    facility,
    summary: {
      totalMedicines: 0,
      lowStockMedicines: 0,
      nearExpiryBatches: 0,
      surplusMedicines: 0,
    },
    inventoryOverview: {
      totalUnits: 0,
      inStockCount: 0,
      lowStockCount: 0,
      criticalStockoutRisks: 0,
    },
    consumptionTrends: [],
    topConsumed: [],
    expiryAlerts: {
      within30Days: 0,
      within60Days: 0,
      within90Days: 0,
      expired: 0,
    },
    aiInsights: [],
    pendingActions: {
      incomingTransfers: 0,
      outgoingTransfers: 0,
      pendingProcurements: 0,
      unreadAlerts: 0,
    },
    recentActivities: [],
    lastUpdated: '',
  };
}

function toSafeNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function normalizeTrendPoints(raw: unknown): ConsumptionTrendPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      label:
        typeof item.label === 'string'
          ? item.label
          : typeof item.date === 'string'
            ? item.date
            : typeof item.period === 'string'
              ? item.period
              : typeof item.month === 'string'
                ? item.month
                : `Period ${idx + 1}`,
      consumedUnits: toSafeNumber(
        item.consumedUnits ?? item.consumed ?? item.units ?? item.quantity,
      ),
      restockedUnits:
        item.restockedUnits !== undefined || item.restocked !== undefined
          ? toSafeNumber(item.restockedUnits ?? item.restocked)
          : undefined,
    }));
}

function normalizeTopConsumed(raw: unknown): TopConsumedMedicine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id:
        typeof item.id === 'string' || typeof item.id === 'number'
          ? item.id
          : `top-${idx}`,
      medicineName:
        typeof item.medicineName === 'string'
          ? item.medicineName
          : typeof item.medicine_name === 'string'
            ? item.medicine_name
            : typeof item.name === 'string'
              ? item.name
              : 'Unnamed Medicine',
      totalConsumed: toSafeNumber(
        item.totalConsumed ?? item.total_consumed ?? item.consumedUnits ?? item.quantity,
      ),
      unit: typeof item.unit === 'string' ? item.unit : 'units',
    }));
}

function normalizeAiInsights(raw: unknown): AiInsightItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const severityRaw = item.severity;
      const severity: AiInsightItem['severity'] =
        severityRaw === 'critical' ||
        severityRaw === 'warning' ||
        severityRaw === 'opportunity' ||
        severityRaw === 'info'
          ? severityRaw
          : 'info';

      return {
        id:
          typeof item.id === 'string' || typeof item.id === 'number'
            ? item.id
            : `insight-${idx}`,
        title: typeof item.title === 'string' ? item.title : 'Supply Insight',
        summary:
          typeof item.summary === 'string'
            ? item.summary
            : typeof item.message === 'string'
              ? item.message
              : '',
        severity,
        category: typeof item.category === 'string' ? item.category : undefined,
        createdAt:
          typeof item.createdAt === 'string'
            ? item.createdAt
            : typeof item.created_at === 'string'
              ? item.created_at
              : undefined,
      };
    });
}

function normalizeRecentActivities(raw: unknown): RecentActivityItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const txType =
        typeof item.transactionType === 'string'
          ? item.transactionType
          : typeof item.type === 'string'
            ? item.type
            : undefined;
      const medName =
        typeof item.medicineName === 'string' ? item.medicineName : undefined;
      const batchNo =
        typeof item.batchNumber === 'string' ? item.batchNumber : undefined;
      const qty =
        item.quantity !== undefined ? toSafeNumber(item.quantity) : undefined;
      const remarks =
        typeof item.remarks === 'string' && item.remarks.trim()
          ? item.remarks.trim()
          : undefined;

      const generatedTitle = medName
        ? `${medName}${txType ? ` (${txType.replace(/_/g, ' ')})` : ''}`
        : 'Inventory Event';
      const generatedDesc = [
        qty !== undefined ? `Qty: ${qty}` : null,
        batchNo ? `Batch: ${batchNo}` : null,
        remarks ?? null,
      ]
        .filter(Boolean)
        .join(' · ');

      return {
        id:
          typeof item.id === 'string' || typeof item.id === 'number'
            ? item.id
            : `activity-${idx}`,
        title:
          typeof item.title === 'string'
            ? item.title
            : typeof item.action === 'string'
              ? item.action
              : generatedTitle,
        description:
          typeof item.description === 'string'
            ? item.description
            : generatedDesc || undefined,
        type: txType,
        actor: typeof item.actor === 'string' ? item.actor : undefined,
        timestamp:
          typeof item.timestamp === 'string'
            ? item.timestamp
            : typeof item.createdAt === 'string'
              ? item.createdAt
              : typeof item.created_at === 'string'
                ? item.created_at
                : '',
      };
    });
}

function normalizeOverviewPayload(
  raw: Record<string, unknown>,
  fallbackFacility: SessionFacility | null,
): DashboardOverviewData {
  const payload =
    raw.overview && typeof raw.overview === 'object'
      ? (raw.overview as Record<string, unknown>)
      : raw.data && typeof raw.data === 'object'
        ? (raw.data as Record<string, unknown>)
        : raw;

  const summaryRaw =
    payload.summary && typeof payload.summary === 'object'
      ? (payload.summary as Record<string, unknown>)
      : payload;

  const invRaw =
    payload.inventoryOverview && typeof payload.inventoryOverview === 'object'
      ? (payload.inventoryOverview as Record<string, unknown>)
      : {};

  const expiryRaw =
    payload.expiryAlerts && typeof payload.expiryAlerts === 'object'
      ? (payload.expiryAlerts as Record<string, unknown>)
      : {};

  const pendingRaw =
    payload.pendingActions && typeof payload.pendingActions === 'object'
      ? (payload.pendingActions as Record<string, unknown>)
      : {};

  const facilityRaw =
    payload.facility && typeof payload.facility === 'object'
      ? (payload.facility as Record<string, unknown>)
      : null;

  const normalizedFacility: SessionFacility | null = facilityRaw
    ? {
        id:
          typeof facilityRaw.id === 'string' || typeof facilityRaw.id === 'number'
            ? facilityRaw.id
            : fallbackFacility?.id,
        name:
          typeof facilityRaw.name === 'string'
            ? facilityRaw.name
            : fallbackFacility?.name || '',
        type:
          typeof facilityRaw.type === 'string'
            ? facilityRaw.type
            : typeof facilityRaw.facilityType === 'string'
              ? facilityRaw.facilityType
              : typeof facilityRaw.facility_type === 'string'
                ? facilityRaw.facility_type
                : fallbackFacility?.type,
        city:
          typeof facilityRaw.city === 'string'
            ? facilityRaw.city
            : fallbackFacility?.city || '',
        state:
          typeof facilityRaw.state === 'string'
            ? facilityRaw.state
            : fallbackFacility?.state || '',
        pinCode:
          typeof facilityRaw.pinCode === 'string'
            ? facilityRaw.pinCode
            : typeof facilityRaw.pin_code === 'string'
              ? facilityRaw.pin_code
              : fallbackFacility?.pinCode || '',
      }
    : fallbackFacility;

  return {
    facility: normalizedFacility,
    summary: {
      totalMedicines: toSafeNumber(summaryRaw.totalMedicines ?? summaryRaw.total_medicines),
      lowStockMedicines: toSafeNumber(
        summaryRaw.lowStockMedicines ?? summaryRaw.low_stock_medicines,
      ),
      nearExpiryBatches: toSafeNumber(
        summaryRaw.nearExpiryBatches ?? summaryRaw.near_expiry_batches,
      ),
      surplusMedicines: toSafeNumber(
        summaryRaw.surplusMedicines ?? summaryRaw.surplus_medicines,
      ),
    },
    inventoryOverview: {
      totalUnits: toSafeNumber(invRaw.totalUnits ?? invRaw.total_units),
      inStockCount: toSafeNumber(invRaw.inStockCount ?? invRaw.in_stock_count),
      lowStockCount: toSafeNumber(invRaw.lowStockCount ?? invRaw.low_stock_count),
      criticalStockoutRisks: toSafeNumber(
        invRaw.criticalStockoutRisks ??
          invRaw.criticalCount ??
          invRaw.critical_stockout_risks,
      ),
    },
    consumptionTrends: normalizeTrendPoints(
      payload.consumptionTrends ?? payload.consumption_trends,
    ),
    topConsumed: normalizeTopConsumed(payload.topConsumed ?? payload.top_consumed),
    expiryAlerts: {
      within30Days: toSafeNumber(expiryRaw.within30Days ?? expiryRaw.within_30_days),
      within60Days: toSafeNumber(expiryRaw.within60Days ?? expiryRaw.within_60_days),
      within90Days: toSafeNumber(expiryRaw.within90Days ?? expiryRaw.within_90_days),
      expired: toSafeNumber(expiryRaw.expired),
    },
    aiInsights: normalizeAiInsights(payload.aiInsights ?? payload.ai_insights),
    pendingActions: {
      incomingTransfers: toSafeNumber(
        pendingRaw.incomingTransfers ?? pendingRaw.incoming_transfers,
      ),
      outgoingTransfers: toSafeNumber(
        pendingRaw.outgoingTransfers ?? pendingRaw.outgoing_transfers,
      ),
      pendingProcurements: toSafeNumber(
        pendingRaw.pendingProcurements ?? pendingRaw.pending_procurements,
      ),
      unreadAlerts: toSafeNumber(
        pendingRaw.unreadAlerts ??
          pendingRaw.unreadNotifications ??
          pendingRaw.unread_alerts,
      ),
    },
    recentActivities: normalizeRecentActivities(
      payload.recentActivities ?? payload.recent_activities,
    ),
    lastUpdated:
      typeof payload.lastUpdated === 'string'
        ? payload.lastUpdated
        : new Date().toISOString(),
  };
}

/**
 * Fetches live facility dashboard metrics from GET /api/dashboard/overview.
 * Never returns synthetic or hardcoded demo metrics.
 */
export async function fetchDashboardOverview(
  token: string,
  fallbackFacility: SessionFacility | null = null,
  signal?: AbortSignal,
): Promise<DashboardOverviewResult> {
  const empty = createEmptyDashboardOverview(fallbackFacility);

  if (!isBackendConfigured()) {
    return {
      ok: false,
      code: 'BACKEND_NOT_CONFIGURED',
      message:
        'Backend API endpoint (VITE_API_BASE_URL) is not configured yet. Connect the Express/MySQL backend to view live facility inventory and alerts.',
      data: empty,
    };
  }

  try {
    const response = await fetch(`${getApiBaseUrl()}/api/dashboard/overview`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      signal,
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const message = typeof json.message === 'string' ? json.message : undefined;

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        code: 'UNAUTHORIZED',
        message: message || 'Your facility session has expired. Please log in again.',
        data: empty,
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        code: 'REQUEST_FAILED',
        message: message || `Unable to load dashboard overview (${response.status}).`,
        data: empty,
      };
    }

    return {
      ok: true,
      code: 'SUCCESS',
      message: message || 'Dashboard metrics loaded.',
      data: normalizeOverviewPayload(json, fallbackFacility),
    };
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw err;
    }
    return {
      ok: false,
      code: 'REQUEST_FAILED',
      message:
        'Unable to reach the MEDBRIDGE backend server or MySQL database. Verify the server is running and retry.',
      data: empty,
    };
  }
}

