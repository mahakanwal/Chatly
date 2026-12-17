const crypto = require('node:crypto');
const derive = require('node:util').promisify(crypto.scrypt);
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function totp(secret, step) {
  const bits = Array.from(secret, c => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac('sha1', key).update(counter).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}

let lastStep = -1;
async function verify(password, code) {
  const hash = process.env.ADMIN_HASH || '';
  const secret = process.env.ADMIN_TOTP || '';
  if (!/^[A-Z2-7]{32}$/.test(secret) || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash) ||
      typeof password !== 'string' || typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const [salt, value] = hash.split(':');
  const candidate = await derive(password, salt, 64);
  if (!crypto.timingSafeEqual(candidate, Buffer.from(value, 'hex'))) return false;
  const now = Math.floor(Date.now() / 30000);
  const step = [now, now - 1, now + 1].find(n => n > lastStep && totp(secret, n) === code);
  if (!step) return false;
  lastStep = step;
  return true;
}

if (require.main === module) {
  const password = crypto.randomBytes(24).toString('base64url');
  const salt = crypto.randomBytes(16).toString('hex');
  const secret = Array.from(crypto.randomBytes(32), b => alphabet[b % 32]).join('');
  console.log('Owner password (store privately):', password);
  console.log('ADMIN_HASH=' + salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex'));
  console.log('ADMIN_TOTP=' + secret);
}
module.exports = { verify, totp };
