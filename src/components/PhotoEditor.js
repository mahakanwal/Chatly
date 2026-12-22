import React, { useRef } from 'react';
import { Modal, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import PhotoCanvas from './PhotoCanvas';
import { savePhoto } from '../utils/savePhoto';

const dom = { scrollEnabled: false, style: { flex: 1 }, containerStyle: { flex: 1 } };

export default function PhotoEditor({ file, onClose, onSend, moment = false }) {
  const insets = useSafeAreaInsets();
  const sending = useRef(false);
  const close = async () => { if (!sending.current) onClose(); };

  async function loadPhoto() {
    if (Platform.OS === 'web') return file.uri;
    const source = new File(file.uri);
    if (source.size > 16 * 1024 * 1024) throw new Error('Image too large');
    return 'data:' + file.type + ';base64,' + await source.base64();
  }

  async function submit(result, caption = '', saveOnly = false) {
    if (sending.current) return false;
    sending.current = true;
    let temp;
    try {
      let attachment = file;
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
      onClose();
      return true;
    } catch {
      return false;
    } finally {
      sending.current = false;
      // The outbox owns its own copy after enqueue.
      if (temp?.exists) temp.delete();
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#101116', paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <PhotoCanvas dom={dom} moment={moment} loadPhoto={loadPhoto} onCancel={close} onSubmit={submit} />
      </View>
    </Modal>
  );
}
