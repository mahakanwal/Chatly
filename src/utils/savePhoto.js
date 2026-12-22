import { Alert, Platform, Share } from 'react-native';
import * as FS from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import { Image } from 'expo-image';

const albumKey = 'chatly.photoFolder';
const saf = FS.StorageAccessFramework;
let saving = false;

function imageType(data) {
  if (data.startsWith('/9j/')) return 'image/jpeg';
  if (data.startsWith('iVBORw0KGgo')) return 'image/png';
  if (data.startsWith('R0lGOD')) return 'image/gif';
  if (data.startsWith('UklGR') && data.slice(12,16) === 'RUJQ') return 'image/webp';
  // ISO image files carry their format brand after the four-byte size.
  const brand = data.slice(6,16);
  if (['Z0eXBoZWlj', 'Z0eXBoZWl4', 'Z0eXBtaWYx'].includes(brand)) return 'image/heic';
  if (brand === 'Z0eXBhdmlm') return 'image/avif';
  throw new Error('Unsupported photo format.');
}

async function saveAndroid(uri, name) {
  const data = await FS.readAsStringAsync(uri, { encoding: 'base64' });
  const mime = imageType(data);
  let folder = await SecureStore.getItemAsync(albumKey).catch(() => null);
  let destination;
  if (folder) {
    try {
      destination = await saf.createFileAsync(folder, name, mime);
    } catch {
      await SecureStore.deleteItemAsync(albumKey).catch(() => {});
    }
  }
  if (!destination) {
    const selection = await saf.requestDirectoryPermissionsAsync(saf.getUriForDirectoryInRoot('Pictures'));
    if (!selection.granted) return false;
    folder = selection.directoryUri;
    destination = await saf.createFileAsync(folder, name, mime);
  }
  try {
    await saf.writeAsStringAsync(destination, data, { encoding: 'base64' });
  } catch (error) {
    await FS.deleteAsync(destination, { idempotent: true }).catch(() => {});
    throw error;
  }
  await SecureStore.setItemAsync(albumKey, folder).catch(() => {});
  Alert.alert('Photo saved', 'Saved to your selected folder.');
  return true;
}

export async function savePhoto(url) {
  if (!url || saving) return false;
  saving = true;
  const name = 'Chatly_' + Date.now();
  let temp;
  try {
    if (Platform.OS === 'web') {
      const response = await fetch(url);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name + '.' + (blob.type.split('/')[1] || 'jpg');
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      return true;
    }
    let uri = url;
    if (/^https?:\/\//i.test(url)) {
      const cached = await Image.getCachePathAsync(url).catch(() => null);
      if (cached && Platform.OS === 'android') {
        uri = cached.startsWith('/') ? 'file://' + cached : cached;
      } else {
        temp = FS.cacheDirectory + name + '.jpg';
        const response = await FS.downloadAsync(url, temp);
        if (response.status !== 200) throw new Error();
        uri = temp;
      }
    }
    if (Platform.OS === 'ios') {
      const result = await Share.share({ url: uri });
      return result.action === Share.sharedAction;
    }
    return await saveAndroid(uri, name);
  } catch {
    Alert.alert('Could not save photo', 'Check your connection, available space and folder access.');
    return false;
  } finally {
    if (temp) await FS.deleteAsync(temp, { idempotent: true }).catch(() => {});
    saving = false;
  }
}
