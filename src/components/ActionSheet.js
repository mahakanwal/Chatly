import { systemType } from '../systemType';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { radius } from '../theme';
import { createThemeStyles } from '../context/ThemeContext';

/**
 * Bottom sheet with a list of actions.
 * options: [{ label, icon, onPress, destructive }]
 */
export default function ActionSheet({ visible, title, options = [], onClose }) {
  const { colors, styles } = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu">
        <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]} onPress={() => {}}>
          <View style={styles.handle} />
          {title ? <Text style={styles.title}>{title}</Text> : null}
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            {options.map((opt) => (
              <Pressable
                key={opt.label}
                onPress={() => {
                  onClose();
                  // Let the modal close before opening pickers / alerts
                  setTimeout(opt.onPress, 250);
                }}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.raisedHigh }]}
                accessibilityRole="button"
              >
                {opt.icon ? (
                  <View style={[styles.iconWrap, opt.destructive && { backgroundColor: 'rgba(255,90,82,0.12)' }]}>
                    <Ionicons name={opt.icon} size={20} color={opt.destructive ? colors.danger : colors.accent} />
                  </View>
                ) : null}
                <Text style={[styles.label, opt.destructive && { color: colors.danger }]}>{opt.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: 8,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    marginBottom: 8,
  },
  title: {
    color: colors.textMuted,
    fontSize: 13,
    ...systemType.semibold,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  label: {
    flexShrink: 1,
    color: colors.text,
    fontSize: 16,
    ...systemType.medium,
  },
}));
