const { Schema, model } = require('mongoose');
const { createHash } = require('node:crypto');

const events = new Schema({
  kind: String, action: String, target: Schema.Types.ObjectId, note: String,
  at: { type: Date, default: Date.now, expires: '90d' },
});
events.index({ kind: 1, at: -1 });
const Event = model('SafetyEvent', events);
const restricted = user => user.banned || user.suspendedUntil > new Date();

// Single-instance heuristic. Keep only short-lived hashes, never unreported content.
const windows = new Map();
function observe(doc, sender) {
  if (process.env.ADMIN_ENABLED !== 'true' || sender?.isBot || doc.viewOnce || doc.type === 'system') return;
  const id = String(doc.sender);
  const now = Date.now();
  let w = windows.get(id);
  if (!w || now >= w.until) {
    if (windows.size >= 5000) windows.delete(windows.keys().next().value);
    w = { until: now + 60000, count: 0, contacts: new Set(), copies: new Map(), alerts: new Set() };
    windows.set(id, w);
  }
  const text = (doc.text || '').trim().toLowerCase();
  const flag = action => {
    if (w.alerts.has(action)) return;
    w.alerts.add(action);
    Event.create({ kind: 'alert', target: doc.sender, action }).catch(() => console.warn('Alert storage unavailable'));
  };
  if (doc.recipient && sender?.createdAt && now - sender.createdAt.getTime() < 86400000 && w.contacts.size < 5) {
    w.contacts.add(String(doc.recipient));
    if (w.contacts.size === 5) flag('New account contacted five people in one minute');
  }
  if (++w.count >= 40) flag('40 messages in one minute');
  if (/https?:\/\/(?:[^/\s]*@|xn--|[^/\s]+\.xn--|(?:\d{1,3}\.){3}\d{1,3}\b)|(?:https?:\/\/)?(?:bit\.ly|tinyurl\.com)\//i.test(text)) flag('Unusual or shortened link');
  if (text.length >= 12 && w.count <= 40) {
    const hash = createHash('sha256').update(text).digest('hex');
    const rooms = w.copies.get(hash) || new Set();
    rooms.add(String(doc.conversation));
    w.copies.set(hash, rooms);
    if (rooms.size >= 5) flag('Same text in five chats');
  }
}
module.exports = { Event, restricted, observe };
