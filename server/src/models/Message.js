const { Schema, model, Types } = require('mongoose');

const mediaSchema = new Schema(
  {
    url: String,
    publicId: String,
    resourceType: String,
    name: String,
    size: Number,
    mimeType: String,
    duration: Number, // seconds (audio/video)
    width: Number,
    height: Number,
    thumbnail: String,
  },
  { _id: false }
);

const messageSchema = new Schema(
  {
    conversation: { type: Types.ObjectId, ref: 'Conversation', required: true, index: true },
    sender: { type: Types.ObjectId, ref: 'User', required: true },
    // One-to-one chats only (null in groups)
    recipient: { type: Types.ObjectId, ref: 'User', default: null, index: true },
    type: {
      type: String,
      // "system" = group events ("Ali added Sara")
      enum: ['text', 'image', 'video', 'audio', 'document', 'system'],
      default: 'text',
    },
    text: { type: String, default: '', maxlength: 8000 },
    media: { type: mediaSchema, default: null },
    replyTo: { type: Types.ObjectId, ref: 'Message', default: null },
    status: { type: String, enum: ['sent', 'delivered', 'seen'], default: 'sent', index: true },
    deliveredAt: Date,
    seenAt: Date,
    expiresAt: { type:Date, expires:0 },
    deletedForEveryone: { type: Boolean, default: false },
    deletedFor: [{ type: Types.ObjectId, ref: 'User' }],
    starredBy: [{ type: Types.ObjectId, ref: 'User' }],
    // Groups: who received / read the message (status turns delivered / seen when everyone has)
    // Preserve the audience across later group joins and exits.
    groupRecipients: { type: [Types.ObjectId], default: undefined, select: false },
    deliveredTo: [{ type: Types.ObjectId, ref: 'User' }],
    readBy: [
      {
        _id: false,
        user: { type: Types.ObjectId, ref: 'User' },
        at: { type: Date, default: Date.now },
      },
    ],
    // Reply to someone's Moment (shown as a small quote in the chat)
    momentRef: {
      type: new Schema({ momentId: Types.ObjectId, type: String, text: String, thumb: String }, { _id: false }),
      default: null,
    },
    // View Once: if true, the content is hidden in lists/previews and is only
    // revealed once per recipient via POST /messages/:id/view-once, after which
    // that recipient can never see it again (added to deletedFor for them).
    viewOnce: { type: Boolean, default: false },
    viewedOnceBy: [
      {
        _id: false,
        user: { type: Types.ObjectId, ref: 'User' },
        at: { type: Date, default: Date.now },
      },
    ],
    // One reaction per user (tap the same emoji again to remove it, tap another to change it)
    reactions: [
      {
        _id: false,
        user: { type: Types.ObjectId, ref: 'User' },
        emoji: { type: String, maxlength: 16 },
        at: { type: Date, default: Date.now },
      },
    ],
    // Id generated on the device for optimistic UI de-duplication
    clientId: { type: String, index: true },
    deduplicated: Boolean,
    forwarded: Boolean,
  },
  { timestamps: true }
);

// MongoDB's TTL monitor runs asynchronously. Hide expired content immediately.
messageSchema.pre(['find','findOne','findOneAndUpdate','countDocuments'], function() {
  this.and([{ $or:[{ expiresAt:null }, { expiresAt:{ $gt:new Date() } }] }]);
});
messageSchema.index({ conversation: 1, createdAt: -1 });
messageSchema.index({ starredBy: 1, _id: -1 });
messageSchema.index({ conversation: 1, createdAt: -1, _id: -1 });
messageSchema.index({ recipient: 1, seenAt: 1, deletedForEveryone: 1, conversation: 1 });
// Older releases could write duplicate IDs. Index new sends without rewriting history.
messageSchema.index(
  { conversation: 1, sender: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { deduplicated: true } }
);

messageSchema.index({ 'media.publicId': 1 }, { sparse:true });
messageSchema.index({ createdAt: -1, sender: 1, type: 1 });
module.exports = model('Message', messageSchema);
