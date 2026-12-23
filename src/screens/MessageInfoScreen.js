import React, {useCallback, useRef, useState} from 'react';
import {ActivityIndicator, AppState, SectionList, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {useFocusEffect} from '@react-navigation/native';
import ScreenHeader from '../components/ScreenHeader';
import Avatar from '../components/Avatar';
import {api} from '../api/client';
import {useSocketEvent} from '../context/SocketContext';
import {createThemeStyles} from '../context/ThemeContext';

const format = value => new Date(value).toLocaleString(undefined,{
  day:'numeric', month:'short', year:'numeric', hour:'numeric', minute:'2-digit', hour12:true,
});

export default function MessageInfoScreen({route,navigation}) {
  const {conversationId,messageId} = route.params;
  const {colors} = useStyles();
  const [info,setInfo] = useState(null);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(false);
  const sequence = useRef(0);
  const load = useCallback(async ()=>{
    const current = ++sequence.current;
    setLoading(true);
    try {
      const result = await api('/messages/'+messageId+'/info?conversationId='+conversationId);
      if (sequence.current===current) {
        setInfo(result);
        setError('');
      }
    } catch(err) {
      if (sequence.current===current) {
        setInfo(null);
        setError(err.message);
      }
    } finally {
      if (sequence.current===current) setLoading(false);
    }
  },[messageId,conversationId]);
  useFocusEffect(useCallback(()=>{
    load();
    const sub=AppState.addEventListener('change',state=>{if(state==='active') load();});
    return ()=>{sequence.current++; sub.remove();};
  },[load]));
  React.useEffect(()=>{
    if (!info?.expiresAt) return;
    const timer=setInterval(()=>{
      if(Date.parse(info.expiresAt)<=Date.now()) navigation.goBack();
    },1000);
    return ()=>clearInterval(timer);
  },[info?.expiresAt,navigation]);
  useSocketEvent('message:reads', e=>{if(e.messageId===messageId) load();});
  useSocketEvent('message:status', e=>{if(e.ids?.includes(messageId)) load();});

  const rows=info?.rows || [];
  const seen=rows.filter(r=>r.seenAt).sort((a,b)=>Date.parse(b.seenAt)-Date.parse(a.seenAt));
  const pending=rows.filter(r=>!r.seenAt);
  const sections=[
    {title:'Seen by', icon:'checkmark-done', data:seen},
    {title:info?.isGroup?'Not seen':pending[0]?.hidden?'Read receipts off':'No read receipt',
      icon:'time-outline', data:pending},
  ].filter(s=>s.data.length);
  const muted={color:colors.textSecondary,fontSize:13,lineHeight:20};
  const bold={color:colors.text,fontWeight:'700',fontSize:16};
  return <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
    <ScreenHeader title="Message info" onBack={()=>navigation.goBack()}/>
    <SectionList sections={sections} keyExtractor={row=>row.id} stickySectionHeadersEnabled={false}
      refreshing={loading && !!info} onRefresh={load} contentContainerStyle={{padding:16,paddingBottom:40}}
      ListHeaderComponent={info && <View style={{padding:18,borderRadius:18,backgroundColor:colors.surface,gap:6}}>
        <Text style={muted}>Sent {format(info.sentAt)}</Text>
        {info.isGroup ? <Text style={bold}>{seen.length} of {rows.length} seen</Text> :
          <Text style={bold}>{rows[0]?.deliveredAt?'Delivered '+format(rows[0].deliveredAt):
            rows[0]?.delivered?'Delivered':'Waiting for delivery'}</Text>}
        {info.isGroup && rows.length>0 && (
          <View style={{height:5,backgroundColor:colors.raisedHigh,borderRadius:3,marginVertical:5}}>
            <View style={{height:5,backgroundColor:colors.seen,borderRadius:3,width:100*seen.length/rows.length+'%'}}/>
          </View>
        )}
        {info.legacy && <Text style={muted}>Older message. The recipient list is estimated from current membership and saved reads.</Text>}
      </View>}
      ListEmptyComponent={loading ? <ActivityIndicator color={colors.accent}/> :
        <Text style={muted}>{error ? error+' Pull down to retry.' : 'No recipients'}</Text>}
      renderSectionHeader={({section})=><View style={{flexDirection:'row',alignItems:'center',gap:8,marginTop:24,marginBottom:10}}>
        <Ionicons name={section.icon} size={21} color={section.data===seen?colors.seen:colors.textSecondary}/>
        <Text style={bold}>{section.title}{info?.isGroup?' ('+section.data.length+')':''}</Text>
      </View>}
      renderItem={({item})=><View style={{flexDirection:'row',alignItems:'center',gap:12,padding:14,
        marginBottom:6,borderRadius:16,backgroundColor:colors.surface}}>
        <Avatar name={item.name} size={42} ring={false}/>
        <View style={{flex:1,gap:3}}>
          <Text numberOfLines={1} style={bold}>{item.name}</Text>
          <Text style={muted}>{item.seenAt?'Seen '+format(item.seenAt):item.hidden?'Seen time is private':
            item.delivered?'Delivered':'Waiting for delivery'}</Text>
        </View>
      </View>}/>
  </SafeAreaView>;
}
const useStyles=createThemeStyles(()=>({}));
