import { getApiBaseUrl, isBackendConfigured } from './authService';
import type {
  AiIntelligenceResponse,
  MyShortageNeed,
  NetworkShortageNeed,
  ProcurementRecommendation,
  PurchaseOrderItem,
  ShortageUrgency,
  SupplierOption,
} from '../types/intelligenceProcurement';

interface ApiResult<T> {
  ok: boolean;
  message: string;
  data?: T;
}

async function intelligenceProcurementRequest<T>(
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

export async function fetchNetworkShortages(
  token: string,
  search = '',
): Promise<ApiResult<{ items: NetworkShortageNeed[] }>> {
  const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return intelligenceProcurementRequest(`/api/shortages/network${qs}`, token, { method: 'GET' });
}

export async function fetchMyShortages(
  token: string,
): Promise<ApiResult<{ items: MyShortageNeed[] }>> {
  return intelligenceProcurementRequest('/api/shortages/mine', token, { method: 'GET' });
}

export async function postShortageNeed(
  token: string,
  payload: {
    medicineName: string;
    quantityNeeded: number;
    unit: string;
    urgency: ShortageUrgency;
    neededByDate?: string;
    notes?: string;
  },
): Promise<ApiResult<{ shortage: MyShortageNeed }>> {
  return intelligenceProcurementRequest('/api/shortages', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateShortageStatus(
  token: string,
  id: number,
  status: 'matched' | 'fulfilled' | 'cancelled',
): Promise<ApiResult<Record<string, unknown>>> {
  return intelligenceProcurementRequest(`/api/shortages/${id}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function fetchAiIntelligence(
  token: string,
): Promise<ApiResult<AiIntelligenceResponse>> {
  return intelligenceProcurementRequest('/api/ai/intelligence', token, { method: 'GET' });
}

export async function generateGeminiExplanation(
  token: string,
): Promise<
  ApiResult<{
    usedGemini: boolean;
    model?: string;
    explanation: string;
    fallbackReason?: string;
  }>
> {
  return intelligenceProcurementRequest('/api/ai/explain', token, { method: 'POST' });
}

export async function askAiAssistant(
  token: string,
  question: string,
): Promise<
  ApiResult<{
    usedGemini: boolean;
    model?: string;
    answer: string;
    fallbackReason?: string;
  }>
> {
  return intelligenceProcurementRequest('/api/ai/ask', token, {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export async function fetchProcurementPlan(
  token: string,
): Promise<
  ApiResult<{
    recommendations: ProcurementRecommendation[];
    purchaseOrders: PurchaseOrderItem[];
    suppliers: SupplierOption[];
  }>
> {
  return intelligenceProcurementRequest('/api/procurement', token, { method: 'GET' });
}

export async function createProcurementProposal(
  token: string,
  payload: {
    medicineId: number;
    quantityOrdered: number;
    supplierId?: number | null;
    expectedDeliveryDate?: string;
    notes?: string;
  },
): Promise<ApiResult<Record<string, unknown>>> {
  return intelligenceProcurementRequest('/api/procurement/proposals', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateProcurementStatus(
  token: string,
  id: number,
  status: 'approved' | 'ordered' | 'cancelled',
): Promise<ApiResult<Record<string, unknown>>> {
  return intelligenceProcurementRequest(`/api/procurement/proposals/${id}/status`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
