const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
Object.assign(process.env, {
  NODE_ENV: 'test', RENDER: 'false', OTP_PROVIDER: 'disabled', MAIL_PROVIDER: 'log',
  MONGODB_URI: 'test-only', JWT_SECRET: 'test-only', AI_API_KEY: 'test-only',
  CLOUDINARY_CLOUD_NAME: 'test-only', CLOUDINARY_API_KEY: 'test-only', CLOUDINARY_API_SECRET: 'test-only',
});
const { sendPush } = require('../src/services/push');
const { shapeConversation } = require('../src/services/conversations');
const User = require('../src/models/User');
const Conversation = require('../src/models/Conversation');
const phone = 'ExpoPushToken[phone]';
const tablet = 'ExpoPushToken[tablet]';
const me = new User({ pushTokens: [phone, tablet] });
const other = new User();
const id = new Conversation()._id;

test('preferences belong to the member and apply to direct and group lists', async () => {
  const owner = new User({ archivedChats: [id], pinnedChats: [id], mutedChats: [id] });
  for (const isGroup of [false, true]) {
    const chat = { _id: id, participants: [owner, other], isGroup };
    const mine = await shapeConversation(chat, owner, {});
    const theirs = await shapeConversation(chat, other, {});
    for (const field of ['archived', 'muted', 'pinned']) {
      assert.equal(mine[field], true);
      assert.equal(theirs[field], false);
    }
    assert.equal(mine.peer.mutedChats, undefined);
  }
});

test('mute stops only this chat, tone routes by device, other pushes keep default', async t => {
  const sent = [];
  t.mock.method(global, 'fetch', async (_, { body }) => {
    sent.push(JSON.parse(body));
    return { json: async () => ({ data: [] }) };
  });
  const recipient = new User({ pushTokens: [phone, tablet], mutedChats: [id], chatTones: [{ conversation: id, token: phone }] });
  const data = { conversationId: String(id), messageId: 'm' };
  await sendPush(recipient, { data });
  assert.equal(sent.length, 0);
  await sendPush(recipient, { data: { moment: true } });
  await sendPush(recipient, { data: { ...data, conversationId: 'other' } });
  recipient.mutedChats = [];
  await sendPush(recipient, { data });
  assert.deepEqual(sent.map(group => group.map(msg => msg.channelId)), [
    ['messages', 'messages'], ['messages', 'messages'], ['chat-' + recipient._id + '-' + id, 'messages'],
  ]);
  assert.equal(sent[2][0].categoryId, 'chatlyMessage');
  recipient.chatTones = [];
  await sendPush(recipient, { data });
  assert.equal(sent[3][0].channelId, 'messages');
});

test('preference endpoint checks membership, device ownership and atomic changes', async t => {
  const app = express();
  app.use(express.json(), (req, res, next) => { req.user = me; next(); }, require('../src/routes/conversations'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.once('listening', resolve));
  const patch = async (setting, enabled, token) => (await fetch('http://127.0.0.1:' + server.address().port + '/' + id + '/preferences', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setting, enabled, token }),
  })).status;
  let member = false;
  t.mock.method(Conversation, 'findOne', filter => {
    assert.equal(String(filter.participants), String(me._id));
    return { select: () => ({ lean: async () => member ? { _id: id } : null }) };
  });
  const updates = [];
  t.mock.method(User.collection, 'updateOne', async (filter, change) => {
    assert.equal(String(filter._id), String(me._id));
    updates.push(change);
    return { acknowledged: true, matchedCount: 1 };
  });
  assert.equal(await patch('archived', true), 404);
  member = true;
  assert.equal(await patch('muted', 'false'), 400);
  assert.equal(await patch('banned', true), 400);
  assert.equal(await patch('tone', true, 'unknown'), 400);
  assert.equal(updates.length, 0);
  for (const [setting, key] of Object.entries({ archived: 'archivedChats', pinned: 'pinnedChats', muted: 'mutedChats', tone: 'chatTones' })) {
    for (const enabled of [true, false]) {
      assert.equal(await patch(setting, enabled, phone), 200);
      const value = updates.at(-1)[enabled ? '$addToSet' : '$pull'][key];
      assert.equal(String(setting === 'tone' ? value.conversation : value), String(id));
      if (setting === 'tone') assert.equal(value.token, phone);
    }
  }
});
