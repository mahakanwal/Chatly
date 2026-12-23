const router = require('express').Router();
const mongoose = require('mongoose');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const { emitToUser } = require('../realtime');
const { destroy } = require('../services/storage');
const { visibleFilter } = require('../services/conversations');
const { serialize } = require('../services/messages');
const User = require('../models/User');

const canStar = { deletedForEveryone: false, viewOnce: { $ne: true }, type: { $ne: 'system' } };

router.patch('/:id/star', async (req, res) => {
  const me = req.user._id;
  const { conversationId, starred } = req.body || {};
  if (typeof starred !== 'boolean' || typeof conversationId !== 'string' ||
    !mongoose.isValidObjectId(conversationId) || !mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid star request' });
  }
  const conv = await Conversation.findOne({ _id:conversationId, participants:me }).select('clearedAt').lean();
  if (!conv) return res.status(404).json({ message:'Chat not found' });
  const result = await Message.updateOne({
    ...visibleFilter(conv, me), ...canStar, _id:req.params.id, $or:[{expiresAt:null},{expiresAt:{$gt:new Date()}}],
  }, { [starred ? '$addToSet' : '$pull']: { starredBy:me } });
  if (!result.matchedCount) return res.status(404).json({ message:'Message unavailable' });
  const event = { conversationId, messageId:req.params.id, starred };
  emitToUser(me, 'message:starred', event);
  res.json(event);
});

router.get('/:id/info', async (req,res) => {
  const me = req.user._id;
  const { conversationId } = req.query;
  if (typeof conversationId !== 'string' || !mongoose.isValidObjectId(conversationId) ||
      !mongoose.isValidObjectId(req.params.id)) return res.sendStatus(400);
  const chat = await Conversation.findOne({_id:conversationId, participants:me})
    .select('participants isGroup isAI clearedAt').lean();
  const unavailable = () => res.status(404).json({message:'Message unavailable'});
  if (!chat || chat.isAI) return unavailable();
  const msg = await Message.findOne({
    ...visibleFilter(chat, me), _id:req.params.id, sender:me,
    type:{$ne:'system'}, deletedForEveryone:false,
  }).select('createdAt expiresAt recipient groupRecipients readBy deliveredTo status seenAt deliveredAt').lean();
  if (!msg) return unavailable();

  const reads = new Map((msg.readBy || []).map(r=>[String(r.user),r.at]));
  const delivered = new Set((msg.deliveredTo || []).map(String));
  const legacy = chat.isGroup && !msg.groupRecipients;
  const recipients = chat.isGroup ? msg.groupRecipients || [
    ...chat.participants.filter(id=>!(chat.clearedAt?.[String(id)] >= msg.createdAt)),
    ...reads.keys(),
  ] : [msg.recipient];
  const ids = [...new Set(recipients.filter(Boolean).map(String))].filter(id=>id!==String(me));
  const people = await User.find({_id:{$in:ids}}).select('name username isDeleted readReceipts').lean();
  const byId = new Map(people.map(u=>[String(u._id),u]));
  const rows = ids.map(id=>{
    const person = byId.get(id);
    const name = !person || person.isDeleted ? 'Deleted account' : person.name || person.username || 'Member';
    if (chat.isGroup) return {id,name,seenAt:reads.get(id) || null, delivered:delivered.has(id) || reads.has(id)};
    // A private read clears the unread badge but never upgrades the sender's receipt.
    const enabled = req.user.readReceipts !== false && person?.readReceipts !== false;
    return {id,name,seenAt:enabled && msg.status==='seen' ? msg.seenAt : null,
      hidden:!enabled, deliveredAt:msg.deliveredAt, delivered:msg.status!=='sent'};
  });
  res.json({rows, legacy, isGroup:chat.isGroup, sentAt:msg.createdAt, expiresAt:msg.expiresAt});
});

router.get('/starred', async (req, res) => {
  const me = req.user._id;
  const { conversationId, before } = req.query;
  const filter = { ...canStar, starredBy:me, deletedFor:{ $ne:me } };
  if ([conversationId, before].some(v => v !== undefined && (typeof v !== 'string' || !mongoose.isValidObjectId(v)))) {
    return res.status(400).json({ message:'Invalid starred messages filter' });
  }
  if (conversationId) filter.conversation = conversationId;
  if (before) filter._id = { $lt:before };
  const rows = await Message.find(filter).select('-replyTo').sort({ _id:-1 }).limit(41).lean();
  const page = rows.slice(0,40);
  const chats = await Conversation.find({ participants:me, _id:{ $in:page.map(m => m.conversation) } })
    .select('name isGroup participants clearedAt').lean();
  const byId = new Map(chats.map(c => [String(c._id),c]));
  const visible = page.filter(m => {
    const chat = byId.get(String(m.conversation));
    if (!chat) return false;
    const cutoff = visibleFilter(chat, me).createdAt?.$gt;
    return !cutoff || m.createdAt > cutoff;
  });
  const peerId = c => c.participants.find(id => String(id) !== String(me));
  const ids = [...visible.map(m => m.sender), ...chats.filter(c => !c.isGroup).map(peerId)].filter(Boolean);
  const names = await User.find({ _id:{ $in:ids } }).select('name username isDeleted').lean();
  const labels = new Map(names.map(u => [String(u._id),u.isDeleted ? 'Deleted account' : u.name || u.username]));
  const messages = visible.map(m => {
    const chat = byId.get(String(m.conversation));
    return { ...serialize(m,me), chatName:chat.isGroup ? chat.name : labels.get(String(peerId(chat))),
      senderName:String(m.sender) === String(me) ? 'You' : labels.get(String(m.sender)) };
  });
  res.json({ messages, next: rows.length > 40 ? page[39]._id : null });
});

const DELETE_FOR_EVERYONE_WINDOW_MS = 48 * 60 * 60 * 1000;

const Report = require('../models/Report');
const { rateLimit } = require('express-rate-limit');
router.post('/:id/report', rateLimit({ windowMs: 60000, limit: 10, keyGenerator: req => String(req.user._id) }), async (req, res) => {
  if (process.env.ADMIN_ENABLED !== 'true') return res.status(503).json({ message: 'Reporting is not enabled yet.' });
  const me = req.user._id;
  const missing = () => res.status(404).json({ message: 'Message unavailable' });
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return missing();
  const msg = await Message.findById(req.params.id).lean();
  if (!msg || String(msg.sender) === String(me) || msg.type === 'system' || msg.viewOnce || msg.deletedForEveryone) return missing();
  const conv = await Conversation.findOne({ _id: msg.conversation, participants: me }).select('isGroup clearedAt').lean();
  if (!conv || (!conv.isGroup && String(msg.recipient) !== String(me))) return missing();
  if (!await Message.exists({ ...visibleFilter(conv, me), _id: msg._id, deletedForEveryone: false })) return missing();
  const key = { reporter: me, message: msg._id };
  await Report.updateOne(key, { $setOnInsert: { ...key, reported: msg.sender, conversation: msg.conversation,
    reason: 'Suspicious message', status: 'open', evidence: { type: msg.type, text: msg.text, sent: msg.createdAt } } }, { upsert: true });
  res.json({ ok: true });
});

// DELETE /api/messages/:id?scope=me|everyone
router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Message not found' });
  const msg = await Message.findById(req.params.id);
  const me = String(req.user._id);
  if (!msg) return res.status(404).json({ message: 'Message not found' });
  const conv = await Conversation.findById(msg.conversation).select('participants isGroup pinnedMessage');
  const isMember = conv && conv.participants.some((p) => String(p) === me);
  if (!isMember || (!conv.isGroup && String(msg.sender) !== me && String(msg.recipient) !== me)) {
    return res.status(404).json({ message: 'Message not found' });
  }
  if (msg.type === 'system' && req.query.scope === 'everyone') {
    return res.status(400).json({ message: 'This message cannot be deleted for everyone' });
  }

  const scope = req.query.scope === 'everyone' ? 'everyone' : 'me';

  if (scope === 'me') {
    await Message.updateOne({ _id: msg._id }, { $addToSet: { deletedFor: req.user._id }, $pull: { starredBy: req.user._id } });
    if (String(conv.pinnedMessage) === String(msg._id)) {
      emitToUser(me, 'conversation:pin', { conversationId: String(conv._id) });
    }
    return res.json({ ok: true });
  }

  if (String(msg.sender) !== me) return res.status(403).json({ message: 'You can only delete your own messages for everyone' });
  if (Date.now() - msg.createdAt.getTime() > DELETE_FOR_EVERYONE_WINDOW_MS) {
    return res.status(400).json({ message: 'This message is too old to delete for everyone' });
  }

  const attachment = msg.media;
  msg.deletedForEveryone = true;
  msg.starredBy = [];
  msg.text = '';
  msg.media = null;
  await msg.save();
  // Forwarded messages share the uploaded file until the last copy is deleted.
  if (attachment?.publicId && !await Message.exists({'media.publicId':attachment.publicId})) {
    destroy(attachment.publicId, attachment.resourceType);
  }

  await Conversation.updateOne({ _id: msg.conversation, pinnedMessage: msg._id }, { $unset: { pinnedMessage: 1 } });
  const payload = { conversationId: String(msg.conversation), messageId: String(msg._id) };
  conv.participants.forEach((p) => emitToUser(p, 'message:deleted', payload));

  // Keep conversation preview accurate
  await Conversation.updateOne({ _id: msg.conversation }, { $set: { updatedAt: new Date() } });
  res.json({ ok: true });
});

const REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '🙏', '👍', '🔥', '😍'];
const serializeReactions = (list) => (list || []).map((r) => ({ user: String(r.user), emoji: r.emoji, at: r.at }));

// POST /api/messages/:id/react { emoji } -> toggle: same emoji removes, another replaces
router.post('/:id/react', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Message not found' });
  const emoji = String(req.body.emoji || '');
  if (!REACTION_EMOJIS.includes(emoji)) return res.status(400).json({ message: 'Choose a reaction' });
  const msg = await Message.findById(req.params.id);
  if (!msg || msg.deletedForEveryone || msg.type === 'system') return res.status(404).json({ message: 'Message not found' });
  const conv = await Conversation.findById(msg.conversation).select('participants');
  const me = String(req.user._id);
  if (!conv || !conv.participants.some((p) => String(p) === me)) return res.status(404).json({ message: 'Message not found' });
  if ((msg.deletedFor || []).some((id) => String(id) === me)) return res.status(404).json({ message: 'Message not found' });

  const reactions = msg.reactions || [];
  const mine = reactions.find((r) => String(r.user) === me);
  if (mine && mine.emoji === emoji) msg.reactions = reactions.filter((r) => String(r.user) !== me);
  else if (mine) mine.emoji = emoji, (mine.at = new Date());
  else msg.reactions = [...reactions, { user: req.user._id, emoji, at: new Date() }];
  await msg.save();

  const payload = { conversationId: String(msg.conversation), messageId: String(msg._id), reactions: serializeReactions(msg.reactions) };
  conv.participants.forEach((p) => emitToUser(p, 'message:reacted', payload));
  res.json({ reactions: payload.reactions });
});

// POST /api/messages/:id/view-once -> reveal a View Once message exactly once.
// The caller must be a conversation member, must not be the sender, and must
// not have viewed it before. On success the full content is returned AND the
// message is immediately hidden for this user (deletedFor), so it can never
// be fetched again — not by re-opening, not by reloading the chat, not by
// forwarding (the content is never in a list payload). The sender is told
// via socket 'message:viewed-once' so their bubble can flip to "Opened".
router.post('/:id/view-once', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Message not found' });
  const msg = await Message.findById(req.params.id).select('conversation sender type viewOnce deletedForEveryone viewedOnceBy');
  if (!msg || msg.deletedForEveryone || msg.type === 'system' || !msg.viewOnce) {
    return res.status(404).json({ message: 'Message not found' });
  }
  const me = String(req.user._id);
  const conv = await Conversation.findById(msg.conversation).select('participants isGroup clearedAt');
  if (!conv || !conv.participants.some((id) => String(id) === me)) {
    return res.status(404).json({ message: 'Message not found' });
  }
  if (String(msg.sender) === me) {
    // Sender never sees the content, only whether anyone opened it.
    return res.json({ viewOnce: true, opened: (msg.viewedOnceBy || []).length > 0, viewedOnceBy: (msg.viewedOnceBy || []).map((v) => String(v.user || v)) });
  }
  const viewer = req.user._id;
  const receipt = { user: viewer, at: new Date() };
  // Evaluate every list against the current document, including concurrent group opens.
  const update = {
    viewedOnceBy: { $concatArrays: [{ $ifNull: ['$viewedOnceBy', []] }, [receipt]] },
    deletedFor: { $setUnion: [{ $ifNull: ['$deletedFor', []] }, [viewer]] },
  };
  if (conv.isGroup) {
    update.readBy = {
      $cond: [
        { $in: [viewer, { $ifNull: ['$readBy.user', []] }] },
        '$readBy',
        { $concatArrays: [{ $ifNull: ['$readBy', []] }, [receipt]] },
      ],
    };
  } else {
    update.seenAt = { $ifNull: ['$seenAt', receipt.at] };
  }
  const opened = await Message.findOneAndUpdate(
    {
      ...visibleFilter(conv, viewer),
      _id: msg._id,
      viewOnce: true,
      deletedForEveryone: { $ne: true },
      'viewedOnceBy.user': { $ne: viewer },
    },
    [{ $set: update }],
    { new: true }
  );
  if (!opened) {
    return res.status(410).json({ message: 'This message has already been viewed' });
  }
  emitToUser(msg.sender, 'message:viewed-once', {
    conversationId: String(msg.conversation),
    messageId: String(msg._id),
    viewerId: me,
  });
  // Full content, returned only here — never in list/socket payloads.
  res.json({
    message: {
      _id: msg._id,
      conversation: msg.conversation,
      sender: msg.sender,
      type: opened.type,
      text: opened.text,
      media: opened.media,
      viewOnce: true,
      createdAt: opened.createdAt,
    },
  });
});

module.exports = router;
