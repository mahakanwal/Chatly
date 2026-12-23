import { PlayButton } from '../components/Arcade';
import { systemType } from '../systemType';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket, useSocketEvent } from '../context/SocketContext';
import Avatar from '../components/Avatar';
import RoundButton from '../components/RoundButton';
import ChatListItem from '../components/ChatListItem';
import ActionSheet from '../components/ActionSheet';
import { maxStatus } from '../utils/format';

import { sortConversations, filterChats } from '../utils/chatPreferences';
import { configureChatTone, supportsChatTone, messageTray } from '../utils/notifications';

export default function ChatsScreen({ navigation }) {
  const { colors, styles } = useStyles();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { typing, seedPresence, activeConversationId, connected, outbox } = useSocket();
  const queued = React.useSyncExternalStore(outbox.subscribe, outbox.snapshot);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [match, setMatch] = useState(null);
  const email = query.trim().toLowerCase();
  const byEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  React.useEffect(() => {
    setMatch(null);
    if (!byEmail) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { users } = await api('/users/search?q=' + encodeURIComponent(email));
        if (active) setMatch({ email, id: users[0]?._id });
      } catch {
        if (active) setMatch({ email, failed: true });
      }
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [email, byEmail]);
  const [filter, setFilter] = useState('all');
  const [menuChat, setMenuChat] = useState(null);
  const [toneChat, setToneChat] = useState(null);
  const archiveCount = conversations.filter(chat => chat.archived).length;

  const applyPreference = useCallback(({ conversationId, setting, enabled }) => {
    setConversations(prev => sortConversations(prev.map(chat =>
      chat._id === conversationId ? { ...chat, [setting]: enabled } : chat)));
  }, []);
  useSocketEvent('conversation:preference', applyPreference);

  const load = useCallback(async () => {
    try {
      const { conversations: list } = await api('/conversations');
      await outbox.restore();
      list.forEach((c) => {
        seedPresence(c.peer);
        if (c.lastMessage) outbox.confirm(c.lastMessage);
      });
      setConversations(sortConversations(list));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [seedPresence, outbox]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Reload after reconnecting so nothing missed while offline is lost
  React.useEffect(() => {
    if (connected) load();
  }, [connected, load]);

  const convRef = React.useRef(conversations);
  convRef.current = conversations;

  const receiveMessage = useCallback((msg) => {
    // A brand new chat: fetch the list so we get the peer's profile
    if (!convRef.current.some((c) => String(c._id) === String(msg.conversation))) {
      load();
      return;
    }
    setConversations((prev) => {
      const idx = prev.findIndex((c) => String(c._id) === String(msg.conversation));
      if (idx === -1) return prev;
      const fromOther = String(msg.sender) !== String(user._id) && msg.type !== 'system';
      const isOpen = activeConversationId.current === String(msg.conversation);
      const conv = prev[idx];
      if (conv.lastMessage?.createdAt > msg.createdAt) return prev;
      const alreadyCounted = conv.lastMessage && String(conv.lastMessage._id) === String(msg._id);
      const updated = {
        ...conv,
        lastMessage: msg,
        unread: fromOther && !isOpen && !alreadyCounted ? conv.unread + 1 : conv.unread,
      };
      const next = [...prev];
      next[idx] = updated;
      return sortConversations(next);
    });
  }, [load, user._id, activeConversationId]);

  useSocketEvent('message:new', receiveMessage);
  React.useEffect(() => outbox.onSent(receiveMessage), [outbox, receiveMessage]);

  useSocketEvent('message:status', ({ conversationId, ids, status }) => {
    setConversations((prev) =>
      prev.map((c) =>
        String(c._id) === String(conversationId) && c.lastMessage && ids.includes(String(c.lastMessage._id))
          ? { ...c, lastMessage: { ...c.lastMessage, status: maxStatus(c.lastMessage.status, status) } }
          : c
      )
    );
  });

  useSocketEvent('message:deleted', ({ conversationId, messageId }) => {
    setConversations((prev) =>
      prev.map((c) =>
        String(c._id) === String(conversationId) && c.lastMessage && String(c.lastMessage._id) === String(messageId)
          ? { ...c, lastMessage: { ...c.lastMessage, deleted: true, text: '', media: null, type: 'text' } }
          : c
      )
    );
  });

  // Groups: created, renamed, members changed, or I was removed
  useSocketEvent('group:updated', () => load());
  useSocketEvent('group:removed', ({ conversationId }) => {
    setConversations((prev) => prev.filter((c) => String(c._id) !== String(conversationId)));
  });

  useSocketEvent('conversation:read', ({ conversationId }) => {
    setConversations((prev) => prev.map((c) => (String(c._id) === String(conversationId) ? { ...c, unread: 0 } : c)));
  });

  const filtered = useMemo(() => {
    let list = conversations;
    if (queued.length) {
      const byId = new Map(conversations.map((c) => [c._id, c]));
      for (const message of queued) {
        const id = message.conversation;
        const chat = byId.get(id);
        if (chat?.lastMessage && chat.lastMessage.createdAt >= message.createdAt) continue;
        if (chat) byId.set(id, { ...chat, lastMessage: message });
        else if (message.contact) {
          byId.set(id, { _id: id, peer: message.contact, isAI: false, isGroup: false, unread: 0, lastMessage: message });
        }
      }
      list = sortConversations([...byId.values()]);
    }
    list = filterChats(list, filter);
    const q = query.trim().toLowerCase();
    if (!q) return list;
    if (byEmail) return list.filter(c => !c.isGroup && match?.email === q && match.id && c.peer._id === match.id);
    return list.filter(
      (c) => (c.peer.name || '').toLowerCase().includes(q) || (c.peer.phone || '').includes(q.replace(/\s/g, '')) || (c.peer.username || '').includes(q.replace(/^@/, ''))
    );
  }, [conversations, query, filter, queued, byEmail, match]);

  const toggleFavourite = useCallback(async () => {
    const conv = menuChat;
    setMenuChat(null);
    if (!conv) return;
    try {
      const { isFavourite } = await api(`/conversations/${conv._id}/favourite`, { method: 'POST' });
      setConversations((prev) => prev.map((c) => (String(c._id) === String(conv._id) ? { ...c, isFavourite } : c)));
    } catch (err) {
      Alert.alert('Could not update favourite', err.message);
    }
  }, [menuChat]);

  const toggle = async setting => {
    const { _id: conversationId } = menuChat;
    const enabled = !menuChat[setting];
    try {
      await api('/conversations/' + conversationId + '/preferences', {
        method: 'PATCH', body: { setting, enabled },
      });
      applyPreference({ conversationId, setting, enabled });
      if (setting === 'muted' && enabled && Platform.OS !== 'web') messageTray.dismissChat(conversationId);
    } catch (err) { Alert.alert('Could not update chat', err.message); }
  };

  const markRead = async () => {
    const id = menuChat._id;
    try {
      await api('/conversations/' + id + '/read', { method: 'POST', body: { accountId: user._id } });
      setConversations(prev => prev.map(chat => chat._id === id ? { ...chat, unread: 0 } : chat));
      if (Platform.OS !== 'web') messageTray.dismissChat(id);
    } catch (err) { Alert.alert('Could not mark as read', err.message); }
  };

  const chooseTone = async custom => {
    try {
      const opened = await configureChatTone(user._id, toneChat, custom);
      if (opened === false) Alert.alert('Choose a sound', 'Open Notifications, select this chat, then tap Sound.');
      if (!custom) Alert.alert('Notification tone', 'This chat now uses the default message sound.');
    } catch (err) { Alert.alert('Could not set tone', err.message); }
  };

  const menuOptions = menuChat ? [
    { label: menuChat.archived ? 'Unarchive chat' : 'Archive chat', icon: menuChat.archived ? 'arrow-undo-outline' : 'archive-outline', onPress: () => toggle('archived') },
    { label: menuChat.pinned ? 'Unpin chat' : 'Pin chat', icon: 'pin-outline', onPress: () => toggle('pinned') },
    menuChat.unread > 0 && { label: 'Mark as read', icon: 'checkmark-done-outline', onPress: markRead },
    { label: menuChat.isFavourite ? 'Remove from favourites' : 'Add to favourites', icon: 'star-outline', onPress: toggleFavourite },
    !menuChat.isAI && { label: menuChat.muted ? 'Unmute notifications' : 'Mute notifications', icon: menuChat.muted ? 'notifications-outline' : 'notifications-off-outline', onPress: () => toggle('muted') },
    !menuChat.isAI && supportsChatTone && { label: 'Notification tone', icon: 'musical-notes-outline', onPress: () => setToneChat(menuChat) },
  ].filter(Boolean) : [];

  const FILTERS = [
    { key: 'all', label: 'All' },
    ...(archiveCount || filter === 'archived' ? [{ key: 'archived', label: 'Archived (' + archiveCount + ')' }] : []),
    { key: 'unread', label: 'Unread' },
    { key: 'favourites', label: 'Favourites' },
    { key: 'groups', label: 'Groups' },
  ];
  const emptyTitle =
    filter === 'archived' ? 'No archived chats' : filter === 'unread' ? 'No unread chats' : filter === 'favourites' ? 'No favourites yet' : filter === 'groups' ? 'No groups yet' : 'No chats yet';

  const openChat = useCallback(
    (conv) => {
      setConversations((prev) => prev.map((c) => (c._id === conv._id ? { ...c, unread: 0 } : c)));
      navigation.navigate('Chat', { conversationId: conv._id, conversation: conv });
    },
    [navigation]
  );

  const renderItem = useCallback(
    ({ item }) => (
      <ChatListItem conversation={item} myId={user._id} isTyping={typing[item._id] || false} onPress={() => openChat(item)} onLongPress={setMenuChat} />
    ),
    [user._id, typing, openChat]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.navigate('Settings')} accessibilityLabel="Your profile">
          <Avatar uri={user?.avatar} name={user?.name} size={42} />
        </Pressable>
        <Text style={[styles.title, width < 350 && {fontSize:21}]} numberOfLines={1} adjustsFontSizeToFit>Chats</Text>
        <PlayButton iconOnly />
        <RoundButton
          icon="megaphone-outline"
          size={40}
          iconSize={20}
          onPress={() => navigation.navigate('Hub')}
          accessibilityLabel="Channels and communities"
          style={{ marginRight: 6 }}
        />
        <RoundButton
          icon="people-outline"
          size={40}
          iconSize={20}
          onPress={() => navigation.navigate('NewGroup')}
          accessibilityLabel="New group"
          style={{ marginRight: 6 }}
        />
        <RoundButton icon="add" filled size={40} iconSize={26} onPress={() => navigation.navigate('NewChat')} accessibilityLabel="New chat" />
      </View>

      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search name, email or phone"
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
          returnKeyType="search"
          accessibilityLabel="Search chats"
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={styles.filterRow}>
        {FILTERS.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setFilter(f.key)}
            style={[styles.chip, filter === f.key && styles.chipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === f.key }}
          >
            <Text numberOfLines={1} style={[styles.chipText, filter === f.key && styles.chipTextOn]}>{f.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {!connected ? (
        <View style={styles.banner}>
          <ActivityIndicator size="small" color={colors.textMuted} />
          <Text style={styles.bannerText}>Connecting...</Text>
          <PlayButton compact />
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(c) => String(c._id)}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 16 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.accent}
              colors={[colors.accent]}
              progressBackgroundColor={colors.raised}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Ionicons
                  name={error ? 'cloud-offline-outline' : query ? 'search-outline' : 'chatbubbles-outline'}
                  size={34}
                  color={colors.accent}
                />
              </View>
              <Text style={styles.emptyTitle}>{error ? 'Could not load chats' : byEmail && match?.email !== email ? 'Searching...' : byEmail && match?.failed ? 'Search unavailable' : query ? 'No chats found' : emptyTitle}</Text>
              <Text style={styles.emptyText}>
                {error ||
                  (query
                    ? byEmail ? 'Use + to find someone by email in New chat.' : 'Try a different name, email or number.'
                    : filter === 'archived' ? 'Long-press a chat and choose Archive chat.'
                    : filter === 'favourites'
                    ? 'Long-press a chat and tap Add to favourites.'
                    : filter === 'groups'
                    ? 'Groups you join show up here.'
                    : 'Tap + to message someone, or start a group with several people.')}
              </Text>
            </View>
          }
        />
      )}
      <ActionSheet
        visible={Boolean(menuChat)}
        title={menuChat?.peer?.name}
        options={menuOptions}
        onClose={() => setMenuChat(null)}
      />
      <ActionSheet
        visible={Boolean(toneChat)}
        title={'Notification tone on this phone' + (toneChat?.muted ? ' (chat muted)' : '')}
        options={[
          { label: 'Choose sound in Android settings', icon: 'musical-notes-outline', onPress: () => chooseTone(true) },
          { label: 'Use default message sound', icon: 'refresh-outline', onPress: () => chooseTone(false) },
        ]}
        onClose={() => setToneChat(null)}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 16,
  },
  title: { flex: 1, color: colors.text, fontSize: 28, letterSpacing:-0.7, ...systemType.bold, marginLeft: 7, marginRight: 5 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 18,
    marginBottom: 10,
    minHeight: 46,
    borderRadius: 15,
    backgroundColor: colors.input,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 15, marginLeft: 10, paddingVertical: 0 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16, paddingBottom: 8 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.accentSoft, borderColor:'transparent' },
  chipText: { color: colors.textSecondary, fontSize: 13, ...systemType.semibold },
  chipTextOn: { color: colors.accent },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  bannerText: { color: colors.textMuted, fontSize: 13, marginLeft: 8, marginRight:12 },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 32 },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 26,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  emptyTitle: { color: colors.text, fontSize: 17, ...systemType.bold },
  emptyText: { color: colors.textMuted, fontSize: 14, marginTop: 8, textAlign: 'center', lineHeight: 20 },
}));
