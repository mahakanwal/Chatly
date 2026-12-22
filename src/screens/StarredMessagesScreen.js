import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import { useSocketEvent } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { createThemeStyles } from '../context/ThemeContext';
import MessageBubble from '../components/MessageBubble';
import RoundButton from '../components/RoundButton';
import { viewerParams } from '../utils/chatGallery';
import { systemType } from '../systemType';

export default function StarredMessagesScreen({ route, navigation }) {
  const { conversationId } = route.params || {};
  const { user } = useAuth();
  const { colors, styles } = useStyles();
  const [rows, setRows] = useState([]);
  const [next, setNext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const version = useRef(0);

  const load = useCallback(async before => {
    const request = ++version.current;
    setLoading(true);
    setError('');
    try {
      const query = [];
      if (conversationId) query.push('conversationId=' + conversationId);
      if (before) query.push('before=' + before);
      const page = await api('/messages/starred?' + query.join('&'));
      if (request !== version.current) return;
      setRows(old => before ? [...old, ...page.messages] : page.messages);
      setNext(page.next);
    } catch (err) {
      if (request === version.current) setError(err.message);
    } finally {
      if (request === version.current) setLoading(false);
    }
  }, [conversationId]);

  useFocusEffect(useCallback(() => {
    load();
    return () => { version.current++; };
  }, [load]));

  const remove = id => setRows(old => old.filter(m => m._id !== id));
  useSocketEvent('message:deleted', e => remove(e.messageId));
  useSocketEvent('message:starred', e => {
    if (e.starred) load();
    else remove(e.messageId);
  });
  useSocketEvent('conversation:cleared', () => load());
  useSocketEvent('group:removed', () => load());

  async function unstar(m) {
    try {
      await api('/messages/' + m._id + '/star', {
        method:'PATCH', body:{ conversationId:m.conversation, starred:false },
      });
      remove(m._id);
    } catch (err) {
      Alert.alert('Could not remove star', err.message);
    }
  }

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <RoundButton icon="arrow-back" size={42} accessibilityLabel="Back" onPress={() => navigation.goBack()} />
        <View>
          <Text style={styles.title}>Starred messages</Text>
          <Text style={styles.subtitle}>{conversationId ? 'This chat' : 'All chats'} · Only you</Text>
        </View>
      </View>
      <FlatList data={rows} keyExtractor={m => m._id} contentContainerStyle={styles.list}
        refreshing={loading && !rows.length} onRefresh={() => load()}
        renderItem={({item:m}) => (
          <View style={styles.card}>
            <View style={styles.top}>
              <Pressable style={{flex:1}} accessibilityRole="button" accessibilityLabel="Open chat"
                onPress={() => navigation.navigate('Chat', {conversationId:m.conversation})}>
                <Text numberOfLines={1} style={styles.name}>{m.chatName || 'Chat'}  ›</Text>
                <Text numberOfLines={1} style={styles.subtitle}>
                  {m.senderName || 'Member'} · {new Date(m.createdAt).toLocaleDateString()}
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Unstar message"
                style={{padding:10}} onPress={() => unstar(m)}>
                <Ionicons name="star" color="#E8A323" size={22} />
              </Pressable>
            </View>
            <MessageBubble message={m} myId={user._id} isMine={m.sender === user._id}
              bubbleTint={m.sender === user._id ? user.sentBubble : user.receivedBubble}
              onOpenMedia={item => navigation.navigate('MediaViewer', viewerParams(item, rows, item.conversation))} />
          </View>
        )}
        ListEmptyComponent={!loading && !error && !next ? <View style={styles.empty}>
          <Ionicons name="star-outline" size={44} color="#E8A323" />
          <Text style={styles.title}>No starred messages</Text>
          <Text style={styles.subtitle}>Open a message menu and tap Star message.</Text>
        </View> : null}
        ListFooterComponent={loading ? <ActivityIndicator color={colors.accent} /> : error || next ?
          <Pressable onPress={() => load(error ? null : next)} style={styles.more}>
            <Text style={styles.name}>{error ? 'Could not load messages · Retry' : 'Load more'}</Text>
          </Pressable> : null} />
    </SafeAreaView>
  );
}

const useStyles = createThemeStyles(({colors}) => StyleSheet.create({
  root:{flex:1,backgroundColor:colors.bg},
  header:{flexDirection:'row',alignItems:'center',gap:14,padding:16},
  title:{fontSize:19,...systemType.bold,color:colors.text},
  subtitle:{fontSize:13,marginTop:3,color:colors.textSecondary},
  name:{fontSize:15,...systemType.bold,color:colors.text},
  list:{paddingHorizontal:10,paddingBottom:24},
  card:{marginBottom:12,paddingVertical:10,borderRadius:18,backgroundColor:colors.surface},
  top:{flexDirection:'row',alignItems:'center',paddingLeft:16,paddingRight:6,marginBottom:8},
  empty:{alignItems:'center',gap:10,paddingVertical:80},
  more:{alignItems:'center',padding:18},
}));
