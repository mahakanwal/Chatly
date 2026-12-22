import test from 'node:test';
import assert from 'node:assert/strict';
import { createMessageTray } from '../src/utils/messageTray.js';

const push = (identifier, data) => ({ request: { identifier, content: { data } } });
const tick = () => new Promise(resolve => setImmediate(resolve));

function fixture() {
  const dismissed = [];
  const messages = Array.from({ length: 4 }, (_, i) => push(String(i), { conversationId: 'chat', senderId: 'peer' }));
  const other = push('group', { conversationId: 'team', senderId: 'other' });
  const moment = push('moment', { moment: true });
  const call = push('call', { conversationId: 'chat', callId: 'incoming' });
  const api = {
    async getPresentedNotificationsAsync() { return [...messages, other, moment, call, push('unknown', {})]; },
    async dismissNotificationAsync(id) { dismissed.push(id); },
  };
  const state = {
    currentState: 'active',
    addEventListener(event, callback) {
      this.callback = callback;
      return { remove: () => { this.callback = null; } };
    },
    change(value) { this.currentState = value; this.callback?.(value); },
  };
  return { tray: createMessageTray(api, state), api, state, dismissed, messages, other, moment, call };
}

test('launch and resume clear message pushes without dismissing moments or calls', async () => {
  const { tray, state, dismissed } = fixture();
  const stop = tray.watch();
  await tick();
  assert.deepEqual(dismissed, ['0', '1', '2', '3', 'group']);
  dismissed.length = 0;
  state.change('background');
  await tick();
  assert.deepEqual(dismissed, []);
  state.change('active');
  await tick();
  assert.equal(dismissed.length, 5);
  stop();
  assert.equal(state.callback, null);
});

test('opening a conversation clears its whole stack and blocks late foreground banners', async () => {
  const { tray, dismissed, messages, other, moment, call, state } = fixture();
  const blur = tray.focus('chat');
  await tick();
  assert.deepEqual(dismissed, ['0', '1', '2', '3']);
  const options = await tray.handleNotification(messages[0]);
  assert.equal(options.shouldShowList, false);
  assert.equal(options.shouldPlaySound, false);
  for (const push of [other, moment, call]) assert.equal((await tray.handleNotification(push)).shouldShowBanner, true);
  state.change('background');
  assert.equal((await tray.handleNotification(messages[0])).shouldShowList, true);
  state.change('active');
  blur();
  assert.equal((await tray.handleNotification(messages[0])).shouldShowList, true);
});

test('going to the background during a tray read leaves notifications alone', async () => {
  const { tray, state, dismissed } = fixture();
  tray.focus('chat');
  state.change('background');
  await tick();
  assert.deepEqual(dismissed, []);
});

test('an unavailable tray or a missing notification does not interrupt other dismissals', async () => {
  const { tray, api, dismissed } = fixture();
  const dismiss = api.dismissNotificationAsync;
  api.dismissNotificationAsync = async id => {
    if (id === '1') throw new Error('gone');
    return dismiss(id);
  };
  tray.focus('chat');
  await tick();
  assert.deepEqual(dismissed, ['0', '2', '3']);
  api.getPresentedNotificationsAsync = async () => { throw new Error('unavailable'); };
  tray.focus('team');
  await tick();
});
