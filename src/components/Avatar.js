import { systemType } from '../systemType';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { initials } from '../utils/format';

// Stable pairs keep contacts recognizable without a profile photo.
const tones = [
  ['#DCEAFE','#2453A5','#193557','#A3CCFF'],
  ['#D2F4EB','#166558','#133E3C','#86E6CA'],
  ['#EEE4FF','#7342AF','#392957','#D6BAFF'],
  ['#FFE4D4','#99431A','#4B2D24','#FFBC92'],
  ['#FCE1EB','#A23260','#4C263C','#FFB4D2'],
];
export default function Avatar({ uri, name, size = 52, isBot = false, isGroup = false, ring = true, style }) {
  const { colors, isDark, styles } = useStyles();
  const inner = ring ? size - 4 : size;
  let content;
  if (isBot) {
    content = (
      <View style={[styles.fallback, { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: colors.accentSoft }]}>
        <Ionicons name="sparkles" size={inner * 0.46} color={colors.accent} />
      </View>
    );
  } else if (uri) {
    content = (
      <Image
        source={{ uri }}
        style={{ width: inner, height: inner, borderRadius: inner / 2 }}
        contentFit="cover"
        transition={150}
        cachePolicy="memory-disk"
      />
    );
  } else if (isGroup) {
    content = (
      <View style={[styles.fallback, { width: inner, height: inner, borderRadius: inner / 2 }]}>
        <Ionicons name="people-outline" size={inner * 0.46} color={colors.textSecondary} />
      </View>
    );
  } else {
    const index = Array.from(name || '').reduce((hash,c)=>(hash*31+c.codePointAt(0))>>>0,0) % tones.length;
    const pair = tones[index];
    const offset = isDark ? 2 : 0;
    content = (
      <View style={[styles.fallback, { width: inner, height: inner, borderRadius: inner / 2, backgroundColor:pair[offset] }]}>
        <Text style={[styles.initials, { fontSize: inner * 0.36, color:pair[offset+1] }]}>{initials(name)}</Text>
      </View>
    );
  }

  if (!ring) return <View style={style}>{content}</View>;

  return (
    <View style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }, style]}>{content}</View>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  ring: {
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallback: {
    backgroundColor: colors.raisedHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: colors.text,
    ...systemType.bold,
  },
}));
