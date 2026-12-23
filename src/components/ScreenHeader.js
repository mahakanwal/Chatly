import { systemType } from '../systemType';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { createThemeStyles } from '../context/ThemeContext';
import RoundButton from './RoundButton';

export default function ScreenHeader({ title, onBack, right }) {
  const { styles } = useStyles();
  return (
    <View style={styles.header}>
      {onBack ? <RoundButton icon="arrow-back" onPress={onBack} size={40} iconSize={22} accessibilityLabel="Back" /> : null}
      <Text style={[styles.title, !onBack && styles.rootTitle]} accessibilityRole="header" numberOfLines={2}>
        {title}
      </Text>
      {right || null}
    </View>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 62,
    gap: 12,
    paddingTop: 8,
    paddingBottom: 10,
  },
  rootTitle: { fontSize: 28, letterSpacing: -0.65 },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: 20,
    ...systemType.bold,
    letterSpacing: -0.35,
  },
}));
