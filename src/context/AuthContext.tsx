import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Feature, PublicUser, Role } from '../types';
import * as api from '../mock/api';

const SESSION_KEY = 'qrsys.session';

interface AuthState {
  user: PublicUser | null;
  role: Role | null;
  ready: boolean;
  isAdmin: boolean;
  can: (feature: Feature) => boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

function readSession(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}
function writeSession(id: string | null) {
  try {
    if (id) localStorage.setItem(SESSION_KEY, id);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [ready, setReady] = useState(false);

  const apply = (s: { user: PublicUser; role: Role } | null) => {
    setUser(s?.user ?? null);
    setRole(s?.role ?? null);
    api.setActor(s?.user ?? null);
    writeSession(s?.user.id ?? null);
  };

  const refresh = useCallback(async () => {
    const id = readSession();
    apply(id ? await api.getSession(id) : null);
  }, []);

  useEffect(() => {
    refresh().finally(() => setReady(true));
  }, [refresh]);

  const value = useMemo<AuthState>(() => {
    const isAdmin = !!role?.isAdmin;
    return {
      user,
      role,
      ready,
      isAdmin,
      can: (f) => isAdmin || !!role?.features.includes(f),
      login: async (email, password) => apply(await api.login(email, password)),
      logout: () => apply(null),
      refresh,
    };
  }, [user, role, ready, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
