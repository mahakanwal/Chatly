const { Schema, model } = require('mongoose');

const userSchema = new Schema(
  {
    // Account identity: e-mail + unique username. The phone number is optional and NOT verified.
    email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    username: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    passwordHash: { type: String, select: false },
    emailVerified: { type: Boolean, default: false },
    phone: { type: String, unique: true, sparse: true, index: true },
    name: { type: String, trim: true, maxlength: 50, default: '' },
    about: { type: String, trim: true, maxlength: 140, default: 'Available' },
    avatar: { type: String, default: '' },
    avatarPublicId: { type: String, default: '' },
    isBot: { type: Boolean, default: false },
    online: { type: Boolean, default: false },
    lastSeen: { type: Date, default: Date.now },
    pushTokens: { type: [String], default: [] },
    archivedChats: [{ type: Schema.Types.ObjectId, ref: 'Conversation' }],
    pinnedChats: [{ type: Schema.Types.ObjectId, ref: 'Conversation' }],
    mutedChats: [{ type: Schema.Types.ObjectId, ref: 'Conversation' }],
    // Only a device that created the Android channel should receive pushes on it.
    chatTones: { type: [new Schema({ conversation: Schema.Types.ObjectId, token: String }, { _id: false })], default: [], select: false },
    blocked: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Chats the user starred for the Favourites filter on the Chats screen
    favourites: [{ type: Schema.Types.ObjectId, ref: 'Conversation' }],
    banned: Boolean,
    suspendedUntil: Date,
    isDeleted: { type: Boolean, default: false },

    // ---------- Settings ----------
    // Chat wallpaper: '' = default, 'color:#RRGGBB' = solid colour, 'preset:name' or an image URL
    wallpaper: { type: String, default: '' },
    wallpaperPublicId: { type: String, default: '' },
    wallpaperOpacity: { type: Number, min: 0, max: 100, default: 100 },
    sentBubble: { type: String, default: '' },
    receivedBubble: { type: String, default: '' },
    // Privacy
    hideLastSeen: { type: Boolean, default: false },
    readReceipts: { type: Boolean, default: true },
    // Notifications
    notifyMessages: { type: Boolean, default: true },
    notifyGroups: { type: Boolean, default: true },
    notifyMoments: { type: Boolean, default: false },
  },
  { timestamps: true }
);

/** Profile other people see. Respects "hide last seen & online". */
userSchema.methods.toPublic = function toPublic() {
  if (this.isDeleted) {
    return { _id: this._id, phone: '', username: '', name: 'Deleted account', about: '', avatar: '', isBot: false, isDeleted: true, online: false, lastSeen: null };
  }
  const hidden = !this.isBot && Boolean(this.hideLastSeen);
  return {
    _id: this._id,
    phone: this.isBot ? '' : this.phone || '',
    username: this.username || '',
    name: this.name,
    about: this.about,
    avatar: this.avatar,
    isBot: this.isBot,
    online: this.isBot ? true : hidden ? false : this.online,
    lastSeen: hidden ? null : this.lastSeen,
    lastSeenHidden: hidden,
  };
};

/** Full profile + settings, only ever sent to the account owner. */
userSchema.methods.toSelf = function toSelf() {
  return {
    ...this.toPublic(),
    email: this.email || '',
    emailVerified: Boolean(this.emailVerified),
    adminAvailable: require('../services/owner').isOwner(this),
    online: this.online,
    lastSeen: this.lastSeen,
    wallpaper: this.wallpaper || '',
    wallpaperOpacity: this.wallpaperOpacity ?? 100,
    sentBubble: this.sentBubble || '',
    receivedBubble: this.receivedBubble || '',
    hideLastSeen: Boolean(this.hideLastSeen),
    readReceipts: this.readReceipts !== false,
    notifyMessages: this.notifyMessages !== false,
    notifyGroups: this.notifyGroups !== false,
    notifyMoments: Boolean(this.notifyMoments),
  };
};

module.exports = model('User', userSchema);