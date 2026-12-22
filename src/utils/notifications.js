import { AppState, Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { createMessageTray } from './messageTray';
import { api } from '../api/client';

const PUSH_TOKEN_KEY = 'push_token';

export const messageTray = createMessageTray(Notifications, AppState);
Notifications.setNotificationHandler({ handleNotification: messageTray.handleNotification });

/** Asks permission, gets the Expo push token and registers it with the API. */
export async function registerForPush() {
  try {
    if (!Device.isDevice) return null;

    // Skip quietly when FCM isn't configured (dev builds without google-services.json).
    // Push simply won't work until Firebase is set up; no need to spam the logs.
    if (Platform.OS === 'android' && !Constants.expoConfig?.extra?.androidPushConfigured) {
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('messages', {
        name: 'Messages',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#E8473F',
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn('Push notifications need an EAS projectId (run: eas init).');
      return null;
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api('/users/me/push-token', { method: 'POST', body: { token } });
    await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token);
    return token;
  } catch (err) {
    console.warn('Push registration failed:', err.message);
    return null;
  }
}

export async function unregisterPush() {
  try {
    const token = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);
    if (token) await api('/users/me/push-token', { method: 'DELETE', body: { token } });
    await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY);
  } catch {
    // ignore on logout
  }
}

export const supportsChatTone = Platform.OS === 'android' && Platform.Version >= 26;

// Android owns the sound picker. Never change the shared messages channel here.
export async function configureChatTone(userId, chat, custom) {
  const id = 'chat-' + userId + '-' + chat._id;
  const token = await SecureStore.getItemAsync(PUSH_TOKEN_KEY) || await registerForPush();
  if (!token) throw new Error('Allow notifications for Chatly in your phone settings and try again.');
  if (custom) {
    const channel = await Notifications.setNotificationChannelAsync(id, {
      name: chat.peer.name || chat.peer.username || 'Chat ' + chat._id.slice(-6),
      importance: Notifications.AndroidImportance.HIGH,
    });
    if (!channel) throw new Error('The phone could not create a notification channel.');
  }
  await api('/conversations/' + chat._id + '/preferences', {
    method: 'PATCH', body: { setting: 'tone', enabled: custom, token },
  });
  if (!custom) return;
  try {
    await Linking.sendIntent('android.settings.CHANNEL_NOTIFICATION_SETTINGS', [
      { key: 'android.provider.extra.APP_PACKAGE', value: Constants.expoConfig?.android?.package || 'com.hassaan.chatly' },
      { key: 'android.provider.extra.CHANNEL_ID', value: id },
    ]);
  } catch {
    await Linking.openSettings();
    return false;
  }
  return true;
}
