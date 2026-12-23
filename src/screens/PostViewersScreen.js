import React,{useEffect,useState} from 'react';
import Avatar from '../components/Avatar';
import {View,FlatList,Text,ActivityIndicator} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {api} from '../api/client';
import ScreenHeader from '../components/ScreenHeader';
import {createThemeStyles} from '../context/ThemeContext';

export default function PostViewersScreen({route,navigation}){
  const {colors}=useStyles();
  const [viewers,setViewers]=useState(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    api('/channels/posts/'+route.params.postId+'/viewers')
      .then(r=>setViewers(r.viewers)).catch(err=>setError(err.message));
  },[route.params.postId]);
  return <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
    <ScreenHeader title={'Seen by'+(viewers?' · '+viewers.length:'')} onBack={()=>navigation.goBack()}/>
    {!viewers && !error ? <ActivityIndicator color={colors.accent}/> :
      <FlatList data={viewers||[]} keyExtractor={u=>u._id} contentContainerStyle={{padding:18,gap:8}}
        ListEmptyComponent={<Text style={{color:colors.textSecondary}}>{error||'No views recorded yet.'}</Text>}
        renderItem={({item})=>
          <View style={{backgroundColor:colors.surface,padding:12,borderRadius:16,flexDirection:'row',alignItems:'center',gap:12}}>
            <Avatar name={item.name} size={42} ring={false} />
            <View style={{flex:1,gap:3}}>
              <Text numberOfLines={1} style={{color:colors.text,fontWeight:'600',fontSize:16}}>{item.name || 'Member'}</Text>
              {!!item.username && <Text numberOfLines={1} style={{color:colors.textMuted,fontSize:13}}>@{item.username}</Text>}
            </View>
          </View>}/>}
  </SafeAreaView>;
}
const useStyles=createThemeStyles(()=>({}));
