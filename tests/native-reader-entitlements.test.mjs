import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadCommonJsModule(relativePath, mocks = {}) {
  const filename = path.join(repoRoot, relativePath);
  const dirname = path.dirname(filename);
  const requireFromModule = createRequire(filename);
  const module = { exports: {} };
  const localRequire = name => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    return requireFromModule(name);
  };
  localRequire.resolve = name => {
    if (mocks.__resolve && Object.hasOwn(mocks.__resolve, name)) return mocks.__resolve[name];
    return requireFromModule.resolve(name);
  };
  vm.runInNewContext(readFileSync(filename, 'utf8'), {
    module,
    exports: module.exports,
    require: localRequire,
    __dirname: dirname,
    __filename: filename,
    console: mocks.console ?? console,
    process,
  }, { filename });
  return module.exports;
}

test('reader entitlement plugin lets notifications mutate first, then removes APNs', () => {
  const registrations = [];
  const plugin = loadCommonJsModule('mobile/plugins/withReaderEntitlements.js', {
    'expo/config-plugins': {
      withEntitlementsPlist(config, callback) {
        registrations.push('reader-cleanup');
        return { ...config, mods: [...(config.mods ?? []), callback] };
      },
      withPlugins(config, plugins) {
        registrations.push(...plugins);
        return {
          ...config,
          mods: [
            ...(config.mods ?? []),
            mod => {
              mod.modResults['aps-environment'] = 'development';
              return mod;
            },
          ],
        };
      },
    },
  });

  const config = plugin({ name: 'MotiveFX Reader' });
  assert.deepEqual(registrations, ['reader-cleanup', 'expo-notifications']);

  const finalMod = config.mods.reduceRight((mod, callback) => callback(mod), {
    modResults: { 'aps-environment': 'production', 'com.apple.developer.associated-domains': ['applinks:motivefx.ai'] },
  });
  assert.equal(Object.hasOwn(finalMod.modResults, 'aps-environment'), false);
  assert.deepEqual(finalMod.modResults['com.apple.developer.associated-domains'], ['applinks:motivefx.ai']);
});

test('app config preserves existing plugins before adding the reader entitlement cleanup', () => {
  const appConfig = loadCommonJsModule('mobile/app.config.js', {
    'expo/config-plugins': { withAppBuildGradle: c => c, withGradleProperties: c => c, withProjectBuildGradle: c => c },
  });
  const config = appConfig({ config: { name: 'MotiveFX', plugins: ['expo-router'] } });

  assert.deepEqual(Array.from(config.plugins), ['expo-router', './plugins/withReaderEntitlements']);
});

test('reader entitlement verification checks both push flag states through Expo introspection', () => {
  const calls = [];
  const logs = [];
  loadCommonJsModule('mobile/scripts/verify-reader-entitlements.cjs', {
    'node:child_process': {
      execFileSync(command, args, options) {
        calls.push({ command, args, cwd: options.cwd, enabled: options.env.EXPO_PUBLIC_PUSH_ENABLED });
        return JSON.stringify({ _internal: { modResults: { ios: { entitlements: {} } } } });
      },
    },
    __resolve: { 'expo/bin/cli': '/fixture/expo-cli.js' },
    console: { log: message => logs.push(message) },
  });

  assert.deepEqual(calls.map(call => call.enabled), ['false', 'true']);
  assert.deepEqual(calls.map(call => Array.from(call.args)), [
    ['/fixture/expo-cli.js', 'config', '--type', 'introspect', '--json'],
    ['/fixture/expo-cli.js', 'config', '--type', 'introspect', '--json'],
  ]);
  assert.equal(calls.every(call => call.cwd === path.join(repoRoot, 'mobile')), true);
  assert.deepEqual(logs, ['PASS: final iOS reader entitlements require no APNs capability.']);
});

test('reader entitlement verification fails if Expo introspection leaves APNs enabled', () => {
  assert.throws(() => loadCommonJsModule('mobile/scripts/verify-reader-entitlements.cjs', {
    'node:child_process': {
      execFileSync() {
        return JSON.stringify({
          _internal: { modResults: { ios: { entitlements: { 'aps-environment': 'production' } } } },
        });
      },
    },
    __resolve: { 'expo/bin/cli': '/fixture/expo-cli.js' },
    console: { log() {} },
  }), /The iOS reader must not require an APNs provisioning capability/);
});
