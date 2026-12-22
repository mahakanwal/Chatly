import { Platform } from 'react-native';

// Leave Android text unstyled so React Native doesn't request a weighted
// typeface in place of the handset default. iOS weights use the system family.
const emphasis = (fontWeight) => Platform.OS === 'android' ? {} : { fontWeight };

export const systemType = {
  medium: emphasis('500'),
  semibold: emphasis('600'),
  bold: emphasis('700'),
  heavy: emphasis('800'),
};
