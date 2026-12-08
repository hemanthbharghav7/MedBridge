import type { SessionFacility, SessionUser } from '../types/dashboard';

export type UserRole = 'facility_manager' | 'admin';

export type FacilityType =
  | 'Hospital'
  | 'Clinic'
  | 'Primary Healthcare Centre'
  | 'Other';

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe: boolean;
  role: UserRole;
}

export interface SignUpPayload {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  facilityName: string;
  facilityType: FacilityType;
  pinCode: string;
  city: string;
  state: string;
  latitude?: number | null;
  longitude?: number | null;
  acceptedTerms: boolean;
}

export interface AuthResponse {
  ok: boolean;
  code:
    | 'SUCCESS'
    | 'BACKEND_NOT_CONFIGURED'
    | 'VALIDATION_ERROR'
    | 'UNAUTHORIZED'
    | 'REQUEST_FAILED';
  message: string;
  role?: UserRole;
  token?: string;
  user?: SessionUser;
  facility?: SessionFacility | null;
}

export const SESSION_STORAGE_KEY = 'medbridge.facility.session';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';

export function isBackendConfigured(): boolean {
  return Boolean(API_BASE_URL);
}

export function getApiBaseUrl(): string {
  return API_BASE_URL.replace(/\/$/, '');
}

function getStoredTokenFallback(): string | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown };
    return typeof parsed.token === 'string' && parsed.token.trim() ? parsed.token : null;
  } catch {
    return null;
  }
}

function sanitizeUser(raw: unknown, fallbackRole?: UserRole): SessionUser | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const record = raw as Record<string, unknown>;
  const email = typeof record.email === 'string' ? record.email : '';
  const fullName =
    typeof record.fullName === 'string'
      ? record.fullName
      : typeof record.full_name === 'string'
        ? record.full_name
        : typeof record.name === 'string'
          ? record.name
          : email.split('@')[0] || 'Facility Manager';
  const role: UserRole =
    record.role === 'admin' || record.role === 'facility_manager'
      ? record.role
      : fallbackRole ?? 'facility_manager';

  return {
    id:
      typeof record.id === 'string' || typeof record.id === 'number'
        ? record.id
        : undefined,
    fullName,
    email,
    phoneNumber:
      typeof record.phoneNumber === 'string'
        ? record.phoneNumber
        : typeof record.phone_number === 'string'
          ? record.phone_number
          : undefined,
    role,
  };
}

function sanitizeFacility(raw: unknown): SessionFacility | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const name = typeof record.name === 'string' ? record.name : '';
  if (!name) return null;

  return {
    id:
      typeof record.id === 'string' || typeof record.id === 'number'
        ? record.id
        : undefined,
    name,
    type: typeof record.type === 'string' ? record.type : undefined,
    city: typeof record.city === 'string' ? record.city : '',
    state: typeof record.state === 'string' ? record.state : '',
    pinCode:
      typeof record.pinCode === 'string'
        ? record.pinCode
        : typeof record.pin_code === 'string'
          ? record.pin_code
          : '',
    latitude: typeof record.latitude === 'number' ? record.latitude : null,
    longitude: typeof record.longitude === 'number' ? record.longitude : null,
  };
}

function extractAuthPayload(
  data: Record<string, unknown>,
  fallbackRole?: UserRole,
): Pick<AuthResponse, 'token' | 'user' | 'facility' | 'role'> {
  const token =
    typeof data.token === 'string'
      ? data.token
      : typeof data.accessToken === 'string'
        ? data.accessToken
        : undefined;
  const user = sanitizeUser(data.user, fallbackRole);
  const facility = sanitizeFacility(data.facility);
  const role = user?.role ?? fallbackRole;

  return { token, user, facility, role };
}

async function postAuthJson(
  endpoint: string,
  body: unknown,
  options?: { token?: string | null; fallbackRole?: UserRole },
): Promise<AuthResponse> {
  if (!API_BASE_URL) {
    return {
      ok: false,
      code: 'BACKEND_NOT_CONFIGURED',
      message:
        'Authentication service endpoint is not connected in Phase 1. Your form inputs were validated cleanly and are ready for backend API integration (VITE_API_BASE_URL).',
    };
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const bearer = options?.token || getStoredTokenFallback();
    if (bearer) {
      headers.Authorization = `Bearer ${bearer}`;
    }

    const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(body),
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const message = typeof data.message === 'string' ? data.message : undefined;

    if (!response.ok) {
      return {
        ok: false,
        code: response.status === 401 || response.status === 403 ? 'UNAUTHORIZED' : 'REQUEST_FAILED',
        message: message || `Authentication request failed (${response.status}).`,
      };
    }

    const extracted = extractAuthPayload(data, options?.fallbackRole);

    return {
      ok: true,
      code: 'SUCCESS',
      message: message || 'Authentication verified.',
      ...extracted,
    };
  } catch {
    return {
      ok: false,
      code: 'REQUEST_FAILED',
      message: 'Unable to reach the authentication server. Please try again later.',
    };
  }
}

/**
 * Authenticates a Facility Manager or Administrator via the configured auth API.
 * Never fakes authentication success or persists passwords locally.
 */
export async function loginAccount(payload: LoginPayload): Promise<AuthResponse> {
  const endpoint =
    payload.role === 'admin' ? '/api/auth/admin/login' : '/api/auth/facility/login';

  const result = await postAuthJson(
    endpoint,
    {
      email: payload.email.trim(),
      password: payload.password,
      rememberMe: payload.rememberMe,
      role: payload.role,
    },
    { fallbackRole: payload.role },
  );

  if (result.ok) {
    return { ...result, role: result.user?.role ?? payload.role };
  }
  return result;
}

/**
 * Registers a Facility Manager account via the configured auth API.
 * Administrator registration is intentionally excluded from public sign-up.
 */
export async function registerFacilityManager(payload: SignUpPayload): Promise<AuthResponse> {
  const result = await postAuthJson(
    '/api/auth/facility/signup',
    {
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      phoneNumber: payload.phoneNumber.trim(),
      password: payload.password,
      facility: {
        name: payload.facilityName.trim(),
        type: payload.facilityType,
        pinCode: payload.pinCode.trim(),
        city: payload.city.trim(),
        state: payload.state.trim(),
        latitude: payload.latitude ?? null,
        longitude: payload.longitude ?? null,
      },
      acceptedTerms: payload.acceptedTerms,
    },
    { fallbackRole: 'facility_manager' },
  );

  if (result.ok) {
    return { ...result, role: result.user?.role ?? 'facility_manager' };
  }
  return result;
}

/**
 * Verifies the active JWT session via GET /api/auth/me.
 */
export async function fetchCurrentSession(token: string): Promise<AuthResponse> {
  if (!API_BASE_URL) {
    return {
      ok: false,
      code: 'BACKEND_NOT_CONFIGURED',
      message: 'Backend API endpoint (VITE_API_BASE_URL) is not configured.',
    };
  }

  if (!token.trim()) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Session token is required.',
    };
  }

  try {
    const response = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      credentials: 'include',
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const message = typeof data.message === 'string' ? data.message : undefined;

    if (!response.ok) {
      return {
        ok: false,
        code: response.status === 401 || response.status === 403 ? 'UNAUTHORIZED' : 'REQUEST_FAILED',
        message: message || `Session check failed (${response.status}).`,
      };
    }

    const extracted = extractAuthPayload(data, 'facility_manager');
    return {
      ok: true,
      code: 'SUCCESS',
      message: message || 'Session verified.',
      token: extracted.token || token,
      user: extracted.user,
      facility: extracted.facility,
      role: extracted.role,
    };
  } catch {
    return {
      ok: false,
      code: 'REQUEST_FAILED',
      message: 'Unable to reach the authentication server.',
    };
  }
}

/**
 * Requests a password reset email via the configured auth API.
 */
export async function requestPasswordReset(
  email: string,
  role: UserRole,
): Promise<AuthResponse> {
  return postAuthJson('/api/auth/forgot-password', {
    email: email.trim(),
    role,
  });
}

/**
 * Clears the backend HttpOnly auth cookie if the backend API is configured.
 */
export async function logoutAccount(): Promise<void> {
  if (!API_BASE_URL) return;
  try {
    await fetch(`${getApiBaseUrl()}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Client session still clears even if server is unreachable.
  }
}

export interface InitialStockItemPayload {
  medicineName: string;
  quantity: number;
  expiryDate: string;
}

/**
 * Submits initial facility medicine stock captured right after Sign Up
 * to the configured backend API with Bearer token authorization.
 */
export async function submitInitialStock(
  facilityName: string,
  items: InitialStockItemPayload[],
  token?: string | null,
): Promise<AuthResponse> {
  return postAuthJson(
    '/api/facility/initial-stock',
    {
      facilityName,
      items,
    },
    { token },
  );
}
