import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';

export default function RoundButton({
  icon,
  onPress,
  onLongPress,
  size = 44,
  iconSize,
  filled = false,
  iconColor,
  disabled = false,
  accessibilityLabel,
  style,
}) {
  const { colors, styles } = useStyles();
  const color = iconColor || (filled ? colors.onAccent : colors.text);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={({ pressed }) => [
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: filled ? (pressed ? colors.accentPressed : colors.accentFill) : pressed ? colors.raisedHigh : colors.input,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      <View pointerEvents="none">
        <Ionicons name={icon} size={iconSize || Math.round(size * 0.5)} color={color} />
      </View>
    </Pressable>
  );
}

const useStyles = createThemeStyles(() => StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',

  },
}));
