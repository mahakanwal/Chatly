const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config }) => {
  const file = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
  const resolved = path.resolve(__dirname, file);
  const configured = fs.existsSync(resolved);
  if (configured) {
    const firebase = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    if (!firebase.client?.some(c =>
      c.client_info?.android_client_info?.package_name === config.android.package
    )) {
      throw new Error('Firebase Android client must match ' + config.android.package);
    }
  } else if (process.env.GOOGLE_SERVICES_JSON ||
    (process.env.EAS_BUILD_PLATFORM === 'android' && process.env.EAS_BUILD === 'true' &&
      ['preview', 'production'].includes(process.env.EAS_BUILD_PROFILE))) {
    throw new Error('Configure GOOGLE_SERVICES_JSON as an EAS file for this environment.');
  }
  return {
    ...config,
    android: { ...config.android, ...(configured ? { googleServicesFile: file } : {}) },
    extra: { ...config.extra, androidPushConfigured: configured },
  };
};
