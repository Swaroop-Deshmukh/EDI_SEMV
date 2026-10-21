'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole, SYSTEM_USERS, DEFAULT_USER } from '@/types';
import { apiClient } from '@/api/client';

interface AuthContextType {
  currentUser: User;
  isAuthenticated: boolean;
  activeRole: UserRole;
  switchRole: (role: UserRole) => void;
  login: (idOrEmail: string, role?: UserRole) => boolean;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User>(DEFAULT_USER);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(true);

  useEffect(() => {
    // Check saved session in localStorage
    const savedRole = localStorage.getItem('gov_auditor_role') as UserRole | null;
    const savedUserId = localStorage.getItem('gov_auditor_user_id');

    let match: User | undefined;
    if (savedUserId) {
      match = SYSTEM_USERS.find(u => u.id === savedUserId || u.employeeId === savedUserId);
    }
    if (!match && savedRole) {
      match = SYSTEM_USERS.find(u => u.role === savedRole);
    }
    if (match) {
      setCurrentUser(match);
    }
  }, []);

  const syncBackendToken = async (email: string, role?: string) => {
    try {
      const res = await apiClient.login(email, 'Auditor@2026', role);
      if (res?.access_token) {
        localStorage.setItem('gov_auditor_token', res.access_token);
      }
    } catch {
      // Backend may be offline in dev/test; fallback to client state
    }
  };

  const switchRole = (role: UserRole) => {
    const match = SYSTEM_USERS.find(u => u.role === role);
    if (match) {
      setCurrentUser(match);
      localStorage.setItem('gov_auditor_role', role);
      localStorage.setItem('gov_auditor_user_id', match.id);
      syncBackendToken(match.email, match.role);
    }
  };

  const login = (idOrEmail: string, role?: UserRole) => {
    const query = idOrEmail.trim().toLowerCase();
    let match = SYSTEM_USERS.find(u =>
      u.employeeId.toLowerCase() === query ||
      u.email.toLowerCase() === query ||
      u.name.toLowerCase().includes(query)
    );

    if (!match && role) {
      match = SYSTEM_USERS.find(u => u.role === role);
    }

    if (!match) {
      match = role ? SYSTEM_USERS.find(u => u.role === role) || DEFAULT_USER : DEFAULT_USER;
    }

    setCurrentUser(match);
    setIsAuthenticated(true);
    localStorage.setItem('gov_auditor_auth', 'true');
    localStorage.setItem('gov_auditor_role', match.role);
    localStorage.setItem('gov_auditor_user_id', match.id);
    syncBackendToken(match.email, match.role);
    return true;
  };

  const logout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem('gov_auditor_auth');
    localStorage.removeItem('gov_auditor_role');
    localStorage.removeItem('gov_auditor_user_id');
    localStorage.removeItem('gov_auditor_token');
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        activeRole: currentUser.role,
        switchRole,
        login,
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
