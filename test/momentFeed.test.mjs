import test from 'node:test';
import assert from 'node:assert/strict';
import { activeFeed, findMoment } from '../src/utils/momentFeed.js';

const user = { _id: 'me' };
const now = Date.parse('2026-12-22T12:00:00Z');
const post = (_id, seen, hours) => ({ _id, seen, expiresAt: new Date(now + hours * 3600000).toISOString() });
const data = {
  mine: [post('mine', true, 2)],
  feed: [
    { user: { _id: 'friend' }, moments: [post('first', true, 1), post('second', false, 2)] },
    { user: { _id: 'expired' }, moments: [post('gone', false, 0)] },
  ],
};
test('contact rings remain until the last active post expires', () => {
  const { feed } = activeFeed(data, now);
  assert.equal(feed.length, 1);
  assert.equal(feed[0].allSeen, false);
  const viewed = activeFeed({ feed: [{ ...feed[0], moments: feed[0].moments.map(m => ({ ...m, seen: true })) }] }, now);
  assert.equal(viewed.feed[0].allSeen, true);
  assert.equal(activeFeed(data, now + 7200000).feed.length, 0);
});
test('quoted replies open the exact post even if another moment is unseen', () => {
  const posts = activeFeed(data, now);
  const group = findMoment(posts, user, 'first');
  assert.equal(group.user._id, 'friend');
  assert.deepEqual(group.moments.map(m => m._id), ['first']);
  assert.equal(findMoment(posts, user, 'mine').user, user);
  assert.equal(findMoment(posts, user, 'gone'), null);
  assert.equal(findMoment(posts, user, 'deleted'), null);
  assert.equal(findMoment({ mine: [], feed: [] }, user, 'second'), null);
});
