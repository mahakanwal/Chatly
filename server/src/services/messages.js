const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const { emitToUser, isOnline } = require('../realtime');
const { sendPush } = require('./push');

const REPLY_FIELDS = 'type text sender media deletedForEveryone viewOnce expiresAt';

function previewText(msg) {
  if (!msg) return '';
  if (msg.deletedForEveryone) return 'This message was deleted';
  if (msg.viewOnce) {
    switch (msg.type) {
      case 'image': return 'View once photo';
      case 'video': return 'View once video';
      case 'audio': return 'View once voice message';
      case 'document': return 'View once document';
      default: return 'View once message';
    }
  }
  switch (msg.type) {
    case 'image':
      return msg.text ? `Photo: ${msg.text}` : 'Photo';
    case 'video':
      return msg.text ? `Video: ${msg.text}` : 'Video';
    case 'audio':
      return 'Voice message';
    case 'document':
      return msg.media && msg.media.name ? msg.media.name : 'Document';
    default:
      return msg.text;
  }
}

function serializeReply(reply) {
  // Not populated (plain ObjectId) or missing
  if (!reply || typeof reply !== 'object' || !reply._id || reply.type === undefined) return null;
  if (reply.viewOnce && !reply.deletedForEveryone) {
    return { _id: reply._id, sender: reply.sender, type: 'text', text: previewText(reply), mediaThumb: '' };
  }
  return {
    _id: reply._id,
    expiresAt:reply.expiresAt,
    sender: reply.sender,
    type: reply.deletedForEveryone ? 'text' : reply.type,
    text: reply.deletedForEveryone ? 'This message was deleted' : reply.text,
    mediaThumb: reply.deletedForEveryone || !reply.media ? '' : reply.media.thumbnail || (reply.type === 'image' ? reply.media.url : ''),
  };
}

function serialize(msg, viewerId) {
  const m = msg.toObject ? msg.toObject() : msg;
  const deleted = Boolean(m.deletedForEveryone);
  // View Once content is NEVER sent in a list/socket payload — only the
  // placeholder (type + viewOnce flag). The real content is returned once
  // by POST /messages/:id/view-once, and only to a recipient who has not
  // viewed it yet. The sender also only ever sees the placeholder.
  const hidden = Boolean(m.viewOnce);
  return {
    _id: m._id,
    conversation: m.conversation,
    sender: m.sender,
    recipient: m.recipient,
    type: deleted ? 'text' : m.type,
    text: deleted || hidden ? '' : m.text,
    media: deleted || hidden ? null : m.media,
    forwarded: !deleted && Boolean(m.forwarded),
    viewOnce: Boolean(m.viewOnce),
    canReport: process.env.ADMIN_ENABLED === 'true' && !deleted && !hidden && m.type !== 'system',
    viewedOnceBy: (m.viewedOnceBy || []).map((v) => String(v.user || v)),
    replyTo: deleted ? null : serializeReply(m.replyTo),
    momentRef: deleted ? null : m.momentRef || null,
    status: m.status,
    reactions: (m.reactions || []).map((r) => ({ user: String(r.user), emoji: r.emoji, at: r.at })),
    deleted,
    ...(viewerId ? {
      starred: !deleted && !hidden && (m.starredBy || []).some(id => String(id) === String(viewerId)),
    } : {}),
    clientId: m.clientId,
    createdAt: m.createdAt,
    expiresAt: m.expiresAt,
    deliveredAt: m.deliveredAt,
    seenAt: m.status === 'seen' ? m.seenAt : undefined,
    readCount: Array.isArray(m.readBy) ? m.readBy.length : 0,
  };
}

// A retry can race the original request, or refer to a send from an older release.
async function saveMessage(fields, author) {
  const { conversation, sender, clientId } = fields;
  const key = { conversation, sender, clientId };
  let doc = clientId && await Message.findOne(key);
  let created = false;
  if (!doc) {
    try {
      doc = await Message.create({ ...fields, deduplicated: clientId ? true : undefined });
      created = true;
      require('./moderation').observe(doc, author);
    } catch (err) {
      if (!clientId || err.code !== 11000 || !err.keyPattern?.clientId) throw err;
      doc = await Message.findOne(key);
      if (!doc) throw err;
    }
  }

  // Repair an interrupted preview update without promoting a retried old message.
  await Conversation.updateOne(
    { _id: conversation, $or: [
      { lastMessage: null },
      { lastMessageAt: { $lt: doc.createdAt } },
      { lastMessageAt: doc.createdAt, lastMessage: { $lt: doc._id } },
    ] },
    { $set: { lastMessage: doc._id, lastMessageAt: doc.createdAt } }
  );
  if (doc.replyTo) await doc.populate('replyTo', REPLY_FIELDS);
  return { message: serialize(doc), created };
}

/**
 * One-to-one chat: saves a message, updates the conversation, delivers it in
 * real time and sends a push notification when the recipient is offline.
 */
async function createAndDispatch({ conversation, sender, recipient, type = 'text', text = '', media = null, replyTo = null, momentRef = null, clientId, viewOnce = false, forwarded = false }) {
  const recipientOnline = recipient.isBot || isOnline(recipient._id);
  const now = new Date();

  let status = 'sent';
  if (recipient.isBot) status = 'seen';
  else if (recipientOnline) status = 'delivered';

  const result = await saveMessage({
    conversation: conversation._id,
    expiresAt: conversation.disappearSeconds ? new Date(now.getTime() + conversation.disappearSeconds * 1000) : undefined,
    sender: sender._id,
    recipient: recipient._id,
    type,
    text,
    media,
    replyTo,
    momentRef,
    clientId,
    forwarded,
    viewOnce: Boolean(viewOnce),
    status,
    deliveredAt: status !== 'sent' ? now : undefined,
    seenAt: status === 'seen' ? now : undefined,
  }, sender);

  if (!result.created) return result;
  const payload = result.message;

  if (!sender.isBot) emitToUser(sender._id, 'message:new', payload);
  if (!recipient.isBot) emitToUser(recipient._id, 'message:new', payload);

  if (!recipient.isBot && !recipientOnline) {
    const fresh = await User.findById(recipient._id).select('pushTokens notifyMessages mutedChats +chatTones').lean();
    if (fresh && fresh.notifyMessages !== false) {
      sendPush(fresh, {
        title: sender.name || sender.phone,
        body: momentRef && !viewOnce ? `Replied to your moment: ${text}` : previewText(payload),
        data: { conversationId: String(conversation._id), senderId: String(sender._id), messageId: String(payload._id) },
      });
    }
  }

  return result;
}

/**
 * Group chat: saves the message, delivers it to every member and pushes to
 * offline members. Status: sent -> delivered (all members got it) -> seen (all read it).
 * system = true for events like "Ali added Sara" (no push, no ticks).
 */
async function createGroupMessage({ conversation, sender, type = 'text', text = '', media = null, replyTo = null, clientId, system = false, viewOnce = false, forwarded = false }) {
  const members = conversation.participants.map((p) => String(p._id || p));
  const others = members.filter((id) => id !== String(sender._id));
  const onlineOthers = others.filter((id) => isOnline(id));
  const now = new Date();

  let status = 'sent';
  if (system || (others.length && onlineOthers.length === others.length)) status = 'delivered';

  const result = await saveMessage({
    conversation: conversation._id,
    expiresAt: conversation.disappearSeconds ? new Date(now.getTime() + conversation.disappearSeconds * 1000) : undefined,
    sender: sender._id,
    recipient: null,
    type: system ? 'system' : type,
    text,
    media: system ? null : media,
    replyTo: system ? null : replyTo,
    clientId,
    forwarded,
    viewOnce: system ? false : Boolean(viewOnce),
    status,
    groupRecipients: system ? undefined : others,
    deliveredTo: onlineOthers,
    deliveredAt: status !== 'sent' ? now : undefined,
    readBy: system ? members.map((id) => ({ user: id, at: now })) : [],
  }, sender);

  if (!result.created) return result;
  const payload = result.message;
  members.forEach((id) => emitToUser(id, 'message:new', payload));

  if (!system) {
    const online = new Set(onlineOthers);
    const offline = others.filter((id) => !online.has(id));
    if (offline.length) {
      const users = await User.find({ _id: { $in: offline } }).select('pushTokens notifyGroups mutedChats +chatTones').lean();
      users.forEach((u) => {
        if (u.notifyGroups === false) return;
        sendPush(u, {
          title: conversation.name || 'Group',
          body: `${sender.name || sender.phone}: ${previewText(payload)}`,
          data: { conversationId: String(conversation._id), senderId: String(sender._id), messageId: String(payload._id) },
        });
      });
    }
  }

  return result;
}

module.exports = { serialize, createAndDispatch, createGroupMessage, previewText, REPLY_FIELDS };
