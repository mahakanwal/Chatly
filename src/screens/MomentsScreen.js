import { systemType } from '../systemType';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useMoments } from '../context/MomentsContext';
import { Image } from 'expo-image';
import MomentRing from '../components/MomentRing';
import ActionSheet from '../components/ActionSheet';
import { captureFromCamera, pickPhotos, pickVideo } from '../utils/pickers';
import { formatAgo } from '../utils/format';

const MAX_VIDEO_SECONDS = 60;

/** Moments: photo, video and text updates that disappear after 24 hours. */
export default function MomentsScreen({ navigation }) {
  const { colors, raised, styles } = useStyles();
  const { user } = useAuth();
  const { mine, feed, loading, error, load } = useMoments();
  const [refreshing, setRefreshing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openComposerWithFile = (file) => {
    if (!file) return;
    if (file.kind === 'video' && file.duration && file.duration > MAX_VIDEO_SECONDS) {
      Alert.alert('Video too long', `Moments can be up to ${MAX_VIDEO_SECONDS} seconds. Choose a shorter video.`);
      return;
    }
    if (!Array.isArray(file) && file.kind !== 'image' && file.kind !== 'video') return;
    navigation.navigate('MomentComposer', { file });
  };

  const chooseMedia = async picker => {
    try { openComposerWithFile(await picker()); }
    catch (err) { Alert.alert('Could not open media', err.message); }
  };
  const addOptions = [
    { label: 'Write a text moment', icon: 'create', onPress: () => navigation.navigate('MomentComposer', { mode: 'text' }) },
    { label: 'Photos · up to 10', icon: 'images', onPress: () => chooseMedia(pickPhotos) },
    { label: 'Camera', icon: 'camera', onPress: () => chooseMedia(captureFromCamera) },
    { label: 'Video from gallery', icon: 'videocam', onPress: () => chooseMedia(pickVideo) },
  ];

  const openViewer = (groups, index) => navigation.navigate('MomentViewer', { groups, index });
  const openMine = () => {
    if (!mine.length) return setAddOpen(true);
    return openViewer([{ user, moments: mine }], 0);
  };

  const recent = feed.filter((g) => !g.allSeen);
  const viewed = feed.filter((g) => g.allSeen);
  const totalViews = mine.reduce((sum, m) => sum + (m.viewCount || 0), 0);

  const renderRow = (group, list) => {
    const latest = group.moments[group.moments.length - 1];
    return (
      <Pressable
        key={String(group.user._id)}
        onPress={() => openViewer(list, list.indexOf(group))}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: 'rgba(255,255,255,0.04)' }]}
        accessibilityRole="button"
        accessibilityLabel={`View moments from ${group.user.name}`}
      >
        <MomentRing uri={group.user.avatar} name={group.user.name} size={54} state={group.allSeen ? 'seen' : 'unseen'} />
        <View style={styles.rowBody}>
          <Text style={styles.name} numberOfLines={1}>
            {group.user.name || group.user.phone}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {formatAgo(latest.createdAt)}
            {group.moments.length > 1 ? `  ·  ${group.moments.length} moments` : ''}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Moments</Text>
        <View style={styles.pill}>
          <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.small}>24 hours</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: 24 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load().finally(() => setRefreshing(false));
              }}
              tintColor={colors.accent}
              colors={[colors.accent]}
              progressBackgroundColor={colors.raised}
            />
          }
        >
          {error && feed.length > 0 ? <Pressable onPress={load} style={{padding:16}}>
            <Text style={{color: colors.danger}}>Could not refresh. Tap to retry</Text>
          </Pressable> : null}
          <View style={[styles.myCard, raised]}>
            <View style={styles.topRow}>
              <Pressable onPress={openMine} style={styles.myRow} accessibilityRole="button" accessibilityLabel="My moment">
                <View>
                  <MomentRing uri={user.avatar} name={user.name} size={56} state={mine.length ? 'seen' : 'none'} />
                  {!mine.length ? (
                    <View style={styles.plusBadge}>
                      <Ionicons name="add" size={16} color="#FFFFFF" />
                    </View>
                  ) : null}
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.name}>My moment</Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {mine.length
                      ? `${formatAgo(mine[mine.length - 1].createdAt)}  ·  ${totalViews} view${totalViews === 1 ? '' : 's'}`
                      : 'Share your first update'}
                  </Text>
                </View>
              </Pressable>
              {mine.length > 0 && <View style={styles.pill}>
                <Ionicons name="heart" size={16} color={colors.accent} />
                <Text style={styles.small}>{mine.reduce((n, m) => n + (m.likeCount || 0), 0)}</Text>
              </View>}
            </View>
            <View style={styles.actions}>
              {['Text', 'Photos', 'Camera', 'Video'].map((title, index) => (
                <Pressable key={title} onPress={addOptions[index].onPress} accessibilityRole="button"
                  style={({ pressed }) => [styles.action, pressed && { opacity: 0.65 }]}>
                  <Ionicons name={['create-outline', 'images-outline', 'camera-outline', 'videocam-outline'][index]} color={colors.accent} size={21} />
                  <Text style={styles.small}>{title}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {recent.length > 0 && <>
            <Text style={styles.section}>New updates ({recent.length})</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
              {recent.map((group, index) => {
                const unseen = group.moments.filter(m => !m.seen);
                const first = unseen[0] || group.moments[0];
                const uri = first.type === 'image' ? first.media?.url : first.media?.thumbnail;
                return (
                  <Pressable key={group.user._id} onPress={() => openViewer(recent, index)}
                    accessibilityRole="button" accessibilityLabel={'View moments from ' + group.user.name}
                    style={[styles.story, { backgroundColor: first.bgColor || '#214559' }]}>
                    {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                    <View style={styles.storyTop}>
                      <MomentRing uri={group.user.avatar} name={group.user.name} size={32} state="unseen" />
                      <View style={styles.count}><Text style={styles.storyName}>{unseen.length}</Text></View>
                    </View>
                    {first.type === 'text' ? <Text style={styles.excerpt} numberOfLines={4}>{first.text}</Text>
                      : first.type === 'video' ? <Ionicons name="play-circle" color="white" size={34} /> : null}
                    <View style={styles.storyFooter}>
                      <Text style={styles.storyName} numberOfLines={1}>{group.user.name || group.user.phone}</Text>
                      <Text style={styles.storyTime}>{formatAgo(first.createdAt)}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>}

          {viewed.length ? <Text style={styles.section}>Viewed</Text> : null}
          {viewed.map((g) => renderRow(g, viewed))}

          {!feed.length ? (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Ionicons name={error ? 'cloud-offline-outline' : 'aperture-outline'} size={34} color={colors.accent} />
              </View>
              <Text style={styles.emptyTitle}>{error ? 'Could not load moments' : 'No updates from friends yet'}</Text>
              <Text style={styles.emptyText}>
                {error || 'Moments from people you chat with show up here. They disappear after 24 hours.'}
              </Text>
              {error ? <Pressable onPress={load} style={styles.pill}><Text style={styles.small}>Try again</Text></Pressable> : null}
            </View>
          ) : null}
        </ScrollView>
      )}

      <ActionSheet visible={addOpen} title="New moment" options={addOptions} onClose={() => setAddOpen(false)} />
    </SafeAreaView>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 14, minHeight:64, justifyContent:"center" },
  title: { flex: 1, color: colors.text, fontSize: 28, letterSpacing:-0.7, ...systemType.bold },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 20, backgroundColor: colors.input },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  actions: { marginTop: 15, flexDirection: 'row', gap: 8 },
  action: { flex: 1, alignItems: 'center', backgroundColor: colors.input, borderRadius: 14, paddingVertical: 12, gap: 6 },
  small: { fontSize: 13, color: colors.textSecondary, ...systemType.semibold },
  strip: { paddingHorizontal: 16, gap: 12, paddingVertical: 6 },
  story: { width: 150, height: 220, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'space-between' },
  storyTop: { flexDirection: 'row', width: '100%', justifyContent: 'space-between', padding: 10, alignItems: 'center' },
  count: { backgroundColor: '#0007', borderRadius: 15, paddingVertical: 4, paddingHorizontal: 9 },
  excerpt: { fontSize: 16, lineHeight: 20, color: 'white', textAlign: 'center', paddingHorizontal: 10, ...systemType.semibold },
  storyFooter: { width: '100%', padding: 12, backgroundColor: '#0007' },
  storyName: { color: 'white', fontSize: 14, ...systemType.bold },
  storyTime: { color: '#FFFFFFCC', fontSize: 12, marginTop: 3 },
  myCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  myRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  plusBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accentFill,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  section: {
    color: colors.textMuted,
    fontSize: 13,
    ...systemType.semibold,
    letterSpacing: 0.2,
    marginHorizontal: 20,
    marginTop: 14,
    marginBottom: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  rowBody: { flex: 1, marginLeft: 14 },
  name: { color: colors.text, fontSize: 16, ...systemType.bold },
  sub: { color: colors.textMuted, fontSize: 13, marginTop: 3 },
  empty: { alignItems: 'center', paddingTop: 40, paddingHorizontal: 32 },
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
