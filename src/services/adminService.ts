import { getApiBaseUrl, isBackendConfigured } from './authService';
import type {
  AdminAuditItem,
  AdminCentreDetailResponse,
  AdminCentreSummary,
  AdminMedicinesResponse,
  AdminOverviewResponse,
  AdminTransfersResponse,
  AdminUserItem,
} from '../types/admin';

interface ApiResult<T> {
  ok: boolean;
  message: string;
  data?: T;
}

async function adminRequest<T>(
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

    if (!response.ok || json.ok === false) {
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
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Unable to reach MEDBRIDGE API.',
    };
  }
}

export function fetchAdminOverview(token: string) {
  return adminRequest<AdminOverviewResponse>('/api/admin/overview', token);
}

export function fetchAdminCentres(token: string) {
  return adminRequest<{ items: AdminCentreSummary[] }>('/api/admin/centres', token);
}

export function fetchAdminCentreDetail(token: string, id: number) {
  return adminRequest<AdminCentreDetailResponse>(`/api/admin/centres/${id}`, token);
}

export function toggleAdminCentreStatus(token: string, id: number, isActive: boolean) {
  return adminRequest<{ message: string }>(`/api/admin/centres/${id}/status`, token, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}

export function fetchAdminTransfers(token: string) {
  return adminRequest<AdminTransfersResponse>('/api/admin/transfers', token);
}

export function fetchAdminMedicines(token: string) {
  return adminRequest<AdminMedicinesResponse>('/api/admin/medicines', token);
}

export function decideAdminMedicineRequest(
  token: string,
  id: number,
  decision: 'approved' | 'rejected',
) {
  return adminRequest<{ message: string }>(`/api/admin/medicine-requests/${id}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ decision }),
  });
}

export function fetchAdminUsers(token: string) {
  return adminRequest<{ items: AdminUserItem[] }>('/api/admin/users', token);
}

export function toggleAdminUserStatus(token: string, id: number, isActive: boolean) {
  return adminRequest<{ message: string }>(`/api/admin/users/${id}/status`, token, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}

export function fetchAdminAuditLogs(token: string, search?: string) {
  const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return adminRequest<{ items: AdminAuditItem[] }>(`/api/admin/audit${qs}`, token);
}
