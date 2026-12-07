'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RoleName } from '@edusphere/shared';
import { apiFetch } from './api';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isEmailVerified: boolean;
  roles: RoleName[];
  profile?: {
    headline?: string | null;
    bio?: string | null;
    phone?: string | null;
    timezone?: string;
  } | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  setUser: (u: AuthUser | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshUser: async () => {},
  setUser: () => {},
  logout: async () => {},
});

export function getRoleHomePath(roles: RoleName[]): string {
  if (roles.includes('ADMIN')) return '/admin';
  if (roles.includes('COURSE_AUTHOR')) return '/author';
  if (roles.includes('INSTRUCTOR')) return '/instructor';
  if (roles.includes('ASSESSOR')) return '/assessor';
  return '/learner';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const prevUserIdRef = useRef<string | null>(null);

  const setUser = useCallback(
    (nextUser: AuthUser | null) => {
      const nextId = nextUser?.id ?? null;
      if (prevUserIdRef.current && prevUserIdRef.current !== nextId) {
        queryClient.clear();
      }
      prevUserIdRef.current = nextId;
      setUserState(nextUser);
    },
    [queryClient]
  );

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<AuthUser>('/auth/me', { skipAuthRefresh: false });
      setUser(data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [setUser]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } finally {
      queryClient.clear();
      setUser(null);
    }
  }, [queryClient, setUser]);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, setUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
