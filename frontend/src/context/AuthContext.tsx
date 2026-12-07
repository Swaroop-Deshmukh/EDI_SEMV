'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { useStoredString, writeStorage } from '@/lib/storage';
import { User, UserRole, SYSTEM_USERS, DEFAULT_USER } from '@/types';
import { apiClient, ApiError, AUTH_EXPIRED_EVENT } from '@/api/client';
import { TokenResponse, UserProfileResponse } from '@/api/types';

/**
 * Demo mode enables the persona role switcher and quick sign-in buttons, which log in to the
 * seeded demo accounts with the shared demo password. The backend still verifies every login,
 * and it refuses to seed those accounts in production. Set NEXT_PUBLIC_DEMO_MODE=false to hide them.
 */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE !== 'false';
export const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD || 'Auditor@2026';

const TOKEN_KEY = 'gov_auditor_token';
const USER_KEY = 'gov_auditor_user';

export interface LoginResult {
  ok: boolean;
  error?: string;
}

interface AuthContextType {
  currentUser: User;
  isAuthenticated: boolean;
  /** False until the stored session has been read on the client. */
  isReady: boolean;
  activeRole: UserRole;
  isDemoMode: boolean;
  login: (identifier: string, password: string) => Promise<LoginResult>;
  /** Finish a government SSO sign-in with the code and state from the provider redirect. */
  completeSso: (code: string, state: string) => Promise<LoginResult>;
  switchRole: (role: UserRole) => Promise<LoginResult>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const BACKEND_TO_UI_ROLE: Record<string, UserRole | undefined> = {
  administrator: 'Administrator',
  senior_auditor: 'Senior Auditor',
  auditor: 'Auditor',
};

function tokenIsLive(token: string | null | undefined): boolean {
  if (!token) return false;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp !== 'number' || payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

/** Resolve a typed employee ID or a persona name to the email the backend knows. */
function parseStoredUser(json: string | null | undefined): User | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as User;
  } catch {
    return null;
  }
}

function resolveEmail(identifier: string): string {
  const query = identifier.trim().toLowerCase();
  const persona = SYSTEM_USERS.find(
    (u) => u.employeeId.toLowerCase() === query || u.email.toLowerCase() === query,
  );
  return persona ? persona.email : query;
}

function toUiUser(profile: UserProfileResponse, role: UserRole): User {
  const persona = SYSTEM_USERS.find((u) => u.email.toLowerCase() === profile.email.toLowerCase());
  return {
    id: String(profile.user_id ?? persona?.id ?? profile.email),
    name: persona?.name ?? profile.full_name,
    email: profile.email,
    role,
    employeeId: persona?.employeeId ?? profile.email.split('@')[0].toUpperCase(),
    department: profile.department ?? persona?.department ?? '',
    assignedCasesCount: persona?.assignedCasesCount ?? 0,
  };
}

function establishSession(res: TokenResponse): LoginResult {
  const role = BACKEND_TO_UI_ROLE[res.user.role];
  if (!role) {
    return { ok: false, error: 'This account has public-observer access only and cannot use the auditor workspace.' };
  }
  writeStorage(USER_KEY, JSON.stringify(toUiUser(res.user, role)));
  writeStorage(TOKEN_KEY, res.access_token);
  return { ok: true };
}

function describeError(err: unknown): LoginResult {
  if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
    return { ok: false, error: 'Cannot reach the audit API. Check that the backend is running.' };
  }
  return { ok: false, error: err instanceof Error ? err.message : 'Sign-in failed.' };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Session lives in localStorage; reading it as an external store keeps every tab in sync.
  const token = useStoredString(TOKEN_KEY);
  const userJson = useStoredString(USER_KEY);
  const isReady = token !== undefined;
  const storedUser = useMemo(() => parseStoredUser(userJson), [userJson]);
  const isAuthenticated = isReady && storedUser !== null && tokenIsLive(token);
  const currentUser = storedUser ?? DEFAULT_USER;

  const logout = useCallback(() => {
    // Legacy keys from the pre-authentication client.
    for (const key of ['gov_auditor_auth', 'gov_auditor_role', 'gov_auditor_user_id']) {
      window.localStorage.removeItem(key);
    }
    writeStorage(TOKEN_KEY, null);
    writeStorage(USER_KEY, null);
  }, []);

  // The API client fires this when the backend rejects the token (expired or revoked).
  useEffect(() => {
    const onExpired = () => logout();
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [logout]);

  const login = useCallback(async (identifier: string, password: string): Promise<LoginResult> => {
    try {
      return establishSession(await apiClient.login(resolveEmail(identifier), password));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        return { ok: false, error: 'Invalid user ID/email or password.' };
      }
      return describeError(err);
    }
  }, []);

  const completeSso = useCallback(async (code: string, state: string): Promise<LoginResult> => {
    try {
      return establishSession(await apiClient.ssoCallback(code, state));
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        return { ok: false, error: 'Your identity was verified, but it is not registered for this audit workspace. Ask an administrator to provision your account.' };
      }
      if (err instanceof ApiError && (err.status === 400 || err.status === 401)) {
        return { ok: false, error: 'The sign-in response could not be verified or has expired. Please start again.' };
      }
      return describeError(err);
    }
  }, []);

  const switchRole = useCallback(
    async (role: UserRole): Promise<LoginResult> => {
      if (!DEMO_MODE) return { ok: false, error: 'Role switching is only available in demo mode.' };
      const persona = SYSTEM_USERS.find((u) => u.role === role);
      if (!persona) return { ok: false, error: `No demo persona for role ${role}.` };
      return login(persona.email, DEMO_PASSWORD);
    },
    [login],
  );

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        isReady,
        activeRole: currentUser.role,
        isDemoMode: DEMO_MODE,
        login,
        completeSso,
        switchRole,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
