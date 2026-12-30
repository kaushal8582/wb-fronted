import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  authApi,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setTenant(null);
  }, []);

  // Register global 401 redirect handler
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      if (window.location.pathname !== '/login') {
        navigate('/login', { replace: true });
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession, navigate]);

  // Verify existing token on app mount
  useEffect(() => {
    const existing = getStoredToken();
    if (!existing) {
      setLoading(false);
      return;
    }

    let active = true;
    authApi
      .me()
      .then((res) => {
        if (!active) return;
        setUser(res.data?.user || null);
        setTenant(res.data?.tenant || null);
        setToken(existing);
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async (credentials) => {
    const res = await authApi.login(credentials);
    const { token: newToken, user: u, tenant: t } = res.data;
    setStoredToken(newToken);
    setToken(newToken);
    setUser(u);
    setTenant(t);
    return res.data;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await authApi.register(payload);
    const { token: newToken, user: u, tenant: t } = res.data;
    setStoredToken(newToken);
    setToken(newToken);
    setUser(u);
    setTenant(t);
    return res.data;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    if (location.pathname !== '/login') {
      navigate('/login', { replace: true });
    }
  }, [clearSession, location.pathname, navigate]);

  const refreshAuth = useCallback(async () => {
    const res = await authApi.me();
    setUser(res.data?.user || null);
    setTenant(res.data?.tenant || null);
    return res.data;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        tenant,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        logout,
        refreshAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
