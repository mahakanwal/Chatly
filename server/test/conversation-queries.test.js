const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const Conversation = require('../src/models/Conversation');
const Message = require('../src/models/Message');
const { visibleFilter, unreadCounts, unreadForConversation } = require('../src/services/conversations');

const me = new Types.ObjectId();
const cutoff = new Date('2025-01-01T00:00:00Z');
function group() {
  return new Conversation({ isGroup: true, participants: [me], clearedAt: { [me]: cutoff } });
}

test('history retains each member’s cutoff on hydrated and lean reads', () => {
  const doc = group();
  const lean = doc.toObject({ flattenMaps: true });
  for (const chat of [doc, lean]) {
    assert.deepEqual(visibleFilter(chat, me), {
      conversation: doc._id, deletedFor: { $ne: me }, createdAt: { $gt: cutoff },
    });
    assert.equal(visibleFilter(chat, new Types.ObjectId()).createdAt, undefined);
  }
});

test('unread counts reuse membership and batch group queries without losing cutoffs', async (t) => {
  const groups = Array.from({ length: 101 }, group);
  const direct = new Conversation({ participants: [me] });
  t.mock.method(Conversation, 'find', () => assert.fail('membership was already loaded'));
  const aggregate = t.mock.method(Message, 'aggregate', async ([{ $match: filter }]) => {
    if (!filter.$or) return [{ _id: direct._id, count: 2 }];
    assert.ok(filter.$or.length <= 100);
    assert.deepEqual(filter['readBy.user'], { $ne: me });
    assert.equal(filter.deletedForEveryone, false);
    return filter.$or.map((entry) => {
      assert.deepEqual(entry.createdAt, { $gt: cutoff });
      return { _id: entry.conversation, count: 1 };
    });
  });
  const result = await unreadCounts(me, [direct, ...groups]);
  assert.equal(aggregate.mock.callCount(), 3);
  assert.equal(result[direct.id], 2);
  for (const chat of groups) assert.equal(result[chat.id], 1);
});

test('a single conversation refresh counts only the requested chat', async (t) => {
  const chat = group();
  t.mock.method(Message, 'countDocuments', async (filter) => {
    assert.equal(filter.conversation, chat._id);
    assert.deepEqual(filter.createdAt, { $gt: cutoff });
    assert.deepEqual(filter.sender, { $ne: me });
    assert.deepEqual(filter.deletedFor, { $ne: me });
    return 3;
  });
  assert.deepEqual(await unreadForConversation(chat, me), { [chat.id]: 3 });
});
