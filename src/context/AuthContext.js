import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { api, uploadFile, setAuthToken, setUnauthorizedHandler } from '../api/client';
import { restoreTheme, saveTheme, themeOf } from '../utils/themePersistence';
import { registerForPush, unregisterPush } from '../utils/notifications';

const TOKEN_KEY = 'auth_token';
const isWeb = Platform.OS === 'web';

/** Phone: encrypted SecureStore. Browser: localStorage (SecureStore does not work on web). */
const tokenStore = {
  async get() {
    if (!isWeb) return SecureStore.getItemAsync(TOKEN_KEY);
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  async set(value) {
    if (!isWeb) return SecureStore.setItemAsync(TOKEN_KEY, value);
    try {
      window.localStorage.setItem(TOKEN_KEY, value);
    } catch {
      // storage blocked (private mode) - session lasts until the tab closes
    }
    return undefined;
  },
  async remove() {
    if (!isWeb) return SecureStore.deleteItemAsync(TOKEN_KEY);
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
    return undefined;
  },
};
const themeStorage = {
  async get(key) { return isWeb ? window.localStorage.getItem(key) : SecureStore.getItemAsync(key); },
  async set(key, value) {
    if (isWeb) window.localStorage.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  },
  async remove(key) {
    if (isWeb) window.localStorage.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
  },
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // loading | signedOut | needsProfile | signedIn
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);

  const clearSession = useCallback(async () => {
    await tokenStore.remove();
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setStatus('signedOut');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
  }, [clearSession]);

  // Restore session on launch (status "offline" shows a retry screen)
  const bootstrap = useCallback(async () => {
    setStatus('loading');
    const saved = await tokenStore.get();
    if (!saved) return setStatus('signedOut');
    setAuthToken(saved);
    try {
      const { user: me } = await api('/users/me');
      setToken(saved);
      setUser(await restoreTheme(me, themeStorage));
      setStatus(me.name ? 'signedIn' : 'needsProfile');
    } catch (err) {
      if (err.status === 401) await clearSession();
      else setStatus('offline');
    }
  }, [clearSession]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    // Push notifications only on phones
    if (status === 'signedIn' && !isWeb) registerForPush();
  }, [status]);

  const login = useCallback(async (newToken, me) => {
    await tokenStore.set(newToken);
    setAuthToken(newToken);
    setToken(newToken);
    setUser(await restoreTheme(me, themeStorage));
    setStatus(me.name ? 'signedIn' : 'needsProfile');
  }, []);

  const applyChatTheme = useCallback(async (draft, photo) => {
    const { theme, localOnly } = await saveTheme(user, draft, photo, { api, uploadFile, storage: themeStorage });
    setUser(current => current?._id === user._id ? { ...current, ...theme } : current);
    return localOnly;
  }, [user]);

  const updateUser = useCallback((me) => {
    // Delayed profile or notification responses must not undo a theme change.
    setUser(current => current?._id === me._id ? { ...me, ...themeOf(current) } : current);
    if (me.name) setStatus('signedIn');
  }, []);

  const logout = useCallback(async () => {
    if (!isWeb) await unregisterPush().catch(() => {});
    await clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({ status, user, token, login, logout, updateUser, applyChatTheme, retry: bootstrap }),
    [status, user, token, login, logout, updateUser, applyChatTheme, bootstrap]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);