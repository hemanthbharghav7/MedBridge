import { getApiBaseUrl, isBackendConfigured } from './authService';
import type {
  CurrentNetworkFacility,
  NetworkFacility,
  RedistributionRecommendation,
  SurplusBoardResponse,
} from '../types/networkRedistribution';

interface ApiResult<T> {
  ok: boolean;
  message: string;
  data?: T;
}

async function networkRedistributionRequest<T>(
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

export async function fetchFacilityNetwork(
  token: string,
  params: {
    search?: string;
    city?: string;
    medicine?: string;
    indicator?: string;
    maxDistanceKm?: string;
  } = {},
): Promise<
  ApiResult<{
    currentFacility: CurrentNetworkFacility;
    facilities: NetworkFacility[];
  }>
> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.city) qs.set('city', params.city);
  if (params.medicine) qs.set('medicine', params.medicine);
  if (params.indicator && params.indicator !== 'all') qs.set('indicator', params.indicator);
  if (params.maxDistanceKm) qs.set('maxDistanceKm', params.maxDistanceKm);

  const query = qs.toString();
  return networkRedistributionRequest(`/api/network${query ? `?${query}` : ''}`, token, {
    method: 'GET',
  });
}

export async function fetchRedistributionRecommendations(
  token: string,
): Promise<ApiResult<{ recommendations: RedistributionRecommendation[] }>> {
  return networkRedistributionRequest('/api/redistribution', token, { method: 'GET' });
}

export async function proposeRedistributionTransfer(
  token: string,
  payload: {
    sourceFacilityId: number;
    destinationFacilityId: number;
    medicineId: number;
    batchId: number;
    quantity: number;
    reason?: string;
  },
): Promise<ApiResult<{ transferId: number }>> {
  return networkRedistributionRequest('/api/redistribution/propose', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchSurplusBoard(
  token: string,
): Promise<ApiResult<SurplusBoardResponse>> {
  return networkRedistributionRequest('/api/redistribution/surplus', token, { method: 'GET' });
}

export async function postSurplusListing(
  token: string,
  payload: { batchId: number; quantityAvailable: number; notes?: string },
): Promise<ApiResult<{ id: number }>> {
  return networkRedistributionRequest('/api/redistribution/surplus', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function cancelSurplusListing(
  token: string,
  id: number,
): Promise<ApiResult<{ message: string }>> {
  return networkRedistributionRequest(`/api/redistribution/surplus/${id}/cancel`, token, {
    method: 'PATCH',
    body: JSON.stringify({}),
  });
}

export async function requestSurplusStock(
  token: string,
  id: number,
  quantity?: number,
): Promise<ApiResult<{ transferId: number }>> {
  return networkRedistributionRequest(`/api/redistribution/surplus/${id}/request`, token, {
    method: 'POST',
    body: JSON.stringify({ quantity }),
  });
}
