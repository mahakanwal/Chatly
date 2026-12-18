const express = require('express');
const crypto = require('node:crypto');
const { rateLimit } = require('express-rate-limit');
const { isObjectIdOrHexString: valid } = require('mongoose');
const User = require('../models/User');
const Report = require('../models/Report');
const Call = require('../models/Call');
const Message = require('../models/Message');
const { Event } = require('../services/moderation');
const { verify } = require('../services/adminAuth');
const { disconnectUser } = require('../realtime');
const router = express.Router();
const day = 86400000;
const accounts = { isDeleted: { $ne: true }, isBot: { $ne: true } };
const fields = 'name username createdAt lastSeen online banned suspendedUntil emailVerified';
const audit = (action, target, note) => Event.create({ kind: 'audit', action, target, note });
let session;
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if (!req.secure && (process.env.RENDER || process.env.NODE_ENV === 'production')) return res.sendStatus(403);
  if (req.method !== 'GET' && (!req.is('application/json') || req.get('X-Chatly') !== 'admin')) return res.sendStatus(403);
  next();
});
router.use(express.static(require('node:path').join(__dirname, '../../admin')));
router.use(express.json({ limit: '2kb' }));
const limit = rateLimit({ windowMs: 900000, limit: 8, skipSuccessfulRequests: true });
router.post('/login', limit, async (req, res) => {
  if (!await verify(req.body?.password, req.body?.code)) {
    await audit('Login rejected');
    return res.sendStatus(401);
  }
  await audit('Signed in');
  session = { token: crypto.randomBytes(32).toString('hex'), expires: Date.now() + 3600000 };
  if (req.user) {
    session.owner = String(req.user._id);
    return res.json({ token: session.token, expires: session.expires });
  }
  res.cookie('chatlyOwner', session.token, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/admin', maxAge: 3600000 });
  res.json({ ok: true });
});
router.use((req, res, next) => {
  if (req.user) {
    if (!session || session.owner !== String(req.user._id) || session.expires <= Date.now() ||
        req.get('X-Owner-Session') !== session.token) return res.sendStatus(401);
    return next();
  }
  if (!session || session.owner || session.expires <= Date.now() ||
      !(req.headers.cookie || '').split(/;\s*/).includes('chatlyOwner=' + session.token)) return res.sendStatus(401);
  next();
});
router.post('/logout', async (req, res) => {
  session = null;
  res.clearCookie('chatlyOwner', { path: '/admin' });
  await audit('Signed out');
  res.json({ ok: true });
});

async function stats() {
  const today = Math.floor(Date.now() / day) * day;
  const since = new Date(today - 29 * day);
  const date = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } };
  const [users, online, messages, images, calls, reports, joins, active] = await Promise.all([
    User.countDocuments(accounts), User.countDocuments({ ...accounts, online: true }),
    Message.countDocuments({ type: { $ne: 'system' } }), Message.countDocuments({ type: 'image' }),
    Call.countDocuments({}), Report.countDocuments({ status: 'open' }),
    User.aggregate([{ $match: { ...accounts, createdAt: { $gte: since } } }, { $group: { _id: date, n: { $sum: 1 } } }]),
    Message.aggregate([{ $match: { createdAt: { $gte: since }, type: { $ne: 'system' } } },
      { $group: { _id: { date, sender: '$sender' } } },
      { $lookup: { from: 'users', localField: '_id.sender', foreignField: '_id', as: 'u' } },
      { $match: { 'u.isBot': { $ne: true }, 'u.isDeleted': { $ne: true }, 'u.0': { $exists: true } } },
      { $group: { _id: '$_id.date', n: { $sum: 1 } } }]).option({ maxTimeMS: 8000 }),
  ]);
  const days = Array.from({ length: 30 }, (_, i) => {
    const key = new Date(+since + i * day).toISOString().slice(0, 10);
    return { date: key, joins: joins.find(x => x._id === key)?.n || 0, active: active.find(x => x._id === key)?.n || 0 };
  });
  return { users, online, messages, images, calls, reports, days, at: new Date() };
}
let cached, until = 0;
router.get('/stats', async (req, res) => {
  if (Date.now() >= until) {
    until = Date.now() + 60000;
    cached = stats().catch(err => { until = 0; throw err; });
  }
  res.json(await cached);
});
router.get('/users', async (req, res) => {
  const term = String(req.query.q || '').trim().slice(0, 80);
  const query = { ...accounts };
  if (term) {
    const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [{ name: pattern }, { username: pattern }, { email: term.toLowerCase() }, { phone: term }];
    if (valid(term)) query.$or.push({ _id: term });
  }
  if (valid(req.query.before)) query._id = { $lt: req.query.before };
  res.json(await User.find(query).select(fields).sort({ _id: -1 }).limit(30).lean());
});
router.get('/users/:id', async (req, res) => {
  const id = req.params.id;
  const user = valid(id) && await User.findOne({ ...accounts, _id: id }).select(fields + ' email phone').lean();
  if (!user) return res.sendStatus(404);
  await audit('Viewed account', user._id);
  const [events, messages, calls] = await Promise.all([
    Event.find({ target: id }).sort({ at: -1 }).limit(20),
    Message.find({ sender: id, type: { $ne: 'system' } }).select('type createdAt').sort({ createdAt: -1 }).limit(15),
    Call.find({ caller: id }).select('callType createdAt').sort({ createdAt: -1 }).limit(10),
  ]);
  res.json({ user, events, messages, calls });
});
router.post('/users/:id', async (req, res) => {
  const { action, reason } = req.body || {};
  const id = req.params.id;
  if (!valid(id) || !['ban', 'suspend', 'restore'].includes(action) || typeof reason !== 'string' ||
      !reason.trim() || reason.length > 300) return res.sendStatus(400);
  const query = { ...accounts, _id: id };
  if (process.env.ADMIN_OWNER_EMAIL) query.email = { $ne: process.env.ADMIN_OWNER_EMAIL.trim().toLowerCase() };
  if (action === 'suspend') query.banned = { $ne: true };
  if (!await User.exists(query)) return res.sendStatus(404);
  await audit('Requested ' + action, id, reason.trim());
  const result = await User.updateOne(query, { $set: { banned: action === 'ban',
    suspendedUntil: action === 'suspend' ? new Date(Date.now() + day) : null } });
  if (!result.matchedCount) return res.sendStatus(409);
  if (action !== 'restore') disconnectUser(id);
  await audit('Applied ' + action, id);
  until = 0;
  res.json({ ok: true });
});
router.get('/reports', async (req, res) => {
  const query = { status: req.query.closed ? 'reviewed' : 'open' };
  if (valid(req.query.before)) query._id = { $lt: req.query.before };
  const reports = await Report.find(query).sort({ _id: -1 }).limit(30).lean();
  await audit('Viewed reports', undefined, reports.map(r => r._id).join(','));
  res.json(reports);
});
router.post('/reports/:id', async (req, res) => {
  if (!valid(req.params.id)) return res.sendStatus(400);
  const status = req.body?.closed === true ? 'reviewed' : 'open';
  const report = await Report.findById(req.params.id);
  if (!report) return res.sendStatus(404);
  await audit('Set report to ' + status, report.reported, String(report._id));
  report.status = status;
  await report.save();
  until = 0;
  res.json({ ok: true });
});
router.get('/events', async (req, res) => {
  const kind = req.query.kind === 'alert' ? 'alert' : 'audit';
  res.json(await Event.find({ kind }).sort({ at: -1 }).limit(100).lean());
});
module.exports = router;
