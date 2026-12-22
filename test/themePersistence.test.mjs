import test from 'node:test';
import assert from 'node:assert/strict';
import { saveTheme, restoreTheme, themeOf, defaultTheme } from '../src/utils/themePersistence.js';

const user = { _id: 'one', wallpaper: 'color:#123456' };
const draft = { wallpaper: 'preset:aurora', wallpaperOpacity: 62, sentBubble: '#106C61', receivedBubble: '#193557' };
function fixture() {
  const data = new Map();
  const storage = {
    get: async key => data.get(key),
    set: async (key, value) => data.set(key, value),
    remove: async key => data.delete(key),
  };
  const api = async (_, { method }) => {
    if (method === 'DELETE') return { user: { ...user, wallpaper: '' } };
    throw Object.assign(new Error('Choose a valid colour'), { status: 400 });
  };
  return { storage, api, data };
}

test('legacy server: save, reopen, switch accounts and reset', async () => {
  const deps = fixture();
  const result = await saveTheme(user, draft, null, deps);
  assert.equal(result.localOnly, true);
  assert.deepEqual(result.theme, draft);
  const restored = await restoreTheme(user, deps.storage);
  assert.deepEqual(themeOf(restored), draft);
  const other = { _id: 'two' };
  assert.deepEqual(await restoreTheme(other, deps.storage), other);
  await saveTheme(restored, defaultTheme, null, deps);
  assert.deepEqual(themeOf(await restoreTheme(user, deps.storage)), defaultTheme);
});

test('incomplete response retains opacity zero and colours until confirmed sync', async () => {
  const deps = fixture();
  const selected = { ...draft, wallpaper: 'color:#123456', wallpaperOpacity: 0 };
  deps.api = async () => ({ user });
  await saveTheme(user, selected, null, deps);
  assert.deepEqual(themeOf(await restoreTheme(user, deps.storage)), selected);
  deps.api = async (_, { body }) => {
    assert.equal(body.preset, 'aurora');
    return { user: { ...user, ...draft } };
  };
  const result = await saveTheme(user, draft, null, deps);
  assert.equal(result.localOnly, false);
  assert.equal(deps.data.size, 0);
});

test('gallery persists uploaded URL and settings, never the temporary picker URI', async () => {
  const deps = fixture();
  const wallpaper = 'https://example.org/wall.jpg';
  deps.uploadFile = async () => ({ user: { ...user, wallpaper } });
  const photo = { uri: 'file:///tmp/photo.png' };
  await saveTheme(user, { ...draft, wallpaper: photo.uri }, photo, deps);
  assert.deepEqual(themeOf(await restoreTheme(user, deps.storage)), { ...draft, wallpaper });
});

test('authentication and upload failures never report a successful save', async () => {
  const deps = fixture();
  deps.api = async () => { throw Object.assign(new Error('Unauthorized'), { status: 401 }); };
  await assert.rejects(saveTheme(user, draft, null, deps), /Unauthorized/);
  deps.uploadFile = async () => ({ user });
  await assert.rejects(saveTheme(user, draft, {}, deps), /Photo upload/);
  assert.equal(deps.data.size, 0);
});
