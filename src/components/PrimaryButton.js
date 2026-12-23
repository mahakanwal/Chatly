import { systemType } from '../systemType';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { radius } from '../theme';
import { createThemeStyles } from '../context/ThemeContext';

export default function PrimaryButton({ title, onPress, loading = false, disabled = false, variant = 'primary', style }) {
  const { colors, styles } = useStyles();
  const isPrimary = variant === 'primary';
  const isDanger = variant === 'danger';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled:disabled || loading, busy:loading }}
      style={({ pressed }) => [
        styles.base,
        isPrimary && { backgroundColor: pressed ? colors.accentPressed : colors.accentFill },
        !isPrimary && { backgroundColor: pressed ? colors.raisedHigh : colors.raised, borderWidth: 1, borderColor: colors.border },
        (disabled || loading) && { opacity: 0.55 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? colors.onAccent : colors.accent} />
      ) : (
        <Text style={[styles.text, { color: isPrimary ? colors.onAccent : isDanger ? colors.danger : colors.text }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const useStyles = createThemeStyles(() => StyleSheet.create({
  base: {
    minHeight: 50,
    paddingVertical: 12,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  text: {
    fontSize: 16,
    ...systemType.bold,
    textAlign: 'center',
  },
}));
