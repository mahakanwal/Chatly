import test from 'node:test';
import assert from 'node:assert/strict';
import { filterChats, sortConversations } from '../src/utils/chatPreferences.js';

test('archived chats stay separate even after receiving unread messages', () => {
  const archived = { archived: true, unread: 4, isFavourite: true, isGroup: true };
  const muted = { muted: true, unread: 1 };
  const list = [archived, muted];
  for (const key of ['all', 'unread', 'groups', 'favourites']) assert.ok(!filterChats(list, key).includes(archived));
  assert.deepEqual(filterChats(list, 'archived'), [archived]);
  assert.deepEqual(filterChats(list, 'unread'), [muted]);
  archived.archived = false;
  assert.deepEqual(filterChats(list, 'favourites'), [archived]);
});

test('pins survive incoming activity and unpin restores normal order', () => {
  const pinned = { pinned: true };
  const recent = { lastMessage: { createdAt: '2026-12-22' } };
  const bot = { isAI: true };
  const list = [recent, pinned, bot];
  assert.deepEqual(sortConversations(list), [pinned, bot, recent]);
  pinned.pinned = false;
  assert.deepEqual(sortConversations(list), [bot, recent, pinned]);
});
