import { selectable, selectedMessages, canDeleteForEveryone, deleteBatch, applyDeletions } from '../utils/selection';
import {canForward} from '../utils/forward';
import { useMoments } from '../context/MomentsContext';
import usePinnedMessage from '../hooks/usePinnedMessage';
import { systemType } from '../systemType';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { createThemeStyles } from '../context/ThemeContext';
import { api } from '../api/client';
import { messageTray } from '../utils/notifications';
import { applyRefresh, mergeUpdates, refreshHistory } from '../utils/chatHistory';
import { useAuth } from '../context/AuthContext';
import { useSocket, useSocketEvent } from '../context/SocketContext';
import { useCall } from '../context/CallContext';
import ContactAvatar from '../components/ContactAvatar';
import RoundButton from '../components/RoundButton';
import MessageBubble, { SystemMessage } from '../components/MessageBubble';
import EmojiPanel from '../components/EmojiPanel';
import ActionSheet from '../components/ActionSheet';
import ReactionSheet from '../components/ReactionSheet';
import ChatBackground from '../components/ChatBackground';
import PhotoEditor from '../components/PhotoEditor';
import { viewerParams } from '../utils/chatGallery';
import { savePhoto } from '../utils/savePhoto';
import { captureFromCamera, pickDocument, pickPhotos, pickVideo } from '../utils/pickers';
import { formatDayLabel, formatDuration, formatLastSeen, isSameDay, makeClientId, maxStatus, messagePreview } from '../utils/format';

const PAGE_SIZE = 40;
const COMPOSER_HEIGHT = 48;
const INPUT_LINE_HEIGHT = 22;
const INPUT_HEIGHT = COMPOSER_HEIGHT - 2; // Allow for the pill's 1px border.
const INPUT_INSET = (INPUT_HEIGHT - INPUT_LINE_HEIGHT) / 2;
// Sender name colours in groups (readable on the dark theme)
const NAME_COLORS = ['#F28B82', '#8AB4F8', '#81C995', '#FDD663', '#C58AF9', '#78D9EC', '#FCAD70', '#F6AEA9'];

function colorFor(id) {
  const str = String(id || '');
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) % 997;
  return NAME_COLORS[h % NAME_COLORS.length];
}

function replyPreview(m) {
  return {
    _id: m._id,
    sender: m.sender,
    type: m.type,
    text: m.type === 'text' ? m.text : m.text || '',
    mediaThumb: m.type === 'image' ? m.media?.url : m.type === 'video' ? m.media?.thumbnail || '' : '',
  };
}

export default function ChatScreen({ route, navigation }) {
  const { colors, raised, raisedSoft, styles, isDark } = useStyles();
  const params = route.params || {};
  const { user } = useAuth();
  const { socket, presence, typing, seedPresence, activeConversationId, outbox } = useSocket();
  const { startCall, call: activeCall } = useCall();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

  const [conversation, setConversation] = useState(params.conversation || null);
  const conversationId = conversation?._id || params.conversationId || null;
  const [history, setMessages] = useState([]);
  useEffect(() => {
    const deadlines = history.filter(m=>m.expiresAt).map(m=>Date.parse(m.expiresAt));
    if (!deadlines.length) return;
    const timer = setTimeout(()=>{
      const live = m=>!m?.expiresAt || Date.parse(m.expiresAt)>Date.now();
      setMessages(prev=>prev.filter(live).map(m=>live(m.replyTo)?m:{...m,replyTo:null}));
      setActionMsg(prev=>live(prev)?prev:null);
      setReplyTo(prev=>live(prev)?prev:null);
    },Math.min(2147483000,Math.max(0,Math.min(...deadlines)-Date.now()+20)));
    return ()=>clearTimeout(timer);
  },[history]);
  const historyRef = useRef(history);
  historyRef.current = history;
  const refreshId = useRef(0);
  const savingText = useRef(false);
  const queued = useSyncExternalStore(outbox.subscribe, outbox.snapshot);
  const messages = useMemo(() => {
    const local = queued.filter((m) => m.conversation === conversationId);
    return [...local, ...history];
  }, [queued, conversationId, history]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [actionMsg, setActionMsg] = useState(null);
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [removed, setRemoved] = useState(false); // removed from / left this group

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recordStart = useRef(0);
  const typingSent = useRef(false);
  const typingTimer = useRef(null);
  const inputRef = useRef(null);
  const focusedRef = useRef(isFocused);
  focusedRef.current = isFocused;
  const pendingAssetHandled = useRef(false);

  const peer = conversation?.peer;
  const isAI = Boolean(conversation?.isAI);
  const isGroup = Boolean(conversation?.isGroup);
  const { pin, expanded, setExpanded, changePin, forgetPin } = usePinnedMessage(removed ? null : conversationId);
  const canPin = !!conversationId && !removed && !conversation?.blockedByMe && !peer?.isDeleted &&
    (!isGroup || !conversation?.group?.onlyAdminsCanSend || !!conversation?.isAdmin);

  // Group members by id -> name (for sender names, replies and "typing")
  const memberMap = useMemo(() => {
    const map = {};
    (conversation?.members || []).forEach((m) => {
      map[String(m._id)] = m;
    });
    return map;
  }, [conversation?.members]);
  const nameOf = useCallback(
    (id) => {
      if (String(id) === String(user._id)) return 'You';
      const m = memberMap[String(id)];
      return m ? m.name || m.phone : isGroup ? 'Former member' : peer?.name || '';
    },
    [memberMap, user._id, isGroup, peer?.name]
  );

  // ---------- Load conversation ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const path = params.ai ? '/conversations/ai' : `/conversations/${params.conversationId}`;
        const { conversation: conv } = await api(path);
        if (cancelled) return;
        setConversation(conv);
        seedPresence(conv.peer);
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.ai, params.conversationId, seedPresence]);

  // ---------- Messages ----------
  const loadPage = useCallback(async (cursor) => {
    const before = cursor ? `&before=${encodeURIComponent(cursor.createdAt)}&beforeId=${cursor._id}` : '';
    const page = await api(`/conversations/${conversationId}/messages?limit=${PAGE_SIZE}${before}`);
    page.messages.forEach(outbox.confirm);
    return page;
  }, [conversationId, outbox]);

  const loadLatest = useCallback(async () => {
    if (!conversationId) return;
    const id = ++refreshId.current;
    const isCurrent = () => refreshId.current === id;
    const previous = historyRef.current;
    try {
      await outbox.restore();
      const page = await refreshHistory(loadPage, previous, isCurrent);
      if (!page || !isCurrent()) return;
      setMessages((current) => applyRefresh(previous, current, page.messages));
      setHasMore(page.hasMore);
      setError('');
    } catch (err) {
      if (isCurrent()) setError(err.message);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [conversationId, loadPage, outbox]);

  const loadOlder = useCallback(async () => {
    if (!hasMore || loadingMore || !conversationId) return;
    const oldest = history[history.length - 1];
    if (!oldest) return;
    const id = refreshId.current;
    setLoadingMore(true);
    try {
      const page = await loadPage(oldest);
      if (id !== refreshId.current) return;
      setMessages((prev) => mergeUpdates(prev, page.messages));
      setHasMore(page.hasMore);
    } catch {
      // Keep the current list so scrolling can retry.
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, conversationId, history, loadPage]);

  const markSeen = useCallback(() => {
    if (socket && conversationId && AppState.currentState === 'active') {
      socket.emit('messages:seen', { conversationId });
    }
  }, [socket, conversationId]);

  // Refresh block status / profile when coming back from Contact info
  const reloadConversation = useCallback(async () => {
    if (!conversationId) return;
    try {
      const { conversation: conv } = await api(`/conversations/${conversationId}`);
      setConversation(conv);
      setRemoved(false);
    } catch (err) {
      // 404 on a group = I'm no longer a member; otherwise keep the current header
      if (err.status === 404 && conversation?.isGroup) setRemoved(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  const { load: refreshMoments } = useMoments();
  const unblock = async () => {
    try {
      await api(`/users/${peer._id}/block`, { method: 'DELETE' });
      refreshMoments();
      setConversation((c) => ({ ...c, blockedByMe: false }));
    } catch (err) {
      Alert.alert('Could not unblock', err.message);
    }
  };

  useFocusEffect(
    useCallback(() => {
      if (!conversationId) return undefined;
      const stopWatching = Platform.OS !== 'web' ? messageTray.focus(conversationId) : null;
      activeConversationId.current = String(conversationId);
      loadLatest();
      reloadConversation();
      markSeen();
      return () => {
        stopWatching?.();
        if (activeConversationId.current === String(conversationId)) activeConversationId.current = null;
      };
    }, [conversationId, loadLatest, reloadConversation, markSeen, activeConversationId])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && focusedRef.current) markSeen();
    });
    return () => sub.remove();
  }, [markSeen]);

  // ---------- Real-time ----------
  useSocketEvent('connect', () => {
    if (focusedRef.current) {
      loadLatest();
      markSeen();
    }
  });

  useEffect(() => outbox.onSent((msg) => {
    if (String(msg.conversation) === String(conversationId)) setMessages((prev) => mergeUpdates(prev, [msg]));
  }), [conversationId, outbox]);

  useSocketEvent('message:new', (msg) => {
    if (String(msg.conversation) !== String(conversationId)) return;
    setMessages((prev) => mergeUpdates(prev, [msg]));
    if (String(msg.sender) !== String(user._id) && focusedRef.current) markSeen();
  });

  useSocketEvent('conversation:timer', e=>{
    if(e.conversationId===conversationId) setConversation(prev=>prev?{...prev,disappearSeconds:e.seconds}:prev);
  });
  useSocketEvent('message:reads', e=>{
    if(e.conversationId===conversationId) {
      const update=m=>m?._id===e.messageId?{...m,readCount:e.count}:m;
      setMessages(prev=>prev.map(update));
      setActionMsg(update);
    }
  });
  useSocketEvent('message:status', ({ conversationId: cid, ids, status }) => {
    if (String(cid) !== String(conversationId)) return;
    setMessages((prev) => prev.map((m) => (ids.includes(String(m._id)) ? { ...m, status: maxStatus(m.status, status) } : m)));
  });

  useSocketEvent('group:updated', ({ conversationId: cid }) => {
    if (String(cid) === String(conversationId)) reloadConversation();
  });

  useSocketEvent('group:removed', ({ conversationId: cid }) => {
    if (String(cid) === String(conversationId)) setRemoved(true);
  });

  useSocketEvent('message:deleted', ({ conversationId: cid, messageId }) => {
    if (String(cid) !== String(conversationId)) return;
    forgetPin(messageId);
    setMessages((prev) =>
      prev.map((m) => (String(m._id) === String(messageId) ? { ...m, deleted: true, text: '', media: null, replyTo: null, type: 'text' } : m))
    );
  });

  useSocketEvent('message:reacted', ({ conversationId: cid, messageId, reactions }) => {
    if (String(cid) !== String(conversationId)) return;
    setMessages((prev) => prev.map((m) => (String(m._id) === String(messageId) ? { ...m, reactions } : m)));
  });

  // ---------- Typing ----------
  const stopTyping = useCallback(() => {
    clearTimeout(typingTimer.current);
    if (typingSent.current && socket && conversationId) socket.emit('typing', { conversationId, isTyping: false });
    typingSent.current = false;
  }, [socket, conversationId]);

  useEffect(() => stopTyping, [stopTyping]);

  const onChangeText = (t) => {
    setText(t);
    if (!socket || !conversationId || isAI) return;
    if (!t.length) {
      stopTyping();
      return;
    }
    if (!typingSent.current) {
      socket.emit('typing', { conversationId, isTyping: true });
      typingSent.current = true;
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(stopTyping, 2500);
  };

  // ---------- Sending ----------
  const queueMessage = useCallback(async (body, file = null) => {
    if (!conversationId) return false;
    const clientId = makeClientId();
    const saved = await outbox.enqueue({
      _id: clientId,
      clientId,
      conversation: conversationId,
      sender: user._id,
      // Empty direct chats do not appear in the API until the first successful send.
      contact: !isGroup && !isAI && peer ? { _id: peer._id, name: peer.name || peer.phone, avatar: peer.avatar } : null,
      type: file ? file.kind : 'text',
      text: body,
      media: file ? { url: file.uri, name: file.name, size: file.size, width: file.width, height: file.height, duration: file.duration } : null,
      file,
      replyTo: replyTo ? replyPreview(replyTo) : null,
      createdAt: new Date().toISOString(),
    });
    if (saved) setReplyTo((current) => current === replyTo ? null : current);
    return saved;
  }, [conversationId, user._id, replyTo, outbox, isGroup, isAI, peer]);

  const sendText = async () => {
    const body = text.trim();
    if (!body || savingText.current) return;
    savingText.current = true;
    try {
      const quote=params.privateReply;
      const outgoing=quote ? '> '+quote.source+' · '+quote.text.slice(0,160)+'\n'+body : body;
      if (await queueMessage(outgoing)) {
        if(quote) navigation.setParams({privateReply:undefined});
        setText((current) => current === text ? '' : current);
        stopTyping();
      }
    } finally {
      savingText.current = false;
    }
  };

  const [photo, setPhoto] = useState(null);
  const sendFile = useCallback((file) => {
    if (Array.isArray(file) || file?.kind === 'image') {
      Keyboard.dismiss();
      setPhoto(file);
    } else if (file) return queueMessage('', file);
  }, [queueMessage]);

  // Photo/video captured from the Camera tab
  useEffect(() => {
    if (conversationId && params.pendingAsset && !pendingAssetHandled.current) {
      pendingAssetHandled.current = true;
      sendFile(params.pendingAsset);
      navigation.setParams({ pendingAsset: undefined });
    }
  }, [conversationId, params.pendingAsset, sendFile, navigation]);

  // ---------- Voice notes ----------
  useEffect(() => {
    if (!recording) return undefined;
    const i = setInterval(() => setRecordSecs(Math.floor((Date.now() - recordStart.current) / 1000)), 300);
    return () => clearInterval(i);
  }, [recording]);

  const startRecording = async () => {
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone access needed', 'Allow microphone access in Settings to send voice messages.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recordStart.current = Date.now();
      setRecordSecs(0);
      setRecording(true);
      setEmojiOpen(false);
    } catch (err) {
      Alert.alert('Could not start recording', err.message);
    }
  };

  const stopRecording = async (send) => {
    const secs = Math.round((Date.now() - recordStart.current) / 1000);
    setRecording(false);
    try {
      await recorder.stop();
    } catch {
      // already stopped
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    const uri = recorder.uri;
    if (!send || !uri) return;
    if (secs < 1) {
      Alert.alert('Too short', 'Hold the recording for at least 1 second.');
      return;
    }
    sendFile({ uri, name: `voice_${Date.now()}.m4a`, type: 'audio/mp4', kind: 'audio', duration: secs });
  };

  // ---------- Attachments ----------
  const attachOptions = [
    { label: 'Document', icon: 'document-text', onPress: async () => sendFile(await pickDocument()) },
    { label: 'Photos · up to 10', icon: 'images', onPress: async () => sendFile(await pickPhotos()) },
    { label: 'Video', icon: 'videocam', onPress: async () => sendFile(await pickVideo()) },
    { label: 'Camera', icon: 'camera', onPress: async () => sendFile(await captureFromCamera()) },
  ];

  // ---------- Message actions ----------
  const applyStar = useCallback(({ conversationId: id, messageId, starred }) => {
    if (String(id) !== String(conversationId)) return;
    const update = m => m?._id === messageId && !m.deleted ? { ...m, starred } : m;
    setMessages(prev => prev.map(update));
    setActionMsg(update);
  }, [conversationId]);
  useSocketEvent('message:starred', applyStar);
  useSocketEvent('conversation:cleared', ({ conversationId: id }) => {
    if (String(id) === String(conversationId) && focusedRef.current) loadLatest();
  });

  const changeStar = useCallback(async m => {
    try {
      applyStar(await api('/messages/' + m._id + '/star', {
        method:'PATCH', body:{ conversationId, starred:!m.starred },
      }));
    } catch (err) {
      Alert.alert('Could not update star', err.message);
    }
  }, [conversationId, applyStar]);

  const [selectedIds, setSelectedIds] = useState(()=>new Set());
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const selected = useMemo(()=>selectedMessages(history, selectedIds), [history,selectedIds]);
  const selecting = selected.length > 0 && !removed;
  useEffect(()=>{
    if (!selecting) setDeleteOpen(false);
  },[selecting]);
  const clearSelection = useCallback(()=>{
    setSelectedIds(new Set());
    setDeleteOpen(false);
  },[]);
  const toggleSelection = useCallback(m=>{
    if (!selectable(m)) return;
    setSelectedIds(prev=>{
      const next = new Set(prev);
      if (next.has(m._id)) next.delete(m._id);
      else next.add(m._id);
      return next;
    });
  },[]);
  useEffect(()=>{clearSelection();},[conversationId, removed, clearSelection]);
  useFocusEffect(useCallback(()=>{
    if (!selecting) return;
    const cancel = ()=>{
      if (!deleting) clearSelection();
      return true;
    };
    if (Platform.OS === 'web') {
      const escape = e=>{if(e.key==='Escape' && !deleteOpen) cancel();};
      window.addEventListener('keydown',escape);
      return ()=>window.removeEventListener('keydown',escape);
    }
    const sub = BackHandler.addEventListener('hardwareBackPress',cancel);
    return ()=>sub.remove();
  },[selecting,deleting,deleteOpen,clearSelection]));

  function forwardSelected() {
    if (!selected.every(canForward)) {
      const reason='Deselect view-once and deleted messages to forward the rest.';
      if (Platform.OS==='web') window.alert(reason);
      else Alert.alert('Cannot forward selection',reason);
      return;
    }
    navigation.navigate('Forward',{
      conversationId, messageIds:selected.map(m=>m._id),
      preview:selected.length===1 ? messagePreview(selected[0]).slice(0,160) : selected.length+' messages in chat order',
    });
    clearSelection();
  }

  async function deleteSelected(scope) {
    if (deleting || !selected.length) return;
    if (scope==='everyone' && !canDeleteForEveryone(selected,user._id,isAI)) {
      Alert.alert('Delete unavailable','One or more messages cannot be deleted for everyone.');
      return;
    }
    setDeleting(true);
    try {
      const {deleted,failed} = await deleteBatch(api,selected,scope);
      setMessages(prev=>applyDeletions(prev,deleted,scope));
      setReplyTo(prev=>deleted.has(prev?._id)?null:prev);
      if (deleted.has(pin?._id)) forgetPin(pin._id);
      setSelectedIds(failed);
      if (failed.size) {
        const notice=failed.size+' message(s) could not be deleted and remain selected.';
        if (Platform.OS==='web') window.alert(notice);
        else Alert.alert('Delete incomplete',notice);
      }
    } finally {
      setDeleting(false);
    }
  }

  const deleteMessage = async (m, scope) => {
    if (m.failed || m.pending) {
      outbox.discard(m);
      return;
    }
    try {
      await api(`/messages/${m._id}?scope=${scope}`, { method: 'DELETE' });
      forgetPin(m._id);
      if (scope === 'me') setMessages((prev) => prev.filter((x) => String(x._id) !== String(m._id)));
      else setMessages((prev) => prev.map((x) => (String(x._id) === String(m._id) ? { ...x, deleted: true, text: '', media: null, type: 'text' } : x)));
    } catch (err) {
      Alert.alert('Could not delete', err.message);
    }
  };

  const reactMessage = useCallback(
    async (emoji) => {
      const m = actionMsg;
      if (!m || m.failed || m.pending) return;
      try {
        const { reactions } = await api(`/messages/${m._id}/react`, { method: 'POST', body: { emoji } });
        setMessages((prev) => prev.map((x) => (String(x._id) === String(m._id) ? { ...x, reactions } : x)));
      } catch (err) {
        Alert.alert('Could not react', err.message);
      } finally {
        setActionMsg(null);
      }
    },
    [actionMsg]
  );

  const actionOptions = useMemo(() => {
    if (!actionMsg) return [];
    const m = actionMsg;
    const mine = String(m.sender) === String(user._id);
    const opts = [];
    if (mine && !isAI && !removed && !m.failed && !m.pending && !m.deleted && m.type !== 'system') {
      opts.push({label:'Message info',icon:'information-circle-outline',onPress:()=>
        navigation.navigate('MessageInfo',{conversationId,messageId:m._id})});
    }
    if (!m.deleted && !m.failed) {
      opts.push({
        label: 'Reply',
        icon: 'arrow-undo',
        onPress: () => {
          setReplyTo(m);
          inputRef.current?.focus();
        },
      });
    }
    if (!removed && !recording && selectable(m)) {
      opts.push({label:'Select messages',icon:'select',onPress:()=>{
        Keyboard.dismiss();
        setEmojiOpen(false);
        setExpanded(false);
        toggleSelection(m);
      }});
    }
    if (!removed && canForward(m)) {
      opts.push({label:'Forward',icon:'forward',onPress:()=>navigation.navigate('Forward',{
        conversationId,messageId:m._id,preview:messagePreview(m).slice(0,160),
      })});
    }
    if (!removed && !m.deleted && !m.viewOnce && !m.pending && !m.failed && m.type !== 'system') {
      opts.push({ label:m.starred ? 'Unstar message' : 'Star message', icon:m.starred ? 'star-off' : 'star',
        onPress:() => changeStar(m) });
    }
    if (canPin && !m.deleted && !m.viewOnce && !m.pending && !m.failed && m.type !== 'system') {
      const pinned = pin?._id === m._id;
      opts.push({
        label: pinned ? 'Unpin message' : pin ? 'Replace pinned message' : 'Pin message',
        icon: pinned ? 'pin-off' : 'pin',
        onPress: () => changePin(m._id, !pinned),
      });
    }
    if (!m.deleted && m.text) opts.push({ label: 'Copy', icon: 'copy', onPress: () => Clipboard.setStringAsync(m.text) });
    if (m.type === 'image' && m.media?.url && !m.viewOnce && !m.deleted) {
      opts.push({ label: 'Save photo', icon: 'download-outline', onPress: () => savePhoto(m.media.url) });
    }
    if (m.canReport && !mine && !isAI && !m.viewOnce && !m.deleted && !m.pending && !m.failed && m.type !== 'system') {
      opts.push({ label: 'Report message', icon: 'flag', onPress: () => {
        const notice = 'Share this message text or caption and sender ID with Chatly moderation? No other messages or media will be shared.';
        const notify = (text) => Platform.OS === 'web' ? window.alert(text) : Alert.alert('Report message', text);
        const sendReport = async () => {
          try {
            await api(`/messages/${m._id}/report`, { method: 'POST', body: {} });
            notify('Report sent for review.');
          } catch (err) { notify(err.message); }
        };
        if (Platform.OS === 'web') {
          if (window.confirm(notice)) sendReport();
        } else Alert.alert('Report message', notice, [{ text: 'Cancel' }, { text: 'Report', onPress: sendReport }]);
      } });
    }
    opts.push({ label: 'Delete for me', icon: 'trash', destructive: true, onPress: () => deleteMessage(m, 'me') });
    if (canDeleteForEveryone([m],user._id,isAI)) {
      opts.push({ label: 'Delete for everyone', icon: 'trash-bin', destructive: true, onPress: () => deleteMessage(m, 'everyone') });
    }
    return opts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionMsg, recording, setExpanded, toggleSelection, conversationId, navigation, user._id, isAI, isGroup, canPin, pin, changePin, forgetPin, changeStar, removed]);

  const openMedia = useCallback(
    (m) => navigation.navigate('MediaViewer', viewerParams(m, historyRef.current, conversationId)),
    [navigation, conversationId]
  );
  const onLongPress = useCallback((m) => {
    Keyboard.dismiss();
    setActionMsg(m);
  }, []);

  // ---------- List items with day separators ----------
  const items = useMemo(() => {
    const out = [];
    for (let i = 0; i < messages.length; i += 1) {
      const m = messages[i];
      const older = messages[i + 1];
      // In groups, show the sender name on the first message of each run
      const showName = !older || older.type === 'system' || String(older.sender) !== String(m.sender) || !isSameDay(m.createdAt, older.createdAt);
      out.push({ kind: 'msg', key: String(m._id), m, showName });
      if (!older || !isSameDay(m.createdAt, older.createdAt)) {
        out.push({ kind: 'day', key: `day_${m.createdAt}_${i}`, label: formatDayLabel(m.createdAt) });
      }
    }
    return out;
  }, [messages]);

  const peerName = peer?.name || peer?.phone || '';
  const renderItem = useCallback(
    ({ item }) => {
      if (item.kind === 'day') {
        return (
          <View style={styles.dayWrap}>
            <Text style={styles.dayText}>{item.label}</Text>
          </View>
        );
      }
      if (item.m.type === 'system') return <SystemMessage text={item.m.text} />;
      const mine = String(item.m.sender) === String(user._id);
      const bubble = (
        <MessageBubble
          message={item.m}
          isMine={mine}
          bubbleTint={mine ? user.sentBubble : user.receivedBubble}
          myId={user._id}
          peerName={peerName}
          senderName={isGroup && !mine && item.showName ? nameOf(item.m.sender) : null}
          senderColor={isGroup && isDark ? colorFor(item.m.sender) : null}
          nameOf={isGroup ? nameOf : null}
          onLongPress={onLongPress}
          onOpenMedia={openMedia}
          onRetry={outbox.retry}
          onReactPress={onLongPress}
        />
      );
      if (!selecting) return bubble;
      const checked=selectedIds.has(item.m._id);
      const disabled=deleting || !selectable(item.m);
      return (
        <Pressable accessibilityRole="checkbox" accessibilityState={{checked,disabled}}
          accessibilityLabel={messagePreview(item.m)} disabled={disabled} onPress={()=>toggleSelection(item.m)}
          style={{backgroundColor:checked?colors.accentSoft:'transparent',opacity:disabled && !deleting?0.5:1}}>
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {bubble}
          </View>
          {!disabled && <View pointerEvents="none" style={[styles.selectionMark,mine?{left:7}:{right:7}]}>
            <Ionicons name={checked?'checkmark-circle':'ellipse-outline'} size={22}
              color={checked?colors.accent:colors.textMuted}/>
          </View>}
        </Pressable>
      );
    },
    [selecting, selectedIds, toggleSelection, deleting, colors, user._id, user.sentBubble, user.receivedBubble, peerName, isGroup, nameOf, onLongPress, openMedia, outbox, styles, isDark]
  );

  // ---------- Header status ----------
  const peerPresence = peer ? presence[peer._id] : null;
  const typingWho = conversationId ? typing[conversationId] : false;
  const isTyping = Boolean(typingWho);
  let statusText = '';
  if (isTyping && isGroup) statusText = `${(nameOf(typingWho) || 'Someone').split(' ')[0]} is typing...`;
  else if (isTyping) statusText = 'typing...';
  else if (isGroup) {
    const others = (conversation?.members || []).filter((m) => String(m._id) !== String(user._id)).map((m) => (m.name || m.phone || '').split(' ')[0]);
    statusText = removed ? "You're no longer a member" : ['You', ...others].join(', ');
  } else if (isAI) statusText = 'AI assistant · always available';
  else if (peerPresence?.hidden) statusText = ''; // contact hides last seen & online
  else if (peerPresence?.online) statusText = 'online';
  else if (peerPresence) statusText = formatLastSeen(peerPresence.lastSeen);

  const openInfo = () => {
    if (!conversation) return;
    if (isGroup) {
      if (!removed) navigation.navigate('GroupInfo', { conversationId, conversation });
      return;
    }
    navigation.navigate('ContactInfo', { conversationId, conversation });
  };
  const hasText = text.trim().length > 0;
  // WhatsApp-style group permission: only admins may send when the toggle is on
  const canSend = !isGroup || !conversation?.group?.onlyAdminsCanSend || Boolean(conversation?.isAdmin);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {selecting ? (
        <View style={styles.header}>
          <Pressable accessibilityLabel="Cancel selection" accessibilityRole="button"
            disabled={deleting} style={styles.headerAction} onPress={clearSelection}>
            <Ionicons name="close" size={25} color={colors.text}/>
          </Pressable>
          <Text numberOfLines={1} style={[styles.headerName,{flex:1,marginLeft:8}]}>{selected.length} selected</Text>
          {deleting ? <ActivityIndicator color={colors.accent}/> : <>
            <Pressable accessibilityLabel="Forward selected messages" accessibilityRole="button"
              onPress={forwardSelected} style={styles.headerAction}>
              <Ionicons name="arrow-redo-outline" size={23} color={colors.text}/>
            </Pressable>
            <Pressable accessibilityLabel="Delete selected messages" accessibilityRole="button"
              onPress={()=>setDeleteOpen(true)} style={styles.headerAction}>
              <Ionicons name="trash-outline" size={23} color={colors.danger}/>
            </Pressable>
          </>}
        </View>
      ) : (
      <View style={styles.header}>
        <RoundButton icon="arrow-back" onPress={() => navigation.goBack()} size={38} iconSize={21} accessibilityLabel="Back" />
        <View style={styles.headerInfo}>
          <ContactAvatar peer={peer} isGroup={isGroup} blocked={conversation?.blockedByMe} size={46} onFallback={openInfo} />
          <Pressable onPress={openInfo} style={{ flex: 1, paddingLeft: 8 }} accessibilityLabel={isGroup ? 'Group info' : 'Contact info'}>
            <Text style={styles.headerName} numberOfLines={1}>
              {peerName || ' '}
            </Text>
            {statusText ? (
              <Text style={[styles.headerStatus, isTyping && { color: colors.accent }]} numberOfLines={1}>
                {statusText}
              </Text>
            ) : null}
          </Pressable>
        </View>
        {!!conversation?.disappearSeconds && <Pressable onPress={openInfo} style={{padding:6}} accessibilityLabel="Disappearing messages">
          <Ionicons name="timer-outline" color={colors.accent} size={21}/>
        </Pressable>}
        {isGroup && !removed && <RoundButton icon="aperture-outline" accessibilityLabel="Group status" size={40}
          onPress={()=>navigation.navigate('ChannelDetail',{scope:'group',channelId:conversationId,status:true})}/>}
        {!isAI && !isGroup && !peer?.isDeleted ? (
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => startCall(peer, 'video')}
              disabled={Boolean(activeCall)}
              hitSlop={8}
              style={[styles.headerAction, activeCall && { opacity: 0.4 }]}
              accessibilityLabel="Video call"
            >
              <Ionicons name="videocam-outline" size={24} color={colors.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => startCall(peer, 'audio')}
              disabled={Boolean(activeCall)}
              hitSlop={8}
              style={[styles.headerAction, activeCall && { opacity: 0.4 }]}
              accessibilityLabel="Voice call"
            >
              <Ionicons name="call-outline" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>
        ) : null}
      </View>
      )}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {pin && !removed && !selecting && (
          <View style={styles.pinPanel}>
            <View style={styles.pinRow}>
              <Pressable style={styles.pinSummary} onPress={() => setExpanded(!expanded)}
                accessibilityRole="button" accessibilityState={{expanded}}>
                <Ionicons name="pin" size={20} color={colors.accent} />
                <View style={{ flex:1 }}>
                  <Text numberOfLines={1} style={styles.pinTitle}>Pinned message · {nameOf(pin.sender)}</Text>
                  <Text numberOfLines={1} style={styles.pinPreview}>{messagePreview(pin)}</Text>
                </View>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
              </Pressable>
              {canPin && <Pressable accessibilityRole="button" accessibilityLabel="Unpin message"
                onPress={() => changePin(pin._id, false)} style={{padding:12}}>
                <Ionicons name="close" size={19} color={colors.textSecondary} />
              </Pressable>}
            </View>
            {expanded && <ScrollView style={{maxHeight:200}} keyboardShouldPersistTaps="handled">
              {renderItem({item:{kind:'msg', m:history.find(m => m._id === pin._id) || pin, showName:false}})}
            </ScrollView>}
          </View>
        )}
        {/* Messages */}
        <View style={{ flex: 1, backgroundColor: colors.chatBg }}>
          <ChatBackground />
          {loading ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
          ) : messages.length === 0 ? (
            <View style={styles.empty}>
              {error ? (
                <>
                  <Text style={styles.emptyTitle}>Could not load messages</Text>
                  <Text style={styles.emptyText}>{error}</Text>
                  <Pressable onPress={loadLatest} style={{ marginTop: 14 }} hitSlop={8}>
                    <Text style={styles.link}>Try again</Text>
                  </Pressable>
                </>
              ) : isAI ? (
                <>
                  <View style={[styles.emptyIcon, raised]}>
                    <Ionicons name="sparkles" size={30} color={colors.accent} />
                  </View>
                  <Text style={styles.emptyTitle}>How can I help you today?</Text>
                  <Text style={styles.emptyText}>Ask questions, send a photo to describe, or record a voice message.</Text>
                </>
              ) : isGroup ? (
                <>
                  <Text style={styles.emptyTitle}>{peerName}</Text>
                  <Text style={styles.emptyText}>Messages you send here are delivered to every member of the group.</Text>
                </>
              ) : (
                <>
                  <Text style={styles.emptyTitle}>Say hello</Text>
                  <Text style={styles.emptyText}>Messages, photos, videos, voice notes and documents you share appear here.</Text>
                </>
              )}
            </View>
          ) : (
            <FlatList
              data={items}
              extraData={[user.sentBubble, user.receivedBubble].join(':')}
              inverted
              maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 36 }}
              keyExtractor={(it) => it.key}
              renderItem={renderItem}
              onEndReached={loadOlder}
              onEndReachedThreshold={0.3}
              contentContainerStyle={{ paddingVertical: 10 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.accent} style={{ marginVertical: 12 }} /> : null}
              initialNumToRender={20}
              windowSize={11}
            />
          )}
        </View>

        {selecting ? <View style={{height:insets.bottom}}/> : <>
        {params.privateReply && <View style={styles.pinRow}>
          <View style={{flex:1,padding:10}}>
            <Text style={styles.pinTitle}>Private reply · {params.privateReply.source}</Text>
            <Text numberOfLines={1} style={styles.pinPreview}>{params.privateReply.text}</Text>
          </View>
          <Pressable accessibilityLabel="Cancel private reply" onPress={()=>navigation.setParams({privateReply:undefined})} style={{padding:10}}>
            <Ionicons name="close" size={21} color={colors.textMuted}/>
          </Pressable>
        </View>}
        {/* Reply preview */}
        {replyTo ? (
          <View style={styles.replyBar}>
            <View style={styles.replyAccent} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.replyName}>{String(replyTo.sender) === String(user._id) ? 'You' : isGroup ? nameOf(replyTo.sender) : peerName}</Text>
              <Text style={styles.replyText} numberOfLines={1}>
                {messagePreview(replyTo)}
              </Text>
            </View>
            <Pressable onPress={() => setReplyTo(null)} hitSlop={10} accessibilityLabel="Cancel reply">
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}

        {/* Composer (or blocked / deleted notice) */}
        {removed ? (
          <View style={[styles.blockedBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            <Text style={styles.blockedText}>You can't send messages to this group because you're no longer a member.</Text>
          </View>
        ) : !canSend ? (
          <View style={[styles.blockedBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            <Text style={styles.blockedText}>Only admins can send messages in this group.</Text>
          </View>
        ) : conversation?.blockedByMe || peer?.isDeleted ? (
          <Pressable
            onPress={peer?.isDeleted ? undefined : unblock}
            style={[styles.blockedBar, { paddingBottom: Math.max(insets.bottom, 14) }]}
            accessibilityRole={peer?.isDeleted ? undefined : 'button'}
          >
            <Text style={styles.blockedText}>
              {peer?.isDeleted ? 'This account has been deleted.' : 'You blocked this contact. Tap to unblock.'}
            </Text>
          </Pressable>
        ) : (
        <View style={[styles.composer, { paddingBottom: emojiOpen ? 8 : Math.max(insets.bottom, 10) }]}>
          <View style={[styles.inputPill, raisedSoft, inputFocused && !recording && styles.inputPillFocused]}>
            {recording ? (
              <>
                <Pressable onPress={() => stopRecording(false)} hitSlop={8} style={styles.pillIcon} accessibilityLabel="Cancel recording">
                  <Ionicons name="trash-outline" size={22} color={colors.danger} />
                </Pressable>
                <View style={styles.recDot} />
                <Text style={styles.recText}>Recording {formatDuration(recordSecs)}</Text>
              </>
            ) : (
              <>
                <Pressable
                  onPress={() => {
                    if (emojiOpen) {
                      setEmojiOpen(false);
                      inputRef.current?.focus();
                    } else {
                      Keyboard.dismiss();
                      setEmojiOpen(true);
                    }
                  }}
                  hitSlop={8}
                  style={styles.pillIcon}
                  accessibilityLabel={emojiOpen ? 'Show keyboard' : 'Show emoji'}
                >
                  <Ionicons name={emojiOpen ? 'keypad-outline' : 'happy-outline'} size={24} color={colors.textSecondary} />
                </Pressable>
                <TextInput
                  ref={inputRef}
                  value={text}
                  onChangeText={onChangeText}
                  onFocus={() => {
                    setEmojiOpen(false);
                    setInputFocused(true);
                  }}
                  onBlur={() => setInputFocused(false)}
                  placeholder="Type a message"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                  multiline
                  rows={Platform.OS === 'web' ? 1 : undefined}
                  maxLength={8000}
                  accessibilityLabel="Message"
                />
                <Pressable onPress={() => setAttachOpen(true)} hitSlop={8} style={styles.pillIcon} accessibilityLabel="Attach">
                  <Ionicons name="attach" size={24} color={colors.textSecondary} style={{ transform: [{ rotate: '45deg' }] }} />
                </Pressable>
                {!hasText ? (
                  <Pressable
                    onPress={async () => sendFile(await captureFromCamera())}
                    hitSlop={8}
                    style={styles.pillIcon}
                    accessibilityLabel="Camera"
                  >
                    <Ionicons name="camera-outline" size={23} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
              </>
            )}
          </View>
          <RoundButton
            icon={recording || hasText ? 'send' : 'mic-outline'}
            filled
            size={COMPOSER_HEIGHT}
            iconSize={recording || hasText ? 22 : 24}
            onPress={() => {
              if (recording) stopRecording(true);
              else if (hasText) sendText();
              else startRecording();
            }}
            disabled={!conversationId}
            accessibilityLabel={recording ? 'Send voice message' : hasText ? 'Send' : 'Record voice message'}
            style={{ marginLeft: 10 }}
          />
        </View>
        )}

        {emojiOpen && !conversation?.blockedByMe && !removed && canSend ? (
          <View style={{ paddingBottom: insets.bottom }}>
            <EmojiPanel onSelect={(e) => onChangeText(text + e)} />
          </View>
        ) : null}
        </>}
      </KeyboardAvoidingView>

      {photo && <PhotoEditor file={photo} onSend={queueMessage} onClose={() => setPhoto(null)} />}
      <ActionSheet visible={attachOpen} title="Share" options={attachOptions} onClose={() => setAttachOpen(false)} />
      <ActionSheet visible={deleteOpen && selecting} onClose={()=>setDeleteOpen(false)}
        title={'Delete '+selected.length+(selected.length===1?' message?':' messages?')}
        options={[
          {label:'Delete for me',icon:'trash',destructive:true,onPress:()=>deleteSelected('me')},
          ...(canDeleteForEveryone(selected,user._id,isAI)
            ? [{label:'Delete for everyone',icon:'trash-bin',destructive:true,onPress:()=>deleteSelected('everyone')}]
            : []),
          {label:'Cancel',icon:'close',onPress:()=>{}},
        ]}/>
      <ReactionSheet
        visible={Boolean(actionMsg)}
        message={actionMsg}
        myId={user._id}
        onReact={reactMessage}
        options={actionOptions}
        onClose={() => setActionMsg(null)}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  pinPanel: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.divider },
  pinRow: { flexDirection:'row', alignItems:'center', paddingHorizontal:8 },
  pinSummary: { flex:1, flexDirection:'row', alignItems:'center', gap:10, padding:10 },
  pinTitle: { fontSize:12, color:colors.accent, ...systemType.bold },
  pinPreview: { fontSize:14, color:colors.text, marginTop:2 },
  header: {
    backgroundColor: colors.bg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  headerInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', marginHorizontal: 7 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  selectionMark: {position:'absolute',top:7,borderRadius:13,padding:1,backgroundColor:colors.surface},
  headerAction: { width:40, height:44, alignItems:'center', justifyContent:'center' },
  headerName: { color: colors.text, fontSize: 17, ...systemType.bold },
  headerStatus: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  dayWrap: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: colors.surface,
    marginVertical: 12,
  },
  dayText: { color: colors.textSecondary, fontSize: 13, ...systemType.medium },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  emptyTitle: { color: colors.text, fontSize: 18, ...systemType.bold, textAlign: 'center' },
  emptyText: { color: colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  link: { color: colors.accent, ...systemType.bold },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginBottom: 6,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  replyAccent: { width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.accent },
  replyName: { color: colors.accent, fontSize: 13, ...systemType.bold },
  replyText: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  composer: {
    backgroundColor: colors.bg,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  inputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: COMPOSER_HEIGHT,
    borderRadius: 21,
    backgroundColor: colors.input,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  inputPillFocused: { backgroundColor: colors.surface, borderColor: colors.accent },
  pillIcon: {
    alignSelf: 'flex-end',
    height: INPUT_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: colors.text,
    fontSize: 15,
    lineHeight: INPUT_LINE_HEIGHT,
    maxHeight: INPUT_HEIGHT + 3 * INPUT_LINE_HEIGHT,
    paddingHorizontal: 4,
    ...Platform.select({
      web: {
        fieldSizing: 'content',
        overflowY: 'auto',
        // Keep the inset clickable and outside the textarea's scrolling area.
        borderColor: 'transparent',
        borderTopWidth: INPUT_INSET,
        borderBottomWidth: INPUT_INSET,
      },
      default: { paddingVertical: INPUT_INSET, includeFontPadding: false, textAlignVertical: 'center' },
    }),
  },
  blockedBar: {
    paddingTop: 14,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
  blockedText: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent, marginLeft: 8, marginRight: 10 },
  recText: { color: colors.text, fontSize: 15, flex: 1 },
}));
