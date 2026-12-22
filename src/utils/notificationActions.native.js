import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { requireOptionalNativeModule } from 'expo-modules-core';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from '../config';
import { messageTray } from './notifications';
import { createActionHandler, messageActions } from './messageActions';

const task = 'chatly-message-actions';
// APKs already on the preview channel may predate the native task manager.
// Load its JS only when the binary provides it, otherwise foreground the action.
const TaskManager = Platform.OS === 'android' && requireOptionalNativeModule('ExpoTaskManager')
  ? require('expo-task-manager') : null;

// A headless task runs before AuthProvider, so read the persisted session directly.
async function post(path, body) {
  const token = await SecureStore.getItemAsync('auth_token');
  if (!token) throw new Error('Signed out');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const result = await fetch(API_URL + '/api' + path, {
      method: 'POST', signal: controller.signal, body: JSON.stringify(body),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    });
    if (!result.ok) throw new Error('Message action failed');
  } finally { clearTimeout(timeout); }
}

export const handleMessageAction = createActionHandler({
  post, dismiss: messageTray.dismissChat,
  notifyFailure: (body, conversationId) => Notifications.scheduleNotificationAsync({
    content: { title: 'Chatly', body, data: { conversationId, type: 'actionError' } }, trigger: null,
  }).catch(() => {}),
});

if (TaskManager) {
  TaskManager.defineTask(task, async ({ data, error }) => {
    if (!error && data?.actionIdentifier) {
      await handleMessageAction(data);
    }
  });
}

async function install() {
  let foreground = true;
  if (TaskManager) {
    try {
      if (!await TaskManager.isTaskRegisteredAsync(task)) await Notifications.registerTaskAsync(task);
      foreground = false;
    } catch {
      // Keep the actions usable if this build cannot run background tasks.
    }
  }
  await Notifications.setNotificationCategoryAsync('chatlyMessage', messageActions(foreground));
}

install().catch(() => console.warn('Notification actions unavailable'));
