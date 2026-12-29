const fs = require('node:fs');
const path = require('node:path');

/** Optional local/EAS file input. Never reuse another app's Firebase client. */
module.exports = function withAndroidFirebaseConfig(config, env = process.env) {
  const input = env.MOTIVEFX_GOOGLE_SERVICES_FILE?.trim();
  if (!input) return config;
  const file = path.resolve(__dirname, '..', input);
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new Error('MotiveFX Firebase configuration must be a readable JSON file.'); }
  const expected = config.android?.package;
  const client = expected === 'com.motivefx.app' && Array.isArray(data.client)
    ? data.client.find(row => row?.client_info?.android_client_info?.package_name === expected)
    : null;
  if (!client) throw new Error('Firebase configuration must include Android package com.motivefx.app.');
  if (!/^\d+$/.test(String(data.project_info?.project_number ?? '')) ||
      !data.project_info?.project_id || !client.client_info?.mobilesdk_app_id ||
      !Array.isArray(client.api_key) || !client.api_key.some(key => typeof key?.current_key === 'string' && key.current_key.trim())) {
    throw new Error('MotiveFX Firebase configuration is missing required Android client fields.');
  }
  return { ...config, android: { ...config.android, googleServicesFile: file } };
};
