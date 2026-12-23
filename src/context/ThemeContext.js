import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { colors, raised, raisedSoft } from '../theme';

const storageKey = 'chatly.appearance';
const web = Platform.OS === 'web';
const dark = { colors, raised, raisedSoft, isDark: true };
const light = {
  isDark: false,
  colors: {
    ...colors,
    bg: '#F6F8FC', chatBg: '#E9EEF6', surface: '#FFFFFF',
    raised: '#FFFFFF', raisedHigh: '#DFE6F1', input: '#EAF0F7',
    border: '#DFE4EA', borderStrong: '#C4CCD5', divider: '#E0E5EA',
    text: '#152036', textSecondary: '#44536B', textMuted: '#596981',
    accent: '#BD2E3B', accentPressed: '#AD2420', accentSoft: '#FFE8EA',
    seen: '#007BA5', success: '#137548', danger: '#BB2320',
    overlay: 'rgba(15,22,30,0.42)',
  },
  raised: web ? {} : { ...raised, shadowOpacity: 0.08, elevation: 2 },
  raisedSoft: web ? {} : { ...raisedSoft, shadowOpacity: 0.06, elevation: 1 },
};

const Theme = createContext(dark);
const Preference = createContext(null);
export const useAppTheme = () => useContext(Theme);
export const useAppearance = () => useContext(Preference);

// Each sheet is shared by all instances, including recycled chat rows.
export function createThemeStyles(factory) {
  const sheets = new Map();
  return function useStyles() {
    const theme = useAppTheme();
    if (!sheets.has(theme)) sheets.set(theme, { ...theme, styles: factory(theme) });
    return sheets.get(theme);
  };
}

export function ThemeProvider({ children }) {
  const system = useColorScheme();
  const [mode, setMode] = useState(null);
  useEffect(() => {
    let live = true;
    async function load() {
      let saved;
      try {
        saved = web ? window.localStorage.getItem(storageKey) : await SecureStore.getItemAsync(storageKey);
      } catch { /* Keep the default when device storage is unavailable. */ }
      if (live) setMode(['light', 'dark', 'system'].includes(saved) ? saved : 'dark');
    }
    load();
    return () => { live = false; };
  }, []);
  const select = (choice) => {
    setMode(choice);
    try {
      if (web) window.localStorage.setItem(storageKey, choice);
      else SecureStore.setItemAsync(storageKey, choice).catch(() => {});
    } catch { /* Private browsing can limit persistence. */ }
  };
  if (!mode) return null;
  const palette = (mode === 'system' ? system : mode) === 'light' ? light : dark;
  return (
    <Preference.Provider value={{ mode, select }}>
      <Theme.Provider value={palette}>{children}</Theme.Provider>
    </Preference.Provider>
  );
}
