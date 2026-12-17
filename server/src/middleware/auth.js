const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');

// Parse the shared signing key once, but still verify every token and expiration.
const signingKey = require('node:crypto').createSecretKey(Buffer.from(config.jwtSecret));

function signToken(userId) {
  return jwt.sign({ id: String(userId) }, signingKey, { expiresIn: config.jwtExpiresIn });
}

function verifyToken(token) {
  return jwt.verify(token, signingKey, { algorithms: ['HS256'] });
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Not authenticated' });
  try {
    const { id } = verifyToken(token);
    // Only message reads/sends use a plain profile. Account and settings routes need a document.
    const messageRequest = req.baseUrl.endsWith('/conversations') &&
      (req.method === 'GET' || req.method === 'POST') && /^\/[a-f0-9]{24}\/messages\/?$/i.test(req.path);
    const query = User.findById(id);
    const user = messageRequest
      ? await query.select('name phone createdAt blocked isBot isDeleted banned suspendedUntil').lean()
      : await query;
    if (!user || user.isBot || user.isDeleted || require('../services/moderation').restricted(user)) return res.status(401).json({ message: 'Account not found' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: 'Session expired, please log in again' });
  }
}

module.exports = { requireAuth, signToken, verifyToken };
