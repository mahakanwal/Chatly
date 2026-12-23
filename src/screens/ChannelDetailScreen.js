import { useSocketEvent } from '../context/SocketContext';
import { linkParts } from '../utils/links';
import { systemType } from '../systemType';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { api, uploadFile } from '../api/client';
import { useAuth } from '../context/AuthContext';
import RoundButton from '../components/RoundButton';
import ScreenHeader from '../components/ScreenHeader';
import Avatar from '../components/Avatar';
import PrimaryButton from '../components/PrimaryButton';
import { REACTIONS, groupReactions } from '../components/ReactionSheet';
import { pickFromLibrary } from '../utils/pickers';
import { formatAgo } from '../utils/format';

/** One channel: broadcast posts, followers react. Only admins can post. */
export default function ChannelDetailScreen({ route, navigation }) {
  const { colors, raised, styles } = useStyles();
  const { channelId, scope = 'channel', status = false } = route.params;
  const isCommunity = scope === 'community';
  const isChannel = scope === 'channel';
  const title = status ? 'Status · 24 hours' : isCommunity ? 'Announcements' : 'Channel';
  const path = '/channels/'+channelId+'/posts?scope='+scope+'&status='+status;
  const { user } = useAuth();
  const [channel, setChannel] = useState(route.params.channel || null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState(null);
  const [posting, setPosting] = useState(false);

  const load = useCallback(async () => {
    try {
      const c = await api('/'+(isCommunity?'communities':isChannel?'channels':'conversations')+'/'+channelId);
      setChannel(c.channel || c.community || { ...c.conversation, name:c.conversation.peer.name });
      const p = await api(path);
      setPosts(p.posts || []);
    } catch (err) {
      if ([403,404].includes(err.status)) navigation.goBack();
      else Alert.alert('Could not load posts',err.message);
    } finally {
      setLoading(false);
    }
  }, [channelId, navigation,path]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useSocketEvent('feed:new', e=>{
    if(e.feedId===channelId && navigation.isFocused() && e.sender!==user._id) load();
  });
  React.useEffect(()=>{
    if(!status)return;
    const timer=setInterval(()=>setPosts(old=>old.filter(p=>Date.parse(p.expiresAt)>Date.now())),10000);
    return ()=>clearInterval(timer);
  },[status]);
  const seen = React.useRef(new Set());
  const visibility = React.useRef({ viewAreaCoveragePercentThreshold:50, minimumViewTime:600 });
  const visiblePosts = React.useRef(({viewableItems})=>{
    if (!navigation.isFocused() || AppState.currentState!=='active') return;
    for (const {item:p} of viewableItems) {
      if(p.seen || p.author?._id===user._id || seen.current.has(p._id))continue;
      seen.current.add(p._id);
      api('/channels/posts/'+p._id+'/seen',{method:'POST'}).catch(()=>seen.current.delete(p._id));
    }
  });
  async function reply(p) {
    try {
      const {conversation}=await api('/conversations',{method:'POST',body:{userId:channel.owner._id}});
      navigation.navigate('Chat',{conversation,conversationId:conversation._id,
        privateReply:{source:channel.name, text:p.text || p.type, postId:p._id}});
    } catch(err){Alert.alert('Cannot open private chat',err.message);}
  }

  const toggleFollow = async () => {
    try {
      const { channel: ch } = await api(`/channels/${channelId}/follow`, { method: 'POST' });
      setChannel(ch);
    } catch (err) {
      Alert.alert('Could not update', err.message);
    }
  };

  const post = async () => {
    if (!text.trim() && !photo) return;
    setPosting(true);
    try {
      let media = null;
      if (photo) {
        const up = await uploadFile('/media/upload', photo);
        media = up.media;
      }
      const type = photo ? (photo.kind === 'video' ? 'video' : 'image') : 'text';
      const { post: created } = await api(path, {
        method: 'POST',
        body: { type, text: text.trim(), media },
      });
      setPosts(prev => [created,...prev.filter(p=>p._id!==created._id)]);
      setText('');
      setPhoto(null);
    } catch (err) {
      Alert.alert('Could not post', err.message);
    } finally {
      setPosting(false);
    }
  };

  const react = async (postId, emoji) => {
    try {
      const { reactions } = await api(`/channels/posts/${postId}/react`, { method: 'POST', body: { emoji } });
      setPosts((prev) =>
        prev.map((p) =>
          String(p._id) === String(postId)
            ? { ...p, reactions, myReaction: reactions.find((r) => String(r.user) === String(user._id))?.emoji || null }
            : p
        )
      );
    } catch (err) {
      Alert.alert('Could not react', err.message);
    }
  };

  const deletePost = (postId) =>
    Alert.alert('Delete this post?', 'It will be removed for all followers.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api(`/channels/posts/${postId}`, { method: 'DELETE' });
            setPosts((prev) => prev.filter((p) => String(p._id) !== String(postId)));
          } catch (err) {
            Alert.alert('Could not delete', err.message);
          }
        },
      },
    ]);

  const deleteChannel = () =>
    Alert.alert(`Delete "${channel?.name}"?`, 'All posts will be removed. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api(`/channels/${channelId}`, { method: 'DELETE' });
            navigation.navigate('Main');
          } catch (err) {
            Alert.alert('Could not delete', err.message);
          }
        },
      },
    ]);

  const changeAvatar = async () => {
    const file = await pickFromLibrary({ allowVideo: false, square: true });
    if (!file) return;
    try {
      const { channel: ch } = await uploadFile(`/channels/${channelId}/avatar`, file);
      setChannel(ch);
    } catch (err) {
      Alert.alert('Could not update photo', err.message);
    }
  };

  if (!channel) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScreenHeader title={title} onBack={() => navigation.goBack()} />
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title={title} onBack={() => navigation.goBack()} right={isChannel && !status ? (
        <View style={{ flexDirection:'row', gap:6 }}>
          <RoundButton icon="aperture-outline" size={40} accessibilityLabel="Channel status"
            onPress={()=>navigation.push('ChannelDetail',{channelId,status:true})} />
          <RoundButton icon="share-social-outline" size={40} accessibilityLabel="Share channel link"
            onPress={()=>navigation.navigate('Invite',{id:channelId,type:'channel'})} />
        </View>
      ) : null} />
      <View style={styles.identity}>
        <Pressable onPress={isChannel && channel.isAdmin ? changeAvatar : undefined}>
          <Avatar uri={channel.avatar} name={channel.name} size={46}/>
        </Pressable>
        <View style={{flex:1}}>
          <Text numberOfLines={1} style={styles.author}>{channel.name}</Text>
          <Text numberOfLines={1} style={styles.sub}>{isChannel ? channel.followerCount+' followers' : 'Only admins can post'}</Text>
        </View>
        {isChannel && !status && !channel.isOwner && (
          <Pressable accessibilityRole="button" onPress={toggleFollow} style={styles.followAction}>
            <Text style={{color:colors.accent,fontWeight:'600'}}>{channel.isFollowing?'Following':'Follow'}</Text>
          </Pressable>
        )}
      </View>
      {!status && !!channel.description && <Text numberOfLines={2} style={[styles.desc,{marginHorizontal:16}]}>{channel.description}</Text>}
      {channel.isAdmin ? (
        <View style={[styles.composer, raised]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={status?'Share a status for 24 hours…':'Write an announcement…'}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            multiline
            maxLength={4000}
          />
          {photo ? <Text style={styles.photoName}>Photo attached: {photo.name || 'photo'}</Text> : null}
          <View style={styles.composerRow}>
            <Pressable
              onPress={async () => setPhoto((await pickFromLibrary()) || photo)}
              style={styles.attachBtn}
              accessibilityLabel="Attach photo"
            >
              <Ionicons name="images" size={22} color={colors.accent} />
            </Pressable>
            {photo ? (
              <Pressable onPress={() => setPhoto(null)} style={styles.attachBtn} accessibilityLabel="Remove photo">
                <Ionicons name="close-circle" size={22} color={colors.textMuted} />
              </Pressable>
            ) : null}
            <Pressable onPress={post} disabled={posting || (!text.trim() && !photo)} style={[styles.postBtn, (!text.trim() && !photo) && { opacity: 0.5 }]}>
              <Text style={styles.postBtnText}>{posting ? 'Posting...' : 'Post'}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={posts}
          viewabilityConfig={visibility.current}
          onViewableItemsChanged={visiblePosts.current}
          keyExtractor={(p) => String(p._id)}
          contentContainerStyle={{ paddingBottom: 24 }}
          ListEmptyComponent={<Text style={styles.emptyText}>No posts yet. {channel.isAdmin ? 'Be the first to broadcast.' : ''}</Text>}
          renderItem={({ item: p }) => {
            const grouped = groupReactions(p.reactions, user._id);
            const canDelete = channel.isAdmin || String(p.author?._id) === String(user._id);
            return (
              <View style={[styles.post, raised]}>
                <View style={styles.postHead}>
                  <Avatar uri={p.author?.avatar} name={p.author?.name} size={40} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.author}>{p.author?.name || 'Admin'}</Text>
                    <Text style={styles.time}>{formatAgo(p.createdAt)}</Text>
                  </View>
                  {canDelete ? (
                    <Pressable onPress={() => deletePost(p._id)} hitSlop={8} accessibilityLabel="Delete post">
                      <Ionicons name="trash-outline" size={19} color={colors.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
                {p.media?.url ? (
                  <Pressable onPress={()=>navigation.navigate('MediaViewer',{url:p.media.url,type:p.type})}>
                    <Image source={{uri:p.media.thumbnail||p.media.url}} style={styles.postImage} contentFit="cover" cachePolicy="memory-disk"/>
                    {p.type==='video' && <Ionicons name="play-circle" size={48} color="white" style={{position:'absolute',top:'40%',left:'43%'}}/>}
                  </Pressable>
                ) : null}
                {p.text ? <Text style={styles.postText}>{linkParts(p.text).map((part,i)=>i%2 ?
                  <Text key={i} accessibilityRole="link" style={{color:colors.accent,textDecorationLine:'underline'}}
                    onPress={()=>Linking.openURL(/^www\./i.test(part)?'https://'+part:part).catch(()=>Alert.alert('Cannot open link'))}>{part}</Text> : part)}</Text> : null}
                <View style={{flexDirection:'row',gap:14,flexWrap:'wrap'}}>
                  {channel.isAdmin && <Pressable style={{paddingVertical:10}} onPress={()=>navigation.navigate('PostViewers',{postId:p._id})}>
                    <Text style={{color:colors.textSecondary}}>ⓘ  Seen by</Text>
                  </Pressable>}
                  {channel.owner?._id && channel.owner._id!==user._id && <Pressable style={{paddingVertical:10}} onPress={()=>reply(p)}>
                    <Text style={{color:colors.accent}}>Reply privately to owner</Text>
                  </Pressable>}
                  {status && <Text style={styles.time}>Expires {new Date(p.expiresAt).toLocaleString()}</Text>}
                </View>
                <View style={styles.reactRow}>
                  {REACTIONS.slice(0, 6).map((e) => {
                    const count = (p.reactions || []).filter((r) => r.emoji === e).length;
                    const mine = p.myReaction === e;
                    return (
                      <Pressable key={e} onPress={() => react(p._id, e)} style={[styles.reactBtn, mine && styles.reactBtnMine]}>
                        <Text style={styles.reactEmoji}>{e}</Text>
                        {count ? <Text style={styles.reactCount}>{count}</Text> : null}
                      </Pressable>
                    );
                  })}
                  {grouped.length ? (
                    <Text style={styles.reactSummary}>{grouped.map((g) => `${g.emoji}${g.count > 1 ? g.count : ''}`).join(' ')}</Text>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}
      {isChannel && !status && channel.isOwner ? <PrimaryButton title="Delete channel" variant="danger" onPress={deleteChannel} style={{ marginHorizontal: 16, marginBottom: 16 }} /> : null}
    </SafeAreaView>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  top: { alignItems: 'center', paddingVertical: 16, paddingHorizontal: 24 },
  iconBox: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, fontSize: 21, ...systemType.bold, marginTop: 12, textAlign: 'center' },
  sub: { color: colors.textSecondary, fontSize: 13, marginTop: 4 },
  desc: { color: colors.textSecondary, fontSize: 14, marginTop: 8, textAlign: 'center', lineHeight: 20 },
  identity: {flexDirection:'row', alignItems:'center', paddingHorizontal:16, paddingVertical:10, gap:10},
  followAction: {padding:11, borderRadius:14, backgroundColor:colors.accentSoft},
  followBtn: { marginTop: 12, paddingHorizontal: 20, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.accentFill },
  followBtnOn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  followText: { color: '#FFFFFF', fontSize: 14, ...systemType.bold },
  followTextOn: { color: colors.textSecondary },
  composer: { backgroundColor: colors.surface, marginHorizontal: 16, marginBottom: 12, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: colors.border },
  input: { color: colors.text, fontSize: 15, minHeight: 44, textAlignVertical: 'top' },
  photoName: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  composerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  attachBtn: { padding: 6, marginRight: 6 },
  postBtn: { marginLeft: 'auto', backgroundColor: colors.accentFill, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 9 },
  postBtnText: { color: '#FFFFFF', ...systemType.bold, fontSize: 14 },
  post: { backgroundColor: colors.surface, marginHorizontal: 16, marginBottom: 12, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.border },
  postHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  author: { color: colors.text, fontSize: 15, ...systemType.bold },
  time: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  postImage: { width: '100%', height: 220, borderRadius: 12, marginBottom: 10, backgroundColor: colors.input },
  postText: { color: colors.text, fontSize: 15, lineHeight: 21 },
  reactRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, flexWrap: 'wrap' },
  reactBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, marginRight: 6, backgroundColor: colors.input, borderWidth: 1, borderColor: colors.border },
  reactBtnMine: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  reactEmoji: { fontSize: 17 },
  reactCount: { color: colors.textSecondary, fontSize: 12, ...systemType.bold, marginLeft: 3 },
  reactSummary: { color: colors.textMuted, fontSize: 13, marginLeft: 4 },
  emptyText: { color: colors.textMuted, fontSize: 14, textAlign: 'center', marginTop: 24, marginHorizontal: 32, lineHeight: 20 },
}));
