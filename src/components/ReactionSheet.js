import { systemType } from '../systemType';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ActionIcon from './ActionIcon';
import { radius } from '../theme';
import { createThemeStyles } from '../context/ThemeContext';

export const REACTIONS = ['❤️', '😂', '😮', '😢', '🙏', '👍', '🔥', '😍'];

/** Groups reactions into [{ emoji, count, mine }] for the pill under a bubble. */
export function groupReactions(reactions = [], myId) {
  const map = {};
  (reactions || []).forEach((r) => {
    if (!map[r.emoji]) map[r.emoji] = { emoji: r.emoji, count: 0, mine: false };
    map[r.emoji].count += 1;
    if (String(r.user) === String(myId)) map[r.emoji].mine = true;
  });
  return Object.values(map);
}

/**
 * Long-press sheet for a message: reaction emojis on top (tap the same emoji
 * again to remove it), then the usual Reply / Copy / Delete options.
 * options: [{ label, icon, onPress, destructive }] — same shape as ActionSheet.
 */
export default function ReactionSheet({ visible, message, myId, onReact, options = [], onClose }) {
  const { colors, styles } = useStyles();
  const insets = useSafeAreaInsets();
  const myReaction = (message?.reactions || []).find((r) => String(r.user) === String(myId))?.emoji || null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu">
        <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]} onPress={() => {}}>
          <View style={styles.handle} />
          <View style={styles.emojiRow}>
            {REACTIONS.map((e) => (
              <Pressable
                key={e}
                onPress={() => {
                  onClose();
                  setTimeout(() => onReact(e), 150);
                }}
                style={[styles.emojiBtn, myReaction === e && styles.emojiBtnMine]}
                accessibilityLabel={`React ${e}`}
              >
                <Text style={styles.emoji}>{e}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.hint}>{myReaction ? 'Tap the same emoji again to remove your reaction' : 'Tap an emoji to react'}</Text>
          <ScrollView style={{ flexGrow: 0 }}>
          {options.map((opt) => (
            <Pressable
              key={opt.label}
              onPress={() => {
                onClose();
                setTimeout(opt.onPress, 250);
              }}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.raisedHigh }]}
              accessibilityRole="button"
            >
              {opt.icon ? (
                <ActionIcon icon={opt.icon} destructive={opt.destructive} colors={colors} />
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
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: 8 },
  emojiRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, paddingVertical: 8 },
  emojiBtn: { flex:1, maxWidth:46, height:44, borderRadius:18, alignItems: 'center', justifyContent: 'center' },
  emojiBtnMine: { backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accent },
  emoji: { fontSize: 22 },
  hint: { color: colors.textMuted, fontSize: 12, textAlign: 'center', marginBottom: 8 },
  row: { minHeight:52, flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 12, borderRadius: radius.md },
  label: { flexShrink:1, color: colors.text, fontSize: 16, ...systemType.medium },
}));
