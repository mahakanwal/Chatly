import { systemType } from './systemType';
import { Platform } from 'react-native';

export const colors = {
  bg: '#0D1118',
  chatBg: '#090D13',
  surface: '#161D27',
  raised: '#1D2633',
  raisedHigh: '#293546',
  input: '#19222E',
  border: 'rgba(255,255,255,0.06)',
  borderStrong: 'rgba(255,255,255,0.10)',
  divider: 'rgba(255,255,255,0.07)',
  text: '#F4F6F8',
  textSecondary: '#C0CAD8',
  textMuted: '#96A5BA',
  accent: '#FF7973',
  accentPressed: '#B02D35',
  accentSoft: 'rgba(255,114,110,0.13)',
  accentFill: '#CD3841',
  onAccent: '#FFFFFF',
  onAccentMuted: 'rgba(255,255,255,0.80)',
  seen: '#53C7F0',
  seenOnAccent: '#A5E3FF',
  danger: '#FF5A52',
  success: '#3DD68C',
  overlay: 'rgba(0,0,0,0.6)',
};

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 };

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const font = {
  title: { fontSize: 28, ...systemType.bold, color: colors.text, letterSpacing: 0.2 },
  heading: { fontSize: 17, ...systemType.bold, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  small: { fontSize: 13, color: colors.textMuted },
  tiny: { fontSize: 11, color: colors.textMuted },
};

/** Soft raised shadow used for the dark look. */
export const raised = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  android: { elevation: 3, shadowColor: '#000' },
  default: {},
});

export const raisedSoft = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.10,
    shadowRadius: 6,
  },
  android: { elevation: 1, shadowColor: '#000' },
  default: {},
});
