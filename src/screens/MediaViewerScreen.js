import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import ZoomPhoto from '../components/ZoomPhoto';
import { savePhoto } from '../utils/savePhoto';
import { useVideoPlayer, VideoView } from 'expo-video';
import RoundButton from '../components/RoundButton';
import { api } from '../api/client';
import { mergePhotos } from '../utils/chatGallery';
import { useSocketEvent } from '../context/SocketContext';

function VideoPlayer({ url }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls allowsFullscreen />;
}

function PhotoStrip({ photos, index, select }) {
  const { width } = useWindowDimensions();
  const offset = useRef(new Animated.Value(0)).current;
  const moving = useRef(false);
  const id = photos[index].id;
  useLayoutEffect(() => {
    offset.setValue(0);
    moving.current = false;
    return () => offset.stopAnimation();
  }, [id, width, offset]);

  function slide(dx) {
    if (moving.current) return;
    const neighbor = photos[index + (dx < 0 ? 1 : -1)];
    offset.setValue(neighbor ? Math.max(-width, Math.min(width, dx)) : dx * 0.14);
  }

  function settle(step) {
    if (moving.current) return;
    moving.current = true;
    const target = step && photos[index + step];
    Animated.timing(offset, {
      toValue: target ? -step * width : 0, duration: 175, useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && target && select(target.id)) return;
      offset.setValue(0);
      moving.current = false;
    });
  }

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform:[{translateX:offset}] }]}>
      {[-1, 0, 1].map(step => {
        const photo = photos[index + step];
        if (!photo) return null;
        return (
          <View key={photo.id} pointerEvents={step ? 'none' : 'auto'}
            style={{position:'absolute', top:0, bottom:0, left:step*width, width, overflow:'hidden'}}>
            <ZoomPhoto uri={photo.url} onSlide={slide} onSettle={settle} />
          </View>
        );
      })}
    </Animated.View>
  );
}

export default function MediaViewerScreen({ route, navigation }) {
  const { type, viewOnce, conversationId } = route.params;
  const [photos, setPhotos] = useState(route.params.photos || []);
  const [selected, setSelected] = useState(route.params.selectedId);
  const removed = useRef(new Set());
  const index = photos.findIndex(photo => photo.id === selected);
  const url = photos[index]?.url || route.params.url;
  const [recentLoaded, setRecentLoaded] = useState(false);
  const exhausted = useRef(false);

  useSocketEvent('message:deleted', ({ conversationId: cid, messageId }) => {
    if (!conversationId || String(cid) !== String(conversationId)) return;
    const id = String(messageId);
    removed.current.add(id);
    if (id === selected) navigation.goBack();
    else setPhotos(list => list.filter(p => p.id !== id));
  });

  useEffect(() => {
    if (!conversationId) return;
    let alive = true;
    api('/conversations/' + conversationId + '/media').then(({ messages }) => {
      if (!alive) return;
      exhausted.current = messages.length < 60;
      setPhotos(list => mergePhotos(list, messages, conversationId).filter(p => !removed.current.has(p.id)));
    }).catch(() => {}).finally(() => { if (alive) setRecentLoaded(true); });
    return () => { alive = false; };
  }, [conversationId]);

  // The shared-media endpoint only returns the latest 60 attachments.
  const oldest = photos[0];
  const nearStart = index >= 0 && index <= 1;
  useEffect(() => {
    if (!recentLoaded || !nearStart || !oldest?.createdAt || exhausted.current) return;
    let alive = true;
    async function older() {
      let cursor = oldest;
      while (alive) {
        const query = '?limit=100&before=' + encodeURIComponent(cursor.createdAt) + '&beforeId=' + cursor.id;
        const { messages, hasMore } = await api('/conversations/' + conversationId + '/messages' + query);
        if (!alive) return;
        const last = messages[messages.length - 1];
        exhausted.current = !hasMore || !last || last._id === cursor.id;
        const extra = messages.filter(m => !removed.current.has(String(m._id)));
        if (mergePhotos([], extra, conversationId).length) {
          setPhotos(list => mergePhotos(list, extra, conversationId));
          return;
        }
        if (exhausted.current) return;
        cursor = { id:last._id, createdAt:last.createdAt };
      }
    }
    older().catch(() => {});
    return () => { alive = false; };
  }, [nearStart, oldest?.id, conversationId, recentLoaded]);

  if (selected && index < 0) return null;
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {type === 'video' ? (
        <VideoPlayer url={url} />
      ) : index >= 0 ? (
        <PhotoStrip photos={photos} index={index} select={id => {
          if (removed.current.has(id)) return false;
          setSelected(id);
          return true;
        }} />
      ) : (
        <ZoomPhoto key={url} uri={url} />
      )}
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.top} pointerEvents="box-none">
        <RoundButton icon="close" onPress={() => navigation.goBack()} size={42} accessibilityLabel="Close" />
        {photos.length > 1 && <Text style={styles.count}>{index + 1} / {photos.length}</Text>}
        {type === 'image' && url && !viewOnce && (
          <RoundButton icon="download-outline" onPress={() => savePhoto(url)} size={42} accessibilityLabel="Save photo" />
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  count: { alignSelf:'center', color:'#fff', backgroundColor:'#18191ec9', fontSize:14,
    fontWeight:'600', paddingVertical:6, paddingHorizontal:13, borderRadius:16 },
  top: {
    position: 'absolute',
    top: 16,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
