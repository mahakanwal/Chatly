const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { totp, verify } = require('../src/services/adminAuth');
const { restricted } = require('../src/services/moderation');

test('TOTP matches RFC 6238 truncated to six digits', () => {
  assert.equal(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082');
});
test('two factors are required, a used code cannot be replayed', async () => {
  const salt = crypto.randomBytes(16).toString('hex');
  process.env.ADMIN_HASH = salt + ':' + crypto.scryptSync('test', salt, 64).toString('hex');
  process.env.ADMIN_TOTP = 'A'.repeat(32);
  const code = totp(process.env.ADMIN_TOTP, Math.floor(Date.now() / 30000));
  assert.equal(await verify('test', ''), false);
  assert.equal(await verify('wrong', code), false);
  assert.equal(await verify('test', code), true);
  assert.equal(await verify('test', code), false);
});
test('suspension expires and a ban remains until removed', () => {
  assert.ok(!restricted({}));
  assert.ok(restricted({ suspendedUntil: new Date(Date.now() + 60000) }));
  assert.ok(!restricted({ suspendedUntil: new Date(0) }));
  assert.ok(restricted({ banned: true, suspendedUntil: new Date(0) }));
});
test('mobile owner access requires the enabled, verified account', () => {
  const { isOwner } = require('../src/services/owner');
  const owner = { email: 'owner@example.test', emailVerified: true };
  process.env.ADMIN_OWNER_EMAIL = owner.email;
  process.env.ADMIN_ENABLED = 'false';
  assert.equal(isOwner(owner), false);
  process.env.ADMIN_ENABLED = 'true';
  assert.ok(isOwner(owner));
  for (const change of [{ emailVerified: false }, { email: 'other@example.test' }, { isDeleted: true }, { isBot: true }]) {
    assert.equal(isOwner({ ...owner, ...change }), false);
  }
});
