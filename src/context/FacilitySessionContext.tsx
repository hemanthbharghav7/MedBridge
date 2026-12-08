import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchCurrentSession, SESSION_STORAGE_KEY } from '../services/authService';
import type { FacilitySession, SessionFacility, SessionUser } from '../types/dashboard';

interface FacilitySessionContextValue {
  session: FacilitySession | null;
  token: string | null;
  user: SessionUser | null;
  facility: SessionFacility | null;
  isAuthenticated: boolean;
  isHydrating: boolean;
  unreadAlertsCount: number;
  setSession: (nextSession: FacilitySession) => void;
  clearSession: () => void;
  refreshSession: () => Promise<boolean>;
  setUnreadAlertsCount: (count: number) => void;
}

const FacilitySessionContext = createContext<FacilitySessionContextValue | undefined>(undefined);

function readStoredSession(): FacilitySession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FacilitySession>;
    if (
      typeof parsed.token !== 'string' ||
      !parsed.token.trim() ||
      !parsed.user ||
      typeof parsed.user !== 'object'
    ) {
      return null;
    }

    return {
      token: parsed.token,
      user: {
        id: parsed.user.id,
        fullName: parsed.user.fullName || 'Facility Manager',
        email: parsed.user.email || '',
        phoneNumber: parsed.user.phoneNumber,
        role: parsed.user.role === 'admin' ? 'admin' : 'facility_manager',
      },
      facility: parsed.facility ?? null,
    };
  } catch {
    return null;
  }
}

function writeStoredSession(session: FacilitySession | null): void {
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    const sanitized: FacilitySession = {
      token: session.token,
      user: {
        id: session.user.id,
        fullName: session.user.fullName,
        email: session.user.email,
        phoneNumber: session.user.phoneNumber,
        role: session.user.role,
      },
      facility: session.facility
        ? {
            id: session.facility.id,
            name: session.facility.name,
            type: session.facility.type,
            city: session.facility.city,
            state: session.facility.state,
            pinCode: session.facility.pinCode,
            latitude: session.facility.latitude ?? null,
            longitude: session.facility.longitude ?? null,
          }
        : null,
    };
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota / privacy mode errors cleanly; memory state still works.
  }
}

export const FacilitySessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSessionState] = useState<FacilitySession | null>(() => readStoredSession());
  const [isHydrating, setIsHydrating] = useState<boolean>(() => Boolean(readStoredSession()));
  const [unreadAlertsCount, setUnreadAlertsCount] = useState<number>(0);

  const setSession = useCallback((nextSession: FacilitySession) => {
    setSessionState(nextSession);
    writeStoredSession(nextSession);
  }, []);

  const clearSession = useCallback(() => {
    setSessionState(null);
    setUnreadAlertsCount(0);
    writeStoredSession(null);
  }, []);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    const active = session ?? readStoredSession();
    if (!active?.token) {
      setIsHydrating(false);
      return false;
    }

    const result = await fetchCurrentSession(active.token);
    if (result.ok && result.user) {
      const updated: FacilitySession = {
        token: result.token || active.token,
        user: result.user,
        facility: result.facility ?? active.facility ?? null,
      };
      setSession(updated);
      setIsHydrating(false);
      return true;
    }

    if (result.code === 'UNAUTHORIZED') {
      clearSession();
      setIsHydrating(false);
      return false;
    }

    setIsHydrating(false);
    return true;
  }, [session, setSession, clearSession]);

  useEffect(() => {
    let mounted = true;
    const stored = readStoredSession();
    if (!stored) {
      setIsHydrating(false);
      return;
    }

    fetchCurrentSession(stored.token)
      .then((result) => {
        if (!mounted) return;
        if (result.ok && result.user) {
          setSession({
            token: result.token || stored.token,
            user: result.user,
            facility: result.facility ?? stored.facility ?? null,
          });
        } else if (result.code === 'UNAUTHORIZED') {
          clearSession();
        }
      })
      .finally(() => {
        if (mounted) setIsHydrating(false);
      });

    return () => {
      mounted = false;
    };
  }, [setSession, clearSession]);

  const value: FacilitySessionContextValue = {
    session,
    token: session?.token ?? null,
    user: session?.user ?? null,
    facility: session?.facility ?? null,
    isAuthenticated: Boolean(session?.token && session?.user),
    isHydrating,
    unreadAlertsCount,
    setSession,
    clearSession,
    refreshSession,
    setUnreadAlertsCount,
  };

  return (
    <FacilitySessionContext.Provider value={value}>{children}</FacilitySessionContext.Provider>
  );
};

export function useFacilitySession(): FacilitySessionContextValue {
  const ctx = useContext(FacilitySessionContext);
  if (!ctx) {
    throw new Error('useFacilitySession must be used inside FacilitySessionProvider.');
  }
  return ctx;
}

