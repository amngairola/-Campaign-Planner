import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../../features/auth/services/authApi';
import { setUnauthorizedHandler } from '../../lib/apiClient';
import { useToast } from './ToastProvider';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  const userRef = useRef(user);
  userRef.current = user;

  // Monotonic version prevents stale /auth/me probes from overwriting newer login/logout state.
  const authVersionRef = useRef(0);
  const activeRefreshRef = useRef(null);

  const refreshUser = useCallback(async () => {
    if (activeRefreshRef.current) {
      return activeRefreshRef.current;
    }

    const requestVersion = ++authVersionRef.current;

    const promise = (async () => {
      try {
        const response = await fetchCurrentUser();
        if (authVersionRef.current === requestVersion) {
          setUser(response.user);
        }
        return response.user;
      } catch {
        if (authVersionRef.current === requestVersion) {
          setUser(null);
        }
        return null;
      } finally {
        if (authVersionRef.current === requestVersion) {
          setLoading(false);
        }
        if (activeRefreshRef.current === promise) {
          activeRefreshRef.current = null;
        }
      }
    })();

    activeRefreshRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (userRef.current) {
        authVersionRef.current += 1;
        activeRefreshRef.current = null;
        setUser(null);
        setLoading(false);
        toast.warning('Your session expired. Please sign in again.');
      }
    });

    return () => setUnauthorizedHandler(null);
  }, [toast]);

  const login = useCallback(async (credentials) => {
    const response = await loginUser(credentials);
    authVersionRef.current += 1;
    activeRefreshRef.current = null;
    setUser(response.user);
    setLoading(false);
    return response.user;
  }, []);

  const register = useCallback(async (formData) => {
    const response = await registerUser(formData);
    authVersionRef.current += 1;
    activeRefreshRef.current = null;
    setUser(response.user);
    setLoading(false);
    return response.user;
  }, []);

  const logout = useCallback(async () => {
    authVersionRef.current += 1;
    activeRefreshRef.current = null;
    try {
      await logoutUser();
    } finally {
      setUser(null);
      setLoading(false);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, loading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
