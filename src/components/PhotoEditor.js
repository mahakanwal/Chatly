import React, { useRef, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import PhotoCanvas from './PhotoCanvas';
import { savePhoto } from '../utils/savePhoto';

const dom = { scrollEnabled: false, style: { flex: 1 }, containerStyle: { flex: 1 } };

export default function PhotoEditor({ file, onClose, onSend, moment = false }) {
  const insets = useSafeAreaInsets();
  const files = Array.isArray(file) ? file : [file];
  const [indices, setIndices] = useState(() => files.map((_, i) => i));
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState('');
  const batch = useRef(false);
  const sending = useRef(false);
  const close = async () => { if (!sending.current && !batch.current) onClose(); };

  function select(index) {
    if (!batch.current && !sending.current) setActive(index);
  }

  function remove() {
    if (batch.current || sending.current || indices.length < 2) return;
    const rest = indices.filter(i => i !== active);
    setActive(rest[Math.min(indices.indexOf(active), rest.length - 1)]);
    setIndices(rest);
  }

  async function batchState(state, index) {
    if (state === 'start') {
      if (sending.current || batch.current || active !== index) return false;
      batch.current = true;
      setProgress(moment ? 'Posting…' : 'Sending…');
    } else {
      batch.current = false;
      setProgress('');
      if (state === 'complete') onClose();
      else {
        setIndices(indices.slice(indices.indexOf(index)));
        setActive(index);
        Alert.alert('Could not finish', 'Only the remaining photos are selected. Please try again.');
      }
    }
    return true;
  }

  async function loadPhoto(index = 0) {
    const selected = files[index];
    if (Platform.OS === 'web') return selected.uri;
    const source = new File(selected.uri);
    if (source.size > 16 * 1024 * 1024) throw new Error('Image too large');
    return 'data:' + selected.type + ';base64,' + await source.base64();
  }

  async function submit(result, caption = '', saveOnly = false, index = 0) {
    if (sending.current) return false;
    sending.current = true;
    let temp;
    try {
      if (batch.current) setProgress((moment ? 'Posting ' : 'Sending ') + (indices.indexOf(index)+1) + ' / ' + indices.length);
      let attachment = files[index];
      if (result) {
        const { data, width, height } = result;
        const name = 'edited_' + Date.now() + '.jpg';
        const bytes = data.split(',')[1];
        if (!bytes || !data.startsWith('data:image/jpeg;base64,')) return false;
        if (Platform.OS !== 'web') {
          temp = new File(Paths.cache, name);
          temp.create();
          temp.write(bytes, { encoding: 'base64' });
        }
        attachment = { name, uri: temp?.uri || data, type: 'image/jpeg', kind: 'image',
          width, height, size: temp?.size || Math.floor(bytes.length * 0.75) };
      }
      if (saveOnly) return await savePhoto(attachment.uri);
      if (!await onSend(caption.trim(), attachment)) return false;
      if (!batch.current) onClose();
      return true;
    } catch {
      return false;
    } finally {
      sending.current = false;
      // The outbox owns its own copy after enqueue.
      try { if (temp?.exists) temp.delete(); } catch { /* Cache cleanup can wait. */ }
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#101116', paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View style={{flex:1}} pointerEvents={progress ? 'none' : 'auto'}>
          <PhotoCanvas dom={dom} moment={moment} loadPhoto={loadPhoto} onCancel={close} onSubmit={submit}
            active={active} indices={indices} onBatch={batchState} />
        </View>
        {progress ? <Text style={s.progress}>{progress}</Text> : indices.length > 1 && (
          <View style={s.bar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always">
              {indices.map((index, position) => (
                <Pressable key={index} onPress={() => select(index)} accessibilityRole="button"
                  accessibilityLabel={'Edit photo ' + (position+1)} accessibilityState={{selected:active === index}}
                  style={[s.tile, active === index && s.selected]}>
                  <Image style={StyleSheet.absoluteFill} source={{ uri:files[index].uri }} contentFit="cover" />
                  <Text style={s.badge}>{position+1}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable accessibilityLabel="Remove selected photo" accessibilityRole="button" onPress={remove} style={s.remove}>
              <Ionicons name="trash-outline" size={22} color="white" />
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection:'row', alignItems:'center', paddingLeft:10, paddingBottom:8 },
  tile: { width:56, height:56, marginRight:6, borderRadius:13, overflow:'hidden', borderWidth:2, borderColor:'#404148' },
  selected: { borderColor:'#ff574e' },
  badge: { position:'absolute', bottom:2, left:2, color:'white', backgroundColor:'#000a', borderRadius:8,
    minWidth:17, textAlign:'center', fontSize:12, fontWeight:'600' },
  remove: { padding:14 },
  progress: { color:'white', padding:14, textAlign:'center', fontWeight:'600' },
});
