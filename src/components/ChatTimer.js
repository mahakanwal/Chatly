import React, { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import { createThemeStyles } from '../context/ThemeContext';
import { useSocketEvent } from '../context/SocketContext';

const choices=[[0,'Off'],[86400,'24 hours'],[604800,'7 days'],[7776000,'90 days']];
export default function ChatTimer({ conversation, editable=true }) {
  const {colors}=useStyles();
  const [timer,setTimer]=useState(conversation.disappearSeconds || 0);
  const [busy,setBusy]=useState(false);
  useEffect(()=>setTimer(conversation.disappearSeconds || 0),[conversation.disappearSeconds]);
  useSocketEvent('conversation:timer', e=>{if(e.conversationId===conversation._id)setTimer(e.seconds);});
  async function change(seconds) {
    setBusy(true);
    try {
      await api('/conversations/'+conversation._id+'/timer',{method:'PATCH',body:{seconds}});
      setTimer(seconds);
    } catch(err){Alert.alert('Timer not changed',err.message);}
    finally{setBusy(false);}
  }
  return <View style={{padding:16,gap:10,marginHorizontal:16,marginBottom:14,backgroundColor:colors.surface,borderRadius:18}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:9}}>
      <Ionicons name="timer-outline" color={colors.textSecondary} size={20}/>
      <Text style={{flex:1,fontWeight:'600',fontSize:16,color:colors.text}}>Disappearing messages</Text>
    </View>
    <Text style={{color:colors.textSecondary,fontSize:13,lineHeight:19}}>Applies to new messages for everyone, including pins and stars.{editable?'':' Only admins can change this.'}</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
      {choices.map(([value,name])=><Pressable key={value} disabled={!editable||busy} onPress={()=>change(value)}
        accessibilityRole="button" accessibilityState={{selected:value===timer}}
        style={{flexGrow:1,alignItems:'center',paddingHorizontal:7,paddingVertical:12,borderRadius:12,backgroundColor:timer===value?colors.accentSoft:colors.input}}>
        <Text style={{color:timer===value?colors.accent:colors.textSecondary,fontSize:13,fontWeight:'600'}}>{name}</Text>
      </Pressable>)}
    </View>
  </View>;
}
const useStyles=createThemeStyles(()=>({}));
