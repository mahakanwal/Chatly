import React, {createContext, useCallback, useContext, useState} from 'react';
import {Modal, Platform, Pressable, Text} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import {useAppTheme} from '../context/ThemeContext';
import {useCall} from '../context/CallContext';
import PrismTrail from './PrismTrail';

const Arcade = createContext(null);
const key = 'chatly.prism.v1';
const dom = {style:{flex:1},containerStyle:{flex:1}};
let pending = Promise.resolve(true);

// Device-local game progress is independent of chat credentials and connectivity.
async function save(progress) {
  pending = pending.then(async()=>{
    const value=JSON.stringify(progress);
    if (Platform.OS==='web') window.localStorage.setItem(key,value);
    else await SecureStore.setItemAsync(key,value);
    return true;
  }).catch(()=>false);
  return pending;
}

export function ArcadeProvider({children}) {
  const [initial,setInitial]=useState(null);
  const {call}=useCall();
  React.useEffect(()=>{ if (call) setInitial(null); },[call]);
  const open=useCallback(async()=>{
    await pending;
    try {
      const raw=Platform.OS==='web'?window.localStorage.getItem(key):await SecureStore.getItemAsync(key);
      setInitial(JSON.parse(raw || '{}') || {});
    } catch { setInitial({}); }
  },[]);
  const close=useCallback(async()=>setInitial(null),[]);
  return <Arcade.Provider value={open}>
    {children}
    {initial && !call && <Modal animationType="slide" visible onRequestClose={close}>
      <SafeAreaView style={{flex:1,backgroundColor:'#080e20'}}>
        <PrismTrail dom={dom} initial={initial} save={save} close={close}/>
      </SafeAreaView>
    </Modal>}
  </Arcade.Provider>;
}

export function PlayButton({compact=false, iconOnly=false}) {
  const open=useContext(Arcade);
  const {colors}=useAppTheme();
  if (iconOnly) {
    return (
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Play Prism Trail"
        hitSlop={2} style={({pressed})=>({
          width:40, height:40, borderRadius:20, marginRight:6,
          alignItems:'center', justifyContent:'center',
          backgroundColor:pressed ? colors.raisedHigh : colors.accentSoft,
        })}>
        <MaterialCommunityIcons name="gamepad-variant-outline" size={24} color={colors.accent}/>
      </Pressable>
    );
  }
  return <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Play Prism Trail offline"
    style={({pressed})=>({flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9,
      paddingHorizontal:14,minHeight:44,alignSelf:'center',borderRadius:15,
      marginTop:compact?0:14,backgroundColor:pressed?colors.raisedHigh:colors.accentSoft})}>
    <MaterialCommunityIcons name="gamepad-variant-outline" size={23} color={colors.accent}/>
    <Text style={{color:colors.accent,fontWeight:'600',fontSize:14}}>{compact?'Play offline':'Play Prism Trail offline'}</Text>
  </Pressable>;
}
