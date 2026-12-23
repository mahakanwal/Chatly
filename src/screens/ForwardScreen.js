import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {MaterialCommunityIcons as Icon} from '@expo/vector-icons';
import {api} from '../api/client';
import {useAuth} from '../context/AuthContext';
import {createThemeStyles} from '../context/ThemeContext';
import {eligible, forwardBatch} from '../utils/forward';
import {makeClientId} from '../utils/format';
import Avatar from '../components/Avatar';
import ScreenHeader from '../components/ScreenHeader';
import PrimaryButton from '../components/PrimaryButton';

const nameOf = row => row.peer.name || row.peer.username || row.peer.phone || 'Chat';

export default function ForwardScreen({route,navigation}) {
  const {user} = useAuth();
  const {colors,styles} = useStyles();
  const [chats,setChats] = useState(null);
  const [people,setPeople] = useState([]);
  const [query,setQuery] = useState('');
  const [selected,setSelected] = useState([]);
  const [error,setError] = useState('');
  const [progress,setProgress] = useState(null);
  const busy = progress !== null;
  const sending = useRef(false);
  const search = query.trim().toLowerCase().replace(/^@/,'');
  const {conversationId,messageId,messageIds,preview} = route.params;
  const sources = (messageIds || [messageId]).map(id=>({conversationId,messageId:id}));
  const attempts = useRef(new Map());

  useEffect(()=>{
    let active=true;
    api('/conversations',{timeout:15000}).then(({conversations})=>{
      if(active) setChats(conversations);
    }).catch(err=>{if(active){setError(err.message);setChats([]);}});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{
    setPeople([]);
    if(search.length<2) return;
    let active=true;
    const timer=setTimeout(async()=>{
      try {
        const result=await api('/users/search?q='+encodeURIComponent(search),{timeout:10000});
        if(active) setPeople(result.users);
      } catch { /* Local conversations remain searchable. */ }
    },350);
    return ()=>{active=false;clearTimeout(timer);};
  },[search]);

  const existing=new Set((chats || []).map(c=>c.peer?._id));
  const results=(chats || []).filter(eligible).filter(c=>
    [nameOf(c),c.peer.username,c.peer.phone,c.peer.email].some(s=>s?.toLowerCase().includes(search)));
  for(const peer of people) {
    if(!existing.has(peer._id) && peer._id!==user._id && eligible({peer}) &&
      !user.blocked?.includes(peer._id)) results.push({peer});
  }
  const picked=new Map(selected.map(row=>[row.peer._id,row]));
  function toggle(row) {
    if(sending.current) return;
    const id=row.peer._id;
    if(!attempts.current.has(id)) attempts.current.set(id,{clientId:makeClientId()});
    const attempt = attempts.current.get(id);
    setSelected(prev=>prev.some(c=>c.peer._id===id)
      ? prev.filter(c=>c.peer._id!==id) : [...prev,{...row,...attempt}]);
  }
  async function send() {
    if(sending.current || !selected.length) return;
    sending.current=true;
    setProgress(0);
    setError('');
    try {
      const failed=await forwardBatch(api,sources,selected,user._id,setProgress);
      if(failed.length) {
        for(const row of failed) attempts.current.set(row.peer._id,{clientId:row.clientId,next:row.next});
        setSelected(failed);
        setQuery('');
        setError((selected.length-failed.length)+' chats completed. '+failed.length+' left selected for retry. '+failed[0].error);
      } else if(navigation.isFocused()) {
        navigation.goBack();
      }
    } catch(err) {setError(err.message);}
    finally {sending.current=false;setProgress(null);}
  }

  return <SafeAreaView style={styles.safe}>
    <ScreenHeader title="Forward to" onBack={()=>navigation.goBack()}/>
    <View style={styles.preview}>
      <Icon name="share-outline" color={colors.accent} size={22}/>
      <Text numberOfLines={2} style={styles.sub}>{preview}</Text>
    </View>
    <TextInput style={styles.input} value={query} onChangeText={setQuery} autoCapitalize="none"
      placeholder="Search chats, groups or usernames" placeholderTextColor={colors.textMuted} editable={!busy}/>
    {!!selected.length && <ScrollView horizontal style={{flexGrow:0,flexShrink:0}}
      contentContainerStyle={{gap:8,paddingHorizontal:16,paddingBottom:10}} showsHorizontalScrollIndicator={false}>
      {selected.map(row=><Pressable key={row.peer._id} style={styles.chip} onPress={()=>toggle(row)}
        accessibilityLabel={'Remove '+nameOf(row)} accessibilityRole="button" disabled={busy}>
        <Text numberOfLines={1} style={{color:colors.text,maxWidth:130}}>{nameOf(row)}</Text>
        <Icon name="close" size={16} color={colors.textSecondary}/>
      </Pressable>)}
    </ScrollView>}
    {!!error && <Text style={{color:colors.danger,marginHorizontal:16,marginBottom:8}}>{error}</Text>}
    {!chats ? <ActivityIndicator color={colors.accent}/> :
      <FlatList data={results} keyboardShouldPersistTaps="handled" keyExtractor={row=>row.peer._id}
        ListEmptyComponent={<Text style={{color:colors.textMuted,padding:20}}>No matching chats. Try a username.</Text>}
        renderItem={({item})=>{
          const checked=picked.has(item.peer._id);
          return <Pressable onPress={()=>toggle(item)} disabled={busy} accessibilityRole="checkbox"
            accessibilityState={{checked}} style={[styles.row,checked && {backgroundColor:colors.accentSoft}]}>
            <Avatar name={nameOf(item)} uri={item.peer.avatar} isGroup={item.isGroup} size={46}/>
            <View style={{flex:1}}>
              <Text numberOfLines={1} style={styles.name}>{nameOf(item)}</Text>
              {(item.isGroup || !!item.peer.username) && <Text numberOfLines={1} style={styles.sub}>
                {item.isGroup?'Group':'@'+item.peer.username}</Text>}
            </View>
            <Icon name={checked?'check-circle':'circle-outline'} size={24} color={checked?colors.accent:colors.textMuted}/>
          </Pressable>;
        }}/>}
    <PrimaryButton disabled={busy || !selected.length} style={{margin:14}} onPress={send}
      title={busy?'Sending to chat '+progress+' / '+selected.length:selected.length?'Forward to '+selected.length+(selected.length===1?' chat':' chats'):'Select recipients'}/>
  </SafeAreaView>;
}
const useStyles=createThemeStyles(({colors})=>({
  safe:{flex:1,backgroundColor:colors.bg},
  preview:{flexDirection:'row',gap:10,alignItems:'center',marginHorizontal:18,marginBottom:12},
  sub:{color:colors.textSecondary,fontSize:13,lineHeight:19,flexShrink:1},
  input:{backgroundColor:colors.input,color:colors.text,marginHorizontal:16,paddingHorizontal:14,minHeight:46,borderRadius:14,marginBottom:12},
  chip:{flexDirection:'row',alignItems:'center',backgroundColor:colors.raised,gap:6,borderRadius:18,paddingHorizontal:12,minHeight:36},
  row:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:16,paddingVertical:9},
  name:{color:colors.text,fontSize:16,fontWeight:'600'},
}));
