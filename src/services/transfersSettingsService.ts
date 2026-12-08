import { getApiBaseUrl, isBackendConfigured } from './authService';
import type {
  NotificationItem,
  NotificationPreferences,
  SettingsPayload,
  TransferRequestItem,
} from '../types/transfersSettings';

interface ApiResult<T> {
  ok: boolean;
  message: string;
  data?: T;
}

async function transfersSettingsRequest<T>(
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
        message: json.message || `Request failed (${response.status})`,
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

export function fetchTransfers(
  token: string,
  params?: { direction?: 'all' | 'incoming' | 'outgoing'; status?: string },
) {
  const qs = new URLSearchParams();
  if (params?.direction && params.direction !== 'all') qs.set('direction', params.direction);
  if (params?.status && params.status !== 'all') qs.set('status', params.status);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return transfersSettingsRequest<{ items: TransferRequestItem[] }>(`/api/transfers${query}`, token);
}

export function sourceApproveTransfer(
  token: string,
  id: number,
  payload?: { quantityApproved?: number; remarks?: string },
) {
  return transfersSettingsRequest<{ status: string; message: string }>(
    `/api/transfers/${id}/source-approve`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    },
  );
}

export function destinationApproveTransfer(
  token: string,
  id: number,
  payload?: { remarks?: string },
) {
  return transfersSettingsRequest<{ status: string; stockReserved: boolean; message: string }>(
    `/api/transfers/${id}/destination-approve`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    },
  );
}

export function dispatchTransfer(token: string, id: number, payload?: { remarks?: string }) {
  return transfersSettingsRequest<{ status: string; message: string }>(
    `/api/transfers/${id}/dispatch`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    },
  );
}

export function receiveTransfer(
  token: string,
  id: number,
  payload: { actualReceivedQuantity: number; discrepancyNotes?: string },
) {
  return transfersSettingsRequest<{ status: string; message: string }>(
    `/api/transfers/${id}/receive`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function rejectTransfer(token: string, id: number, payload?: { remarks?: string }) {
  return transfersSettingsRequest<{ status: string; message: string }>(
    `/api/transfers/${id}/reject`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    },
  );
}

export function cancelTransfer(token: string, id: number, payload?: { remarks?: string }) {
  return transfersSettingsRequest<{ status: string; message: string }>(
    `/api/transfers/${id}/cancel`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    },
  );
}

export function fetchNotifications(token: string, filter: 'all' | 'unread' = 'all') {
  const query = filter === 'unread' ? '?filter=unread' : '';
  return transfersSettingsRequest<{ unreadCount: number; items: NotificationItem[] }>(
    `/api/notifications${query}`,
    token,
  );
}

export function markNotificationRead(token: string, id: string) {
  return transfersSettingsRequest<{ unreadCount: number; message: string }>(
    `/api/notifications/${encodeURIComponent(id)}/read`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify({}),
    },
  );
}

export function markAllNotificationsRead(token: string) {
  return transfersSettingsRequest<{ unreadCount: number; message: string }>(
    '/api/notifications/mark-all-read',
    token,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
}

export function fetchSettings(token: string) {
  return transfersSettingsRequest<SettingsPayload>('/api/settings', token);
}

export function updateFacilitySettings(
  token: string,
  payload: {
    contactPhone?: string;
    contactEmail?: string;
  },
) {
  return transfersSettingsRequest<{ message: string }>('/api/settings/facility', token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function updateAccountSettings(
  token: string,
  payload: {
    fullName: string;
    phoneNumber: string;
    notificationPreferences: NotificationPreferences;
  },
) {
  return transfersSettingsRequest<{ message: string }>('/api/settings/account', token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function updateAccountPassword(
  token: string,
  payload: { currentPassword: string; newPassword: string },
) {
  return transfersSettingsRequest<{ message: string }>('/api/settings/password', token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
