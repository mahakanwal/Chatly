const router = require('express').Router();
const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { serialize, createAndDispatch, createGroupMessage, REPLY_FIELDS } = require('../services/messages');
const { getBotUser, replyToUser } = require('../services/ai');
const { shapeConversation, unreadCounts, unreadForConversation, visibleFilter } = require('../services/conversations');

/** Loads a conversation the current user belongs to, or sends 404. */
async function loadConversation(req, res, fields) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json({ message: 'Chat not found' });
    return null;
  }
  const query = Conversation.findOne({ _id: req.params.id, participants: req.user._id });
  const conv = fields ? await query.select(fields).lean() : await query;
  if (!conv) {
    res.status(404).json({ message: 'Chat not found' });
    return null;
  }
  return conv;
}

async function findOrCreatePair(me, other, isAI = false) {
  const pairKey = Conversation.pairKeyFor(me._id, other._id);
  let conv = await Conversation.findOne({ pairKey });
  if (!conv) {
    try {
      conv = await Conversation.create({ participants: [me._id, other._id], pairKey, isAI, lastMessageAt: isAI ? new Date() : new Date(0) });
    } catch (err) {
      if (err.code === 11000) conv = await Conversation.findOne({ pairKey });
      else throw err;
    }
  }
  return conv;
}

async function respondWith(conv, req, res) {
  const [unread] = await Promise.all([
    unreadForConversation(conv, req.user._id),
    conv.populate([{ path: 'participants' }, { path: 'lastMessage' }]),
  ]);
  res.json({ conversation: await shapeConversation(conv, req.user, unread) });
}

// GET /api/conversations
router.get('/', async (req, res) => {
  const me = req.user;
  const bot = await getBotUser();
  await findOrCreatePair(me, bot, true); // AI chat always exists

  const convs = await Conversation.find({ participants: me._id }).sort({ lastMessageAt: -1 }).populate('participants').populate('lastMessage');
  const unreadMap = await unreadCounts(me._id, convs);

  const list = [];
  for (const conv of convs) {
    // Hide empty person-to-person chats (opened but never messaged)
    if (!conv.isAI && !conv.isGroup && !conv.lastMessage && !conv.populated?.('lastMessage')) continue;
    list.push(await shapeConversation(conv, me, unreadMap));
  }
  // AI assistant pinned at top
  list.sort((a, b) => (b.isAI ? 1 : 0) - (a.isAI ? 1 : 0));
  res.json({ conversations: list });
});

// GET /api/conversations/ai
router.get('/ai', async (req, res) => {
  const bot = await getBotUser();
  const conv = await findOrCreatePair(req.user, bot, true);
  await respondWith(conv, req, res);
});

// POST /api/conversations { userId } -> open or create a chat with a user
router.post('/', async (req, res) => {
  const { userId } = req.body;
  if (!mongoose.isValidObjectId(userId) || String(userId) === String(req.user._id)) {
    return res.status(400).json({ message: 'Invalid user' });
  }
  const other = await User.findById(userId);
  if (!other) return res.status(404).json({ message: 'User not found' });
  const conv = await findOrCreatePair(req.user, other, other.isBot);
  await respondWith(conv, req, res);
});

// A single idempotent preference change, scoped to the authenticated participant.
router.patch('/:id/preferences', async (req, res) => {
  const conv = await loadConversation(req, res, '_id');
  if (!conv) return;
  const { setting, enabled, token } = req.body || {};
  const fields = { archived: 'archivedChats', pinned: 'pinnedChats', muted: 'mutedChats', tone: 'chatTones' };
  if (typeof setting !== 'string' || !Object.hasOwn(fields, setting) || typeof enabled !== 'boolean') {
    return res.status(400).json({ message: 'Invalid chat preference' });
  }
  const filter = { _id: req.user._id };
  let value = conv._id;
  if (setting === 'tone') {
    if (typeof token !== 'string' || !token || !req.user.pushTokens.includes(token)) {
      return res.status(400).json({ message: 'Enable notifications on this device first.' });
    }
    filter.pushTokens = token;
    value = { conversation: conv._id, token };
  }
  const change = { [fields[setting]]: value };
  const result = await User.updateOne(filter, enabled ? { $addToSet: change } : { $pull: change });
  if (!result.matchedCount) return res.status(409).json({ message: 'Device changed. Please try again.' });
  if (setting !== 'tone') {
    const { emitToUser } = require('../realtime');
    emitToUser(req.user._id, 'conversation:preference', { conversationId: String(conv._id), setting, enabled });
  }
  res.json({ ok: true });
});

// POST /api/conversations/:id/favourite -> star / unstar this chat (Favourites filter)
router.post('/:id/favourite', async (req, res) => {
  const conv = await loadConversation(req, res);
  if (!conv) return;
  const id = String(conv._id);
  const favs = req.user.favourites || [];
  const isFav = favs.some((f) => String(f) === id);
  if (isFav) req.user.favourites = favs.filter((f) => String(f) !== id);
  else req.user.favourites = [...favs, conv._id];
  await req.user.save();
  res.json({ ok: true, isFavourite: !isFav });
});

// GET /api/conversations/:id
router.get('/:id', async (req, res) => {
  const conv = await loadConversation(req, res);
  if (!conv) return;
  await respondWith(conv, req, res);
});

router.patch('/:id/timer', async (req,res) => {
  const seconds = req.body?.seconds;
  if (![0,86400,604800,7776000].includes(seconds)) return res.status(400).json({message:'Invalid timer'});
  const conv = await loadConversation(req,res,'participants admins isGroup isAI');
  if (!conv) return;
  if (conv.isAI) return res.sendStatus(403);
  const me = req.user._id;
  if (!conv.isGroup) {
    const peer = conv.participants.find(id => String(id) !== String(me));
    if (req.user.blocked?.some(id=>String(id)===String(peer)) ||
        !await User.exists({_id:peer,blocked:{$ne:me},isDeleted:{$ne:true}})) return res.sendStatus(403);
  }
  const updated = await Conversation.updateOne({_id:conv._id,participants:me,...(conv.isGroup ? {admins:me} : {})},
    {$set:{disappearSeconds:seconds}});
  if (!updated.matchedCount) return res.status(403).json({message:'Only group admins can change this timer'});
  for (const id of conv.participants) require('../realtime').emitToUser(id,'conversation:timer',{conversationId:String(conv._id),seconds});
  res.json({seconds});
});

// Resolve the pin separately for each member, including clear and join cutoffs.
function visiblePin(conv, userId, id) {
  return Message.findOne({
    ...visibleFilter(conv, userId), _id: id, viewOnce: { $ne: true },
    deletedForEveryone: { $ne: true }, type: { $ne: 'system' },
  }).select('-replyTo').lean();
}

router.get('/:id/pin', async (req, res) => {
  const conv = await loadConversation(req, res, 'pinnedMessage clearedAt');
  if (!conv) return;
  const pin = conv.pinnedMessage && await visiblePin(conv, req.user._id, conv.pinnedMessage);
  res.json({ pin: pin ? serialize(pin, req.user._id) : null });
});

router.patch('/:id/pin', async (req, res) => {
  const { messageId, pinned } = req.body || {};
  if (typeof messageId !== 'string' || !mongoose.isValidObjectId(messageId) || typeof pinned !== 'boolean') {
    return res.status(400).json({ message: 'Invalid pin request' });
  }
  const conv = await loadConversation(req, res, 'participants clearedAt isGroup onlyAdminsCanSend admins');
  if (!conv) return;
  const me = req.user._id;
  const filter = { _id: conv._id, participants: me };
  if (conv.isGroup) {
    if (conv.onlyAdminsCanSend && !conv.admins.some(id => String(id) === String(me))) {
      return res.status(403).json({ message: 'Only admins can change the pin in this group.' });
    }
    filter.$or = [{ onlyAdminsCanSend: { $ne: true } }, { admins: me }];
  } else {
    const other = conv.participants.find(id => String(id) !== String(me));
    const peer = await User.findById(other).select('blocked isDeleted').lean();
    if (!peer || peer.isDeleted || req.user.blocked?.some(id => String(id) === String(other))
      || peer.blocked?.some(id => String(id) === String(me))) {
      return res.status(403).json({ message: 'Cannot change the pin in this chat.' });
    }
  }
  const message = await visiblePin(conv, me, messageId);
  if (!message) return res.status(404).json({ message: 'Message unavailable' });
  // A stale unpin must not remove a different member's newer pin.
  if (!pinned) filter.pinnedMessage = message._id;
  const updated = await Conversation.findOneAndUpdate(filter,
    { $set: { pinnedMessage: pinned ? message._id : null } }, { new: true }).select('participants').lean();
  if (!updated) return res.status(409).json({ message: 'Chat changed. Please try again.' });
  const { emitToUser } = require('../realtime');
  for (const id of updated.participants) {
    emitToUser(id, 'conversation:pin', { conversationId: String(conv._id) });
  }
  res.json({ pin: pinned ? serialize(message, me) : null });
});

// GET /api/conversations/:id/messages?before=ISODate&limit=40
router.get('/:id/messages', async (req, res) => {
  const conv = await loadConversation(req, res, 'clearedAt');
  if (!conv) return;
  const limit = Math.max(1, Math.min(parseInt(req.query.limit, 10) || 40, 100));
  const filter = visibleFilter(conv, req.user._id);
  if (req.query.before) {
    const before = new Date(req.query.before);
    if (!Number.isNaN(before.getTime())) {
      if (req.query.beforeId && mongoose.isValidObjectId(req.query.beforeId)) {
        filter.$or = [{ createdAt: { $lt: before } }, { createdAt: before, _id: { $lt: req.query.beforeId } }];
      } else {
        filter.createdAt = { ...filter.createdAt, $lt: before };
      }
    }
  }
  const messages = await Message.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1)
    .populate({ path:'replyTo', select:REPLY_FIELDS, match:visibleFilter(conv, req.user._id) }).lean();
  res.json({ messages: messages.slice(0, limit).map(m => serialize(m, req.user._id)), hasMore: messages.length > limit });
});

// GET /api/conversations/:id/media -> shared photos & videos
router.get('/:id/media', async (req, res) => {
  const conv = await loadConversation(req, res, 'clearedAt');
  if (!conv) return;
  const filter = { ...visibleFilter(conv, req.user._id), deletedForEveryone: false, type: { $in: ['image', 'video'] } };
  const messages = await Message.find(filter).sort({ createdAt: -1 }).limit(60).lean();
  res.json({ messages: messages.map(m => serialize(m, req.user._id)) });
});

// Notification actions use the same membership checks and receipt privacy as an open chat.
router.post('/:id/read', async (req, res) => {
  if (req.body?.accountId !== String(req.user._id)) return res.sendStatus(403);
  const conv = await loadConversation(req, res, '_id');
  if (!conv) return;
  const { markSeen } = require('../socket');
  await markSeen(String(req.user._id), String(conv._id));
  res.json({ ok: true });
});

// POST /api/conversations/:id/messages { type, text, media, replyTo, clientId, momentRef? }
router.post('/:id/messages', async (req, res) => {
  if (req.body?.accountId !== undefined && req.body.accountId !== String(req.user._id)) return res.sendStatus(403);
  const conv = await loadConversation(req, res, 'participants isGroup admins onlyAdminsCanSend name clearedAt disappearSeconds');
  if (!conv) return;

  // Resolve forwarded content from the sender's visible history. Do not forward
  // private metadata such as the original sender, quoted replies or moment refs.
  const source = req.body.forwardFrom;
  let content = req.body;
  if (source) {
    if (![source.conversationId,source.messageId].every(id=>typeof id==='string' && mongoose.isValidObjectId(id))) {
      return res.status(400).json({message:'Invalid message reference'});
    }
    const original = await Conversation.findOne({_id:source.conversationId, participants:req.user._id})
      .select('clearedAt').lean();
    content = original && await Message.findOne({
      ...visibleFilter(original,req.user._id), _id:source.messageId, type:{$ne:'system'},
      deletedForEveryone:false, viewOnce:{$ne:true},
    }).select('type text media').lean();
    if (!content) return res.status(404).json({message:'This message is no longer available'});
  }
  const type = ['text', 'image', 'video', 'audio', 'document'].includes(content.type) ? content.type : 'text';
  const text = String(content.text || '').slice(0, 8000);
  const media = type === 'text' ? null : content.media;

  if (type === 'text' && !text.trim()) return res.status(400).json({ message: 'Message is empty' });
  if (type !== 'text' && (!media || typeof media.url !== 'string' || !media.url.startsWith('https://res.cloudinary.com/'))) {
    return res.status(400).json({ message: 'Upload the file first' });
  }

  let replyTo = null;
  if (!source && req.body.replyTo && mongoose.isValidObjectId(req.body.replyTo)) {
    const exists = await Message.exists({ _id: req.body.replyTo, conversation: conv._id });
    if (exists) replyTo = req.body.replyTo;
  }
  const clientId = typeof req.body.clientId === 'string' && req.body.clientId ? req.body.clientId.slice(0, 64) : undefined;

  // ---------- Group ----------
  if (conv.isGroup) {
    if (conv.onlyAdminsCanSend && !(conv.admins || []).some((a) => String(a) === String(req.user._id))) {
      return res.status(403).json({ message: 'Only admins can send messages in this group' });
    }
    const { message, created } = await createGroupMessage({ conversation: conv, sender: req.user, type, text: text.trim(), media, replyTo, clientId, forwarded: Boolean(source), viewOnce: !source && req.body.viewOnce === true });
    return res.status(created ? 201 : 200).json({ message });
  }

  // ---------- One-to-one ----------
  const recipientId = conv.participants.find((p) => String(p) !== String(req.user._id));
  const recipient = await User.findById(recipientId).select('isDeleted isBot blocked').lean();
  if (!recipient || recipient.isDeleted) return res.status(410).json({ message: 'This account has been deleted' });
  if ((req.user.blocked || []).some((id) => String(id) === String(recipient._id))) {
    return res.status(403).json({ message: 'Unblock this contact to send a message' });
  }
  if ((recipient.blocked || []).some((id) => String(id) === String(req.user._id))) {
    return res.status(403).json({ message: 'You cannot message this contact' });
  }

  let momentRef = null;
  const ref = !source && req.body.momentRef;
  if (ref && typeof ref === 'object' && mongoose.isValidObjectId(ref.momentId)) {
    momentRef = {
      momentId: ref.momentId,
      type: ['text', 'image', 'video'].includes(ref.type) ? ref.type : 'text',
      text: String(ref.text || '').slice(0, 200),
      thumb: typeof ref.thumb === 'string' && ref.thumb.startsWith('https://') ? ref.thumb : '',
    };
  }

  const { message, created } = await createAndDispatch({
    conversation: conv,
    sender: req.user,
    recipient,
    type,
    text: text.trim(),
    media,
    replyTo,
    momentRef,
    clientId,
    forwarded: Boolean(source), viewOnce: !source && req.body.viewOnce === true,
  });

  res.status(created ? 201 : 200).json({ message });

  if (created && recipient.isBot) replyToUser(conv, req.user).catch((e) => console.error(e));
});

// DELETE /api/conversations/:id/messages -> clear chat for me
router.delete('/:id/messages', async (req, res) => {
  const conv = await loadConversation(req, res);
  if (!conv) return;
  const now = new Date();
  const me = req.user._id;
  const visible = visibleFilter(conv, me);
  const savingStars = req.query.deleteStarred !== 'true' && await Message.exists({
    ...visible, starredBy: me, deletedForEveryone: false, viewOnce: { $ne: true },
  });
  if (savingStars) {
    // Preserve the existing join/clear cutoff. An unstar later must not hide the kept message.
    await Message.updateMany({
      ...visible, createdAt: { ...visible.createdAt, $lte: now },
      $or: [{ starredBy: { $ne: me } }, { deletedForEveryone: true }],
    }, { $addToSet: { deletedFor: me } });
  } else {
    conv.clearedAt.set(String(me), now);
    await conv.save();
    await Message.updateMany({ conversation: conv._id, starredBy: me, createdAt: { $lte: now } },
      { $pull: { starredBy: me } });
  }
  require('../realtime').emitToUser(me, 'conversation:cleared', { conversationId: String(conv._id) });
  if (conv.pinnedMessage) {
    const { emitToUser } = require('../realtime');
    emitToUser(req.user._id, 'conversation:pin', { conversationId: String(conv._id) });
  }
  // Clearing also marks everything as read for me
  if (conv.isGroup) {
    await Message.updateMany(
      { conversation: conv._id, sender: { $ne: req.user._id }, 'readBy.user': { $ne: req.user._id } },
      { $push: { readBy: { user: req.user._id, at: now } } }
    );
  } else {
    await Message.updateMany({ conversation: conv._id, recipient: req.user._id, seenAt: null }, { $set: { seenAt: now } });
  }
  res.json({ ok: true });
});

module.exports = router;
