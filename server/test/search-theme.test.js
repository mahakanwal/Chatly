const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const User = require('../src/models/User');
Object.assign(process.env, {
  NODE_ENV: 'test', RENDER: 'false', OTP_PROVIDER: 'disabled', MAIL_PROVIDER: 'log',
  MONGODB_URI: 'test-only', JWT_SECRET: 'test-only', AI_API_KEY: 'test-only',
  CLOUDINARY_CLOUD_NAME: 'test-only', CLOUDINARY_API_KEY: 'test-only', CLOUDINARY_API_SECRET: 'test-only',
});
const storage = require('../src/services/storage');

test('profile, people search and private chat themes', async t => {
  const me = new User({ name: 'Me' });
  const peer = new User({ username: 'alex', email: 'alex.long+tag@long-subdomain.example.org' });
  const save = t.mock.method(me, 'save', async () => me);
  const removed = t.mock.method(storage, 'destroy', async () => {});
  t.mock.method(storage, 'uploadBuffer', async () => ({ url: 'https://example.org/photo.jpg', publicId: 'photo' }));
  let filter;
  t.mock.method(User, 'find', query => {
    filter = query;
    return { sort() { return this; }, limit: async () => [peer] };
  });
  const app = express();
  app.use(express.json(), (req, res, next) => { req.user = me; next(); }, require('../src/routes/users'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const search = async q => (await fetch(base + '/search?q=' + encodeURIComponent(q))).json();
  const change = async (body, status = 200) => {
    const response = await fetch(base + '/me/wallpaper', body instanceof FormData
      ? { method: 'POST', body }
      : { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(response.status, status);
    return (await response.json()).user;
  };

  await t.test('exact normalized email, no email disclosure, no partial lookup', async () => {
    const result = await search('  ' + peer.email.toUpperCase() + ' ');
    assert.equal(filter.email, peer.email);
    assert.equal(filter._id.$ne, me._id);
    assert.equal(filter.isBot, false);
    assert.equal(filter.isDeleted.$ne, true);
    assert.equal(result.users[0].username, 'alex');
    assert.equal('email' in result.users[0], false);
    assert.deepEqual(await search('alex@long'), { users: [] });
  });
  await t.test('username prefix and phone still work', async () => {
    await search('@AL');
    assert.ok(filter.username.test('alex'));
    await search('+14155552671');
    assert.equal(filter.phone, '+14155552671');
  });
  await t.test('reject invalid settings before saving', async () => {
    for (const body of [{ preset: 'unknown' }, { wallpaperOpacity: 101 }, { sentBubble: 'bad' }, { color: 'red' }]) {
      await change(body, 400);
    }
    assert.equal(save.mock.callCount(), 0);
  });
  await t.test('username can be set once, while display name and about stay editable', async t => {
    t.mock.method(User, 'exists', async ({ username }) => username === 'taken');
    const patch = body => fetch(base + '/me', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal((await patch({ username: 'ab' })).status, 400);
    assert.equal((await patch({ username: 'taken' })).status, 409);
    assert.equal((await patch({ username: '@First_Name' })).status, 200);
    assert.equal(me.username, 'first_name');
    assert.deepEqual(me.$where.username, { $in: [null, ''] });
    for (const username of ['another', '', null]) {
      assert.equal((await patch({ username, name: 'Rejected' })).status, 409);
    }
    assert.equal(me.username, 'first_name');
    assert.equal(me.name, 'Me');
    assert.equal((await patch({ username: '@FIRST_NAME', name: 'Updated' })).status, 200);
    assert.equal((await patch({ about: 'Hello' })).status, 200);
    assert.equal(me.name, 'Updated');
    assert.equal(me.about, 'Hello');
  });
  await t.test('two devices with stale profiles cannot both claim a username', async t => {
    const first = User.hydrate({ _id: me._id, name: 'Me' });
    const second = User.hydrate({ _id: me._id, name: 'Me' });
    t.mock.method(User, 'exists', async () => false);
    let stored;
    t.mock.method(User.collection, 'updateOne', async (filter, update) => {
      assert.deepEqual(filter.username.$in, [null, '']);
      if (stored) return { acknowledged: true, matchedCount: 0 };
      stored = update.$set.username;
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
    });
    const devices = [first, second];
    const race = express();
    race.use(express.json(), (req, res, next) => { req.user = devices.shift(); next(); }, require('../src/routes/users'));
    const listener = race.listen(0, '127.0.0.1');
    t.after(() => listener.close());
    await new Promise(resolve => listener.once('listening', resolve));
    const responses = await Promise.all(['first_claim', 'second_claim'].map(username =>
      fetch('http://127.0.0.1:' + listener.address().port + '/me', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username }),
      })));
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
    assert.equal((await responses.find(r => r.ok).json()).user.username, stored);
  });
  await t.test('gallery, theme-only edit, replacement and reset', async () => {
    const form = new FormData();
    form.append('file', new Blob(['test'], { type: 'image/png' }), 'wall.png');
    form.append('wallpaperOpacity', '0');
    form.append('sentBubble', '#106C61');
    const uploaded = await change(form);
    assert.equal(uploaded.wallpaperOpacity, 0);
    assert.equal(uploaded.sentBubble, '#106C61');
    const edited = await change({ receivedBubble: '#193557', wallpaperOpacity: 55 });
    assert.equal(edited.wallpaper, 'https://example.org/photo.jpg');
    assert.equal(edited.receivedBubble, '#193557');
    assert.equal(removed.mock.callCount(), 0);
    assert.equal((await change({ preset: 'dusk' })).wallpaper, 'preset:dusk');
    assert.equal(removed.mock.callCount(), 1);
    assert.equal((await change({ color: '#abcdef' })).wallpaper, 'color:#ABCDEF');
    assert.equal('sentBubble' in me.toPublic(), false);
    const reset = await change({ clear: true, sentBubble: '', receivedBubble: '', wallpaperOpacity: 100 });
    assert.equal(reset.wallpaper, '');
    assert.equal(reset.wallpaperOpacity, 100);
    assert.equal(reset.sentBubble, '');
    assert.equal(reset.receivedBubble, '');
  });
});
