const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {createRequire}=require('node:module');
const root=process.env.MOTIVEFX_MOBILE_TEST_ROOT || path.resolve(__dirname,'../mobile');
const req=createRequire(path.join(root,'package.json'));
const expoRoot=path.dirname(req.resolve('expo/package.json'));
const expoReq=createRequire(path.join(expoRoot,'package.json'));
const fingerprint=expoReq('@expo/fingerprint');
const fpReq=createRequire(expoReq.resolve('@expo/fingerprint'));
const paths=fpReq('./utils/Path.js');
const semver=fpReq('semver');

test('installed native modules match Expo SDK 57 compatibility ranges',()=>{
  assert.equal(semver.major(req('expo/package.json').version),57);
  const map=require(path.join(expoRoot,'bundledNativeModules.json'));
  const manifest=req('./package.json');
  for(const name of Object.keys(manifest.dependencies)){
    if(map[name])assert.ok(semver.satisfies(req(`${name}/package.json`).version,map[name]),`${name} must match ${map[name]}`);
  }
  assert.equal(fpReq('minimatch/package.json').version,'11.0.31');
});

test('fingerprint path filtering preserves ordinary ignore, negation and parent-directory behavior',()=>{
  assert.equal(paths.isIgnoredPath('android/app/build/output.jar',['**/build/**']),true);
  assert.equal(paths.isIgnoredPath('android/app/build/keep.txt',['**/build/**','!**/build/keep.txt']),false);
  assert.equal(paths.isIgnoredPath('src/main.ts',['**/build/**']),false);
  assert.equal(paths.isIgnoredPath('../node_modules/example/source.ts',['**/node_modules/**']),true);
  const matchers=paths.buildPathMatchObjects(['**/build/**']);
  paths.appendIgnorePath(matchers,'**/.cache/**');
  assert.equal(paths.isIgnoredPathWithMatchObjects('android/.cache/item',matchers),true);
  assert.ok(paths.buildDirMatchObjects(matchers).length>0);
});

test('Expo creates an actual project fingerprint with the patched matcher',async()=>{
  const result=await fingerprint.createFingerprintAsync(root,{platforms:['android'],concurrentIoLimit:2,silent:true});
  assert.equal(typeof result.hash,'string');
  assert.ok(result.hash.length>0);
  assert.ok(result.sources.length>0);
});

test('SDK config enables the supported iOS scene lifecycle and omits the obsolete architecture option',()=>{
  const config=req('./app.config.js')({config:{name:'Fixture',slug:'fixture',newArchEnabled:false}});
  assert.equal(Object.hasOwn(config,'newArchEnabled'),false);
  const properties=config.plugins.find(p=>Array.isArray(p)&&p[0]==='expo-build-properties');
  assert.equal(properties[1].ios.enableSceneSupport,true);
});

test('SDK config migrates legacy splash assets without overriding an explicit modern plugin',()=>{
  const configure=req('./app.config.js');
  const splash={image:'./assets/splash-icon.png',backgroundColor:'#0c1118',resizeMode:'contain'};
  const migrated=configure({config:{name:'Fixture',slug:'fixture',splash}});
  assert.equal(Object.hasOwn(migrated,'splash'),false);
  assert.deepEqual(migrated.plugins.find(p=>Array.isArray(p)&&p[0]==='expo-splash-screen')[1],splash);
  const explicit=['expo-splash-screen',{image:'./assets/icon.png'}];
  const existing=configure({config:{name:'Fixture',slug:'fixture',splash,plugins:[explicit]}});
  assert.equal(existing.plugins.filter(p=>Array.isArray(p)&&p[0]==='expo-splash-screen').length,1);
  assert.equal(existing.plugins.find(p=>Array.isArray(p)&&p[0]==='expo-splash-screen'),explicit);
});
