const { Types } = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { serialize } = require('./messages');

/** Messages of a conversation the user is allowed to see (respects "clear chat" and join date). */
function visibleFilter(conv, userId) {
  const filter = { conversation: conv._id, deletedFor: { $ne: userId } };
  // Mongoose documents use Map, lean queries return ordinary objects.
  const key = String(userId);
  const cleared = conv.clearedAt instanceof Map ? conv.clearedAt.get(key) : conv.clearedAt?.[key];
  if (cleared) filter.createdAt = { $gt: cleared };
  return filter;
}

/** conversationId -> unread count for the user (one-to-one chats and groups). */
async function unreadCounts(userId, conversations) {
  const me = new Types.ObjectId(String(userId));
  const map = {};

  const active = { $or: [{expiresAt:null}, {expiresAt:{$gt:new Date()}}] };
  const rows = await Message.aggregate([
    { $match: { $and: [active], recipient: me, seenAt: null, deletedForEveryone: false } },
    { $group: { _id: '$conversation', count: { $sum: 1 } } },
  ]);
  rows.forEach((r) => {
    map[String(r._id)] = r.count;
  });

  const groups = conversations
    ? conversations.filter((c) => c.isGroup)
    : await Conversation.find({ participants: me, isGroup: true }).select('_id clearedAt').lean();
  // Batch counts while preserving each group's join / clear boundary.
  for (let i = 0; i < groups.length; i += 100) {
    const filters = groups.slice(i, i + 100).map((g) => visibleFilter(g, me));
    const counts = await Message.aggregate([
      { $match: {
        $or: filters, $and: [active],
        sender: { $ne: me },
        'readBy.user': { $ne: me },
        type: { $ne: 'system' },
        deletedForEveryone: false,
      } },
      { $group: { _id: '$conversation', count: { $sum: 1 } } },
    ]);
    for (const row of counts) map[String(row._id)] = row.count;
  }
  return map;
}

// A single chat refresh should not count unread messages across every other chat.
async function unreadForConversation(conv, userId) {
  const filter = conv.isGroup ? {
    ...visibleFilter(conv, userId),
    sender: { $ne: userId },
    'readBy.user': { $ne: userId },
    type: { $ne: 'system' },
    deletedForEveryone: false,
  } : { conversation: conv._id, recipient: userId, seenAt: null, deletedForEveryone: false };
  return { [String(conv._id)]: await Message.countDocuments(filter) };
}

function publicUser(u) {
  return u && u.toPublic ? u.toPublic() : u;
}

/** Shape sent to the app. Groups get a "peer" made from the group so list screens work unchanged. */
async function shapeConversation(conv, me, unreadMap) {
  const preferences = {
    disappearSeconds: conv.disappearSeconds || 0,
    archived: (me.archivedChats || []).some(id => String(id) === String(conv._id)),
    pinned: (me.pinnedChats || []).some(id => String(id) === String(conv._id)),
    muted: (me.mutedChats || []).some(id => String(id) === String(conv._id)),
  };
  let lastMessage = null;
  const cleared = conv.clearedAt && conv.clearedAt.get(String(me._id));
  let last = conv.lastMessage;
  if (!last && conv.populated?.('lastMessage')) {
    last = await Message.findOne(visibleFilter(conv, me._id)).sort({createdAt:-1}).lean();
  }
  if (
    last &&
    last._id &&
    !(last.deletedFor || []).some((id) => String(id) === String(me._id)) &&
    !(cleared && last.createdAt <= cleared)
  ) {
    lastMessage = serialize(last);
  }

  if (conv.isGroup) {
    const admins = (conv.admins || []).map(String);
    return {
      _id: conv._id,
      isAI: false,
      isGroup: true,
      peer: {
        _id: conv._id,
        name: conv.name,
        avatar: conv.avatar,
        about: conv.description,
        isGroup: true,
        isBot: false,
      },
      group: {
        name: conv.name,
        description: conv.description,
        avatar: conv.avatar,
        admins,
        createdBy: conv.createdBy ? String(conv.createdBy) : null,
        createdAt: conv.createdAt,
        onlyAdminsCanSend: Boolean(conv.onlyAdminsCanSend),
      },
      ...preferences,
      isFavourite: (me.favourites || []).some((id) => String(id) === String(conv._id)),
      members: conv.participants.map(publicUser),
      isAdmin: admins.includes(String(me._id)),
      lastMessage,
      lastMessageAt: conv.lastMessageAt,
      unread: unreadMap[String(conv._id)] || 0,
      blockedByMe: false,
    };
  }

  const other = conv.participants.find((p) => String(p._id) !== String(me._id)) || conv.participants[0];
  return {
    _id: conv._id,
    isAI: conv.isAI,
    isGroup: false,
    peer: publicUser(other),
    ...preferences,
    isFavourite: (me.favourites || []).some((id) => String(id) === String(conv._id)),
    lastMessage,
    lastMessageAt: conv.lastMessageAt,
    unread: unreadMap[String(conv._id)] || 0,
    blockedByMe: (me.blocked || []).some((id) => String(id) === String(other._id)),
  };
}

module.exports = { visibleFilter, unreadCounts, unreadForConversation, shapeConversation };
