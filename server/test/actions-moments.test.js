const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
Object.assign(process.env, {
  NODE_ENV: 'test', RENDER: 'false', OTP_PROVIDER: 'disabled', MAIL_PROVIDER: 'log',
  MONGODB_URI: 'test-only', JWT_SECRET: 'test-only', AI_API_KEY: 'test-only',
  CLOUDINARY_CLOUD_NAME: 'test-only', CLOUDINARY_API_KEY: 'test-only', CLOUDINARY_API_SECRET: 'test-only',
});
const { sendPush } = require('../src/services/push');
const { serializeMoment } = require('../src/services/moments');
const User = require('../src/models/User');
const Conversation = require('../src/models/Conversation');
const Message = require('../src/models/Message');
const me = new User({ pushTokens: ['ExpoPushToken[test]'] });
const chat = new Conversation({ participants: [me._id] });

test('only chat pushes have actions and they identify the intended account', async t => {
  const sent = [];
  t.mock.method(global, 'fetch', async (_, { body }) => {
    sent.push(JSON.parse(body)[0]);
    return { json: async () => ({ data: [] }) };
  });
  await sendPush(me, { data: { conversationId: 'chat', messageId: 'message' } });
  await sendPush(me, { data: { moment: true } });
  assert.equal(sent[0].categoryId, 'chatlyMessage');
  assert.equal(sent[0].data.accountId, String(me._id));
  assert.equal(sent[1].categoryId, undefined);
});

test('private heart identities are visible only to the moment owner', () => {
  const moment = { user: me._id, likes: ['alex', 'other'], viewers: [{ user: 'alex' }] };
  const friend = serializeMoment(moment, 'alex', false);
  assert.equal(friend.liked, true);
  assert.equal(friend.likes, undefined);
  assert.equal(friend.viewCount, undefined);
  assert.equal(serializeMoment(moment, me._id, true).likeCount, 2);
});

test('notification routes reject account changes and use private read receipts', async t => {
  const app = express();
  app.use(express.json(), (req, res, next) => { req.user = me; next(); }, require('../src/routes/conversations'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.once('listening', resolve));
  const post = (path, accountId) => fetch('http://127.0.0.1:' + server.address().port + '/' + chat._id + '/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId }),
  });
  for (const path of ['messages', 'read']) assert.equal((await post(path, 'wrong')).status, 403);
  const query = result => ({ select: () => ({ lean: async () => result }) });
  let member = false;
  t.mock.method(Conversation, 'findOne', filter => {
    assert.equal(String(filter.participants), String(me._id));
    return query(member ? chat : null);
  });
  assert.equal((await post('read', String(me._id))).status, 404);
  member = true;
  const sender = new User();
  t.mock.method(Message, 'find', filter => query(filter.status ? [] : [{ _id: 'one', sender: sender._id }]));
  t.mock.method(User, 'find', () => query([{ _id: me._id, readReceipts: false }]));
  const updates = [];
  t.mock.method(Message, 'updateMany', async (_, change) => updates.push(change.$set));
  assert.equal((await post('read', String(me._id))).status, 200);
  assert.ok(updates[0].seenAt);
  assert.equal(updates[0].status, undefined);
});
