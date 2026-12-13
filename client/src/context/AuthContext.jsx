import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, isMockMode, setUnauthorizedHandler, tokenStore } from '../services/api.js';

const USER_KEY = 'etb_user';
const AuthContext = createContext(null);

const readStoredUser = () => {
  try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
};

const decodeTokenPayload = (token) => {
  const encoded = token.split('.')[1];
  if (!encoded) throw new Error('Invalid token');
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const payload = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  return JSON.parse(payload);
};

const userFromToken = (token) => {
  try {
    const payload = decodeTokenPayload(token);
    return { id: payload.id ?? payload.sub, name: payload.name, email: payload.email, role: payload.role ?? 'customer' };
  } catch { return { role: 'customer' }; }
};

const restoreUser = () => {
  const token = tokenStore.get();
  if (!token) return null;
  if (isMockMode) return readStoredUser();

  try {
    const payload = decodeTokenPayload(token);
    if (payload.exp && payload.exp * 1000 <= Date.now()) {
      tokenStore.clear();
      localStorage.removeItem(USER_KEY);
      return null;
    }
    return readStoredUser() ?? userFromToken(token);
  } catch {
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);
    return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(restoreUser);

  const logout = useCallback(() => {
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  useEffect(() => { setUnauthorizedHandler(logout); }, [logout]);

  const login = useCallback(async (email, password) => {
    const data = await api.login(email, password);
    const token = data.token ?? data.accessToken;
    if (typeof token !== 'string' || !token) throw new Error('The server did not return an authentication token.');
    const nextUser = data.user ?? userFromToken(token);
    tokenStore.set(token);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const value = useMemo(() => ({ user, isAdmin: user?.role === 'admin', login, logout }), [user, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
