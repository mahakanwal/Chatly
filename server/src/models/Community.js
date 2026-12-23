const { Schema, model, Types } = require('mongoose');

// Explicit members and linked group participants share announcements.
const communitySchema = new Schema(
  {
    name: { type: String, trim: true, maxlength: 60, required: true },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    avatar: { type: String, default: '' },
    avatarPublicId: { type: String, default: '' },
    owner: { type: Types.ObjectId, ref: 'User', required: true },
    admins: [{ type: Types.ObjectId, ref: 'User' }],
    // Shareable join link code (created the first time an admin asks for the link)
    inviteCode: { type: String, unique: true, sparse: true },
    excluded: [{ type: Types.ObjectId, ref: 'User' }],
    members: [{ type: Types.ObjectId, ref: 'User' }],
    groups: [{ type: Types.ObjectId, ref: 'Conversation' }],
  },
  { timestamps: true }
);

module.exports = model('Community', communitySchema);