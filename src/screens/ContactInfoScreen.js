import ChatTimer from '../components/ChatTimer';
import { systemType } from '../systemType';
import { viewerParams } from '../utils/chatGallery';
import React, { useEffect, useState } from 'react';
import { Alert, Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { api } from '../api/client';
import { useSocket } from '../context/SocketContext';
import ScreenHeader from '../components/ScreenHeader';
import ContactAvatar from '../components/ContactAvatar';
import { useMoments } from '../context/MomentsContext';
import ClearChatButton from '../components/ClearChatButton';
import PrimaryButton from '../components/PrimaryButton';
import { formatLastSeen } from '../utils/format';

const TILE = (Dimensions.get('window').width - 32 - 12) / 3;

export default function ContactInfoScreen({ route, navigation }) {
  const { colors, raised, styles } = useStyles();
  const { conversationId, conversation } = route.params;
  const { presence } = useSocket();
  const [peer, setPeer] = useState(conversation.peer);
  const [media, setMedia] = useState([]);
  const [blocked, setBlocked] = useState(Boolean(conversation.blockedByMe));
  const [busy, setBusy] = useState(false);
  const isAI = conversation.isAI;
  const { byUser, load: refreshMoments } = useMoments();
  const photo = peer.avatar ? () => navigation.navigate('MediaViewer', { type: 'image', url: peer.avatar }) : undefined;

  useEffect(() => {
    if (!isAI) {
      api(`/users/${conversation.peer._id}`)
        .then(({ user, blockedByMe }) => {
          setPeer(user);
          setBlocked(Boolean(blockedByMe));
        })
        .catch(() => {});
    }
    api(`/conversations/${conversationId}/media`)
      .then(({ messages }) => setMedia(messages))
      .catch(() => {});
  }, [conversationId, conversation.peer._id, isAI]);

  const p = presence[peer._id];
  const hidden = p ? Boolean(p.hidden) : Boolean(peer.lastSeenHidden);
  const status = isAI ? 'AI assistant' : hidden ? '' : p?.online ? 'online' : formatLastSeen(p?.lastSeen || peer.lastSeen);

  const toggleBlock = async () => {
    setBusy(true);
    try {
      await api(`/users/${peer._id}/block`, { method: blocked ? 'DELETE' : 'POST' });
      setBlocked(!blocked);
      refreshMoments();
    } catch (err) {
      Alert.alert('Something went wrong', err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmBlock = () => {
    if (blocked) return toggleBlock();
    return Alert.alert(`Block ${peer.name}?`, 'Blocked contacts cannot send you messages, and you cannot message them until you unblock.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: toggleBlock },
    ]);
  };

  const report = () => {
    Alert.alert(`Report ${peer.name}?`, 'Our team will review this account. The contact will also be blocked.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await api(`/users/${peer._id}/report`, { method: 'POST', body: { conversationId, reason: 'Reported from contact info' } });
            setBlocked(true);
            Alert.alert('Reported', 'Thanks for letting us know. This contact has been blocked.');
          } catch (err) {
            Alert.alert('Could not report', err.message);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title={isAI ? 'Assistant info' : 'Contact info'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.top}>
          <ContactAvatar peer={peer} blocked={blocked} onPhoto={photo} size={132} />
          {photo && !blocked && byUser.has(peer._id) ? (
            <Pressable onPress={photo} accessibilityRole="button" hitSlop={6}>
              <Text style={{ color: colors.accent, marginTop: 10 }}>View profile photo</Text>
            </Pressable>
          ) : null}
          <Text style={styles.name}>{peer.name}</Text>
          {peer.username ? <Text style={styles.phone}>@{peer.username}</Text> : null}
          {peer.phone ? <Text style={styles.phone}>{peer.phone}</Text> : null}
          {status ? <Text style={[styles.status, p?.online && !hidden && { color: colors.success }]}>{status}</Text> : null}
        </View>

        <View style={[styles.card, raised]}>
          <Text style={styles.cardLabel}>About</Text>
          <Text style={styles.cardText}>{peer.about || 'Available'}</Text>
        </View>

        <View style={[styles.card, raised]}>
          <Text style={styles.cardLabel}>Media ({media.length})</Text>
          {media.length ? (
            <View style={styles.grid}>
              {media.map((m) => (
                <Pressable
                  key={m._id}
                  onPress={() => navigation.navigate('MediaViewer', viewerParams(m, media, conversationId))}
                  style={styles.tile}
                >
                  <Image
                    source={{ uri: m.type === 'video' ? m.media?.thumbnail : m.media?.url }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                  {m.type === 'video' ? (
                    <View style={styles.tileIcon}>
                      <Ionicons name="play" size={16} color="#FFFFFF" />
                    </View>
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={styles.cardText}>No photos or videos shared yet.</Text>
          )}
        </View>

        {!isAI && !blocked && !peer.isDeleted && <ChatTimer conversation={conversation}/>}
        <PrimaryButton title="Starred messages" variant="secondary" style={{marginHorizontal:16}}
          onPress={() => navigation.navigate('StarredMessages', { conversationId })} />
        <ClearChatButton conversationId={conversationId} navigation={navigation} disabled={busy} />
        {!isAI && !peer.isDeleted ? (
          <>
            <PrimaryButton
              title={blocked ? `Unblock ${peer.name}` : `Block ${peer.name}`}
              variant="danger"
              onPress={confirmBlock}
              disabled={busy}
              style={{ marginHorizontal: 16, marginTop: 12 }}
            />
            <PrimaryButton title="Report" variant="danger" onPress={report} disabled={busy} style={{ marginHorizontal: 16, marginTop: 12 }} />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  top: { alignItems: 'center', paddingVertical: 16 },
  name: { color: colors.text, fontSize: 22, ...systemType.bold, marginTop: 16 },
  phone: { color: colors.textSecondary, fontSize: 15, marginTop: 4 },
  status: { color: colors.textMuted, fontSize: 13, marginTop: 6 },
  card: {
    backgroundColor: colors.surface,
    marginHorizontal: 16,
    marginBottom: 14,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardLabel: { color: colors.textMuted, fontSize: 13, ...systemType.semibold, marginBottom: 8 },
  cardText: { color: colors.text, fontSize: 15, lineHeight: 21 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -2 },
  tile: { width: TILE - 8, height: TILE - 8, margin: 2, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.input },
  tileIcon: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 10,
    padding: 2,
  },
}));
