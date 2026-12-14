import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from '../services/api.js';

const USER_KEY = 'etb_user';
const LEGACY_TOKEN_KEY = 'etb_token';
const AuthContext = createContext(null);

const readStoredUser = () => {
  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    const user = JSON.parse(localStorage.getItem(USER_KEY));
    return user && typeof user === 'object' && user.id && user.role ? user : null;
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  const clearUser = useCallback(() => {
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  const logout = useCallback(async () => {
    clearUser();
    await api.logout();
  }, [clearUser]);

  useEffect(() => { setUnauthorizedHandler(clearUser); }, [clearUser]);

  const login = useCallback(async (email, password) => {
    const data = await api.login(email, password);
    const nextUser = data.user;
    if (!nextUser || typeof nextUser.id !== 'number' || !nextUser.role) {
      throw new Error('The server did not return valid user details.');
    }
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const value = useMemo(() => ({ user, isAdmin: user?.role === 'admin', login, logout }), [user, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
