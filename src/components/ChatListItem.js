import { systemType } from '../systemType';
import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import ContactAvatar from './ContactAvatar';
import Ticks from './Ticks';
import { formatListTime, messagePreview } from '../utils/format';

const TYPE_ICONS = { image: 'camera', video: 'videocam', audio: 'mic', document: 'document-text' };

function memberName(conversation, id) {
  const m = (conversation.members || []).find((x) => String(x._id) === String(id));
  return m ? (m.name || m.phone || '').split(' ')[0] : '';
}

function ChatListItem({ conversation, myId, isTyping, onPress, onLongPress }) {
  const { colors, styles } = useStyles();
  const { peer, lastMessage, unread, isAI, isGroup } = conversation;
  const mine = lastMessage && String(lastMessage.sender) === String(myId);
  const hasUnread = unread > 0;
  const time = lastMessage ? lastMessage.createdAt : null;

  let preview;
  if (isTyping) {
    const who = isGroup && typeof isTyping === 'string' ? memberName(conversation, isTyping) : '';
    preview = <Text style={[styles.preview, { color: colors.accent }]}>{who ? `${who} is typing...` : 'typing...'}</Text>;
  } else if (lastMessage) {
    const icon = !lastMessage.deleted ? TYPE_ICONS[lastMessage.type] : 'ban-outline';
    const isSystem = lastMessage.type === 'system';
    const prefix = isGroup && !mine && !isSystem && !lastMessage.deleted ? memberName(conversation, lastMessage.sender) : '';
    preview = (
      <View style={styles.previewRow}>
        {mine && !lastMessage.deleted && !isSystem ? (
          <View style={{ marginRight: 4 }}>
            <Ticks status={lastMessage.status} size={14} />
          </View>
        ) : null}
        {icon ? <Ionicons name={icon} size={13} color={colors.textMuted} style={{ marginRight: 4 }} /> : null}
        <Text style={[styles.preview, hasUnread && { color: colors.text, fontWeight:'500' }, isSystem && { fontStyle: 'italic' }]} numberOfLines={1}>
          {prefix ? `${prefix}: ` : ''}
          {messagePreview(lastMessage)}
        </Text>
      </View>
    );
  } else {
    preview = (
      <Text style={styles.preview} numberOfLines={1}>
        {isAI ? 'Ask me anything — text, photos or voice' : isGroup ? 'Group created' : 'Start chatting'}
      </Text>
    );
  }

  const hold = onLongPress ? () => onLongPress(conversation) : undefined;
  return (
    <View style={styles.row}>
      <ContactAvatar peer={peer} isGroup={isGroup} blocked={conversation.blockedByMe} size={54}
        onFallback={onPress} onLongPress={hold} />
      <Pressable onPress={onPress} onLongPress={hold}
        style={({ pressed }) => [styles.body, pressed && { backgroundColor: colors.input }]}
        accessibilityRole="button"
        accessibilityLabel={`Chat with ${peer.name}${hasUnread ? `, ${unread} unread` : ''}` }>
        <View style={styles.topLine}>
          <Text style={styles.name} numberOfLines={1}>
            {peer.name || peer.phone}
          </Text>
          {conversation.pinned && <Ionicons accessibilityLabel="Pinned" name="pin" color={colors.textSecondary} size={15} style={{ marginRight: 5 }} />}
          {conversation.muted && <Ionicons accessibilityLabel="Muted" name="notifications-off-outline" color={colors.textMuted} size={15} style={{ marginRight: 5 }} />}
          {conversation.isFavourite ? <Ionicons name="star" size={13} color={colors.accent} style={{ marginLeft: 4 }} /> : null}
          <Text style={[styles.time, hasUnread && { color: colors.accent }]}>{formatListTime(time)}</Text>
        </View>
        <View style={styles.bottomLine}>
          <View style={{ flex: 1 }}>{preview}</View>
          {hasUnread ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          ) : isAI ? (
            <View style={styles.aiBadge}>
              <Text style={styles.aiBadgeText}>AI</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

export default memo(ChatListItem);

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingVertical: 2,
  },
  body: {
    flex: 1,
    marginLeft: 12,
    paddingRight: 16,
    paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  name: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    ...systemType.bold,
    marginRight: 8,
    letterSpacing: -0.15,
  },
  time: {
    color: colors.textMuted,
    fontSize: 12,
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  preview: {
    flexShrink: 1,
    color: colors.textMuted,
    fontSize: 14,
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: colors.accentFill,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  badgeText: {
    color: colors.onAccent,
    fontSize: 12,
    ...systemType.bold,
  },
  aiBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: colors.accentSoft,
    marginLeft: 8,
    borderWidth: 1,
    borderColor: colors.accentSoft,
  },
  aiBadgeText: {
    color: colors.accent,
    fontSize: 11,
    ...systemType.heavy,
    letterSpacing: 0.6,
  },
}));
