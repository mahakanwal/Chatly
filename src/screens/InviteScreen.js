import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { api } from '../api/client';
import { useSocketEvent } from '../context/SocketContext';
import { createThemeStyles } from '../context/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ScreenHeader';
import PrimaryButton from '../components/PrimaryButton';
import { parseInvite } from '../utils/links';

export default function InviteScreen({route,navigation}) {
  const {type,id,code} = route.params || {};
  const {colors} = useStyles();
  const [input,setInput] = useState(code || '');
  const [info,setInfo] = useState(null);
  const [requests,setRequests] = useState([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const path = '/invites/group/'+id;
  const load = useCallback(async () => {
    setError('');
    try {
      if (id) {
        setInfo(await api('/invites/for/'+type+'/'+id));
        if (type === 'group') setRequests((await api(path+'/requests')).requests);
      } else if (code) setInfo((await api('/invites/'+code)).invite);
    } catch (err) { setError(err.message); }
  },[type,id,code,path]);
  useFocusEffect(useCallback(()=>{load();},[load]));
  useSocketEvent('group:join-request', e=>{if(e.conversationId===id)load();});
  const run = async fn => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await fn(); } catch(err) { setError(err.message); }
    finally { setBusy(false); }
  };
  function join() {
    run(async()=>{
      const result=await api('/invites/'+code+'/join',{method:'POST'});
      if (result.pending) {
        setInfo({...info,isPending:true});
        Alert.alert('Request sent','A group admin needs to approve your request.');
      } else if(result.type==='group') navigation.replace('Chat',{conversationId:result.id});
      else if(result.type==='channel') navigation.replace('ChannelDetail',{channelId:result.id});
      else navigation.replace('CommunityDetail',{communityId:result.id});
    });
  }
  const title={color:colors.text,fontSize:18,fontWeight:'700'};
  const sub={color:colors.textSecondary,fontSize:14,lineHeight:20};
  return <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
    <ScreenHeader title={id?'Invite link':'Open invite'} onBack={()=>navigation.goBack()} />
    <ScrollView contentContainerStyle={{padding:18,gap:14}} keyboardShouldPersistTaps="handled">
      {error ? <Text style={{color:colors.danger}}>{error}</Text>:null}
      {!id && !code && <>
        <Text style={title}>Join a group or follow a channel</Text>
        <TextInput placeholder="Paste link or invite code" placeholderTextColor={colors.textMuted}
          autoCapitalize="none" autoCorrect={false} style={{padding:16,color:colors.text,backgroundColor:colors.input,borderRadius:16}}
          value={input} onChangeText={setInput}/>
        <PrimaryButton title="Preview invite" onPress={()=>{
          const value=parseInvite(input);
          if(value)navigation.replace('Invite',{code:value});
          else setError('Enter a valid Chatly invite link or code.');
        }}/>
      </>}
      {!id && info && <>
        <Text style={title}>{info.name}</Text>
        <Text style={sub}>{info.type} · {info.memberCount} {info.type==='channel'?'followers':'members'}</Text>
        {info.description ? <Text style={sub}>{info.description}</Text>:null}
        <PrimaryButton title={info.isMember?'Open':info.requiresApproval && info.isPending?'Approval pending':info.type==='channel'?'Follow channel':info.requiresApproval?'Request to join':'Join'}
          disabled={!!info.requiresApproval && !!info.isPending && !info.isMember} loading={busy} onPress={join}/>
      </>}
      {id && info && <>
        <Text style={title}>{type==='group'?'Invite students':'Share channel'}</Text>
        <View style={{flexDirection:'row',alignItems:'center',gap:12,padding:16,borderRadius:16,backgroundColor:colors.surface}}>
          <Ionicons name="link-outline" color={colors.accent} size={23}/>
          <Text selectable style={{...sub,flex:1,color:colors.accent}}>{info.link}</Text>
        </View>
        <PrimaryButton title="Share link" onPress={()=>run(()=>Share.share({message:info.link}))}/>
        <PrimaryButton title="Copy link" variant="secondary" onPress={()=>run(async()=>{
          await Clipboard.setStringAsync(info.link); Alert.alert('Link copied');
        })}/>
        {type==='group' && <>
          <View style={{flexDirection:'row',alignItems:'center',gap:12,backgroundColor:colors.surface,borderRadius:16,padding:16}}>
            <View style={{flex:1,gap:6}}>
              <Text style={title}>Approve new members</Text>
              <Text style={sub}>{info.joinApproval?'Admins review each request.':'Anyone with this link can join directly.'}</Text>
            </View>
            <Switch value={info.joinApproval} disabled={busy} onValueChange={required=>run(async()=>{
              await api(path+'/approval',{method:'PUT',body:{required}});await load();
            })}/>
          </View>
          <Text style={title}>Join requests ({requests.length})</Text>
          {requests.map(({user})=><View key={user._id} style={{flexDirection:'row',alignItems:'center',gap:12}}>
            <Text style={{...sub,flex:1}}>{user.name} {user.username ? '@'+user.username:''}</Text>
            {['approve','reject'].map(action=><Pressable key={action} disabled={busy} style={{paddingVertical:12}}
              onPress={()=>run(async()=>{await api(path+'/requests/'+user._id+'/'+action,{method:'POST'});await load();})}>
              <Text style={{color:action==='approve'?colors.accent:colors.textSecondary,fontWeight:'700'}}>{action==='approve'?'Approve':'Reject'}</Text>
            </Pressable>)}
          </View>)}
        </>}
      </>}
    </ScrollView>
  </SafeAreaView>;
}
const useStyles=createThemeStyles(()=>({}));
