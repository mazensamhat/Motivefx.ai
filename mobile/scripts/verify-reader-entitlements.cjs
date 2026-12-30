const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const path = require('node:path');
const cwd = path.resolve(__dirname, '..');
// Validate Expo's final prebuild result, including SDK auto-plugins and mod order.
for (const enabled of ['false', 'true']) {
  const config = JSON.parse(execFileSync(process.execPath,
    [require.resolve('expo/bin/cli'), 'config', '--type', 'introspect', '--json'],
    {cwd, encoding:'utf8', env:{...process.env, EXPO_PUBLIC_PUSH_ENABLED:enabled}}));
  assert.ok(!Object.hasOwn(config._internal.modResults.ios.entitlements,'aps-environment'),
    'The iOS reader must not require an APNs provisioning capability');
}
console.log('PASS: final iOS reader entitlements require no APNs capability.');
