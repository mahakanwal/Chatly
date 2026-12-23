import React,{useEffect,useState} from 'react';
import {FlatList,Text,ActivityIndicator} from 'react-native';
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
        renderItem={({item})=><Text style={{backgroundColor:colors.surface,color:colors.text,borderRadius:14,fontSize:16,padding:16}}>
          {item.name || 'Member'} {item.username?' · @'+item.username:''}
        </Text>}/>}
  </SafeAreaView>;
}
const useStyles=createThemeStyles(()=>({}));
