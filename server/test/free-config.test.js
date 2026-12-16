const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const dotenv = require('dotenv');

const cwd = path.resolve(__dirname, '..');
const template = dotenv.parse(fs.readFileSync(path.join(cwd, '.env.example')));
const env = { ...template };
for (const key of ['MONGODB_URI', 'JWT_SECRET', 'AI_API_KEY', 'CLOUDINARY_API_SECRET',
  'CLOUDINARY_API_KEY', 'CLOUDINARY_CLOUD_NAME', 'BREVO_API_KEY', 'MAIL_FROM']) {
  assert.equal(template[key], '');
  env[key] = 'test-only';
}

function checkConfig(overrides, script) {
  return spawnSync(process.execPath, ['-e', "const config = require('./src/config');" + script], {
    cwd, encoding: 'utf8', env: { ...env, ...overrides, DOTENV_CONFIG_PATH: 'unused' },
  });
}

test('free configuration runs without SMS credentials', () => {
  const result = checkConfig({}, `
    const assert = require('node:assert/strict');
    assert.equal(config.otpProvider, 'disabled');
    assert.equal(config.mail.provider, 'brevo');
    assert.equal(config.ai.baseURL, 'https://api.groq.com/openai/v1');
  `);
  assert.equal(result.status, 0, result.stderr);
});

test('Render disables legacy log OTP and static review login', () => {
  const result = checkConfig({
    RENDER: 'true', NODE_ENV: 'development', OTP_PROVIDER: 'log',
    REVIEW_PHONE: 'test', REVIEW_CODE: 'test',
  }, `
    const assert = require('node:assert/strict');
    assert.equal(config.otpProvider, 'disabled');
    assert.deepEqual(config.review, {phone: '', code: ''});
  `);
  assert.equal(result.status, 0, result.stderr);
});

test('production refuses email codes in logs and invalid OTP providers', () => {
  for (const options of [{ MAIL_PROVIDER: 'log' }, { OTP_PROVIDER: 'typo' }]) {
    const result = checkConfig(options, '');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /MAIL_PROVIDER|OTP_PROVIDER/);
  }
});

test('local development can still use test email and SMS', () => {
  const result = checkConfig({ NODE_ENV: 'development', MAIL_PROVIDER: 'log', OTP_PROVIDER: 'log' },
    "if (config.otpProvider !== 'log' || config.mail.provider !== 'log') process.exit(1);");
  assert.equal(result.status, 0, result.stderr);
});
