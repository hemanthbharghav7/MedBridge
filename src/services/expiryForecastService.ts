import { getApiBaseUrl, isBackendConfigured } from './authService';
import type {
  ExpiryBatchItem,
  ExpirySummary,
  ForecastChartPoint,
  ForecastMedicineItem,
  ForecastSummary,
} from '../types/expiryForecast';

interface ApiResult<T> {
  ok: boolean;
  message: string;
  data?: T;
}

async function expiryForecastRequest<T>(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<ApiResult<T>> {
  if (!isBackendConfigured()) {
    return {
      ok: false,
      message: 'Backend API endpoint (VITE_API_BASE_URL) is not configured.',
    };
  }

  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      credentials: 'include',
    });

    const json = (await response.json().catch(() => ({}))) as T & {
      ok?: boolean;
      message?: string;
    };

    if (!response.ok) {
      return {
        ok: false,
        message: json.message || `Request failed (${response.status}).`,
      };
    }

    return {
      ok: true,
      message: json.message || 'Success',
      data: json,
    };
  } catch {
    return {
      ok: false,
      message: 'Unable to reach MEDBRIDGE server. Ensure the backend is running.',
    };
  }
}

export async function fetchExpiryMonitoring(
  token: string,
  params: { bucket?: string; search?: string } = {},
): Promise<ApiResult<{ summary: ExpirySummary; items: ExpiryBatchItem[] }>> {
  const qs = new URLSearchParams();
  if (params.bucket && params.bucket !== 'all') qs.set('bucket', params.bucket);
  if (params.search) qs.set('search', params.search);
  const query = qs.toString();
  return expiryForecastRequest(`/api/expiry${query ? `?${query}` : ''}`, token, {
    method: 'GET',
  });
}

export async function writeOffExpiredBatch(
  token: string,
  batchId: number,
  remarks?: string,
): Promise<ApiResult<Record<string, unknown>>> {
  return expiryForecastRequest(`/api/expiry/write-off/${batchId}`, token, {
    method: 'POST',
    body: JSON.stringify({ remarks }),
  });
}

export async function fetchDemandForecasts(
  token: string,
  params: { horizon?: 7 | 30 | 90; search?: string } = {},
): Promise<
  ApiResult<{
    horizon: 7 | 30 | 90;
    summary: ForecastSummary;
    chartSeries: ForecastChartPoint[];
    items: ForecastMedicineItem[];
  }>
> {
  const qs = new URLSearchParams();
  if (params.horizon) qs.set('horizon', String(params.horizon));
  if (params.search) qs.set('search', params.search);
  const query = qs.toString();
  return expiryForecastRequest(`/api/forecasting${query ? `?${query}` : ''}`, token, {
    method: 'GET',
  });
}

export async function recordDailyConsumption(
  token: string,
  payload: {
    medicineId: number;
    batchId?: number | null;
    quantity: number;
    consumptionDate: string;
    remarks?: string;
  },
): Promise<ApiResult<Record<string, unknown>>> {
  return expiryForecastRequest('/api/forecasting/consumption', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
