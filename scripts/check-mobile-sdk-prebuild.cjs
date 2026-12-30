const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createRequire}=require('node:module');

const repo=path.resolve(__dirname,'..');
const installedMobile=process.env.MOTIVEFX_MOBILE_TEST_ROOT || path.join(repo,'mobile');
const req=createRequire(path.join(installedMobile,'package.json'));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'motivefx-sdk-'));
const files=execFileSync('git',['ls-files','-z','mobile'],{cwd:repo,encoding:'utf8'}).split('\0').filter(Boolean);
for(const name of files){
  const relative=path.relative('mobile',name);
  assert.ok(!relative.startsWith('..')&&!path.isAbsolute(relative));
  const target=path.join(root,relative);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(path.join(repo,name),target);
}
fs.symlinkSync(path.join(installedMobile,'node_modules'),path.join(root,'node_modules'),process.platform==='win32'?'junction':'dir');
// Disposable native-generation metadata, never an account, credential or store submission.
fs.writeFileSync(path.join(root,'app.json'),JSON.stringify({expo:{
  name:'MotiveFXSDKCheck',slug:'motivefx-sdk-check',version:'1.0.1',scheme:'motivefx',
  ios:{bundleIdentifier:'ai.motivefx.app',buildNumber:'23'},
  android:{package:'com.motivefx.app',versionCode:2},
}},null,2));
if(process.argv.includes('--prepare-only')){
  console.log(JSON.stringify({projectRoot:root}));
}else{
  const expoRoot=path.dirname(req.resolve('expo/package.json'));
  const platforms=process.platform==='win32'?'android':'all';
  execFileSync(process.execPath,[path.join(expoRoot,'bin/cli'),'prebuild','--platform',platforms,'--no-install','--template','expo-template-bare-minimum@57.0.36'],{
    cwd:root,stdio:'inherit',env:{...process.env,CI:'true',EXPO_NO_TELEMETRY:'1',EXPO_PUBLIC_PUSH_ENABLED:'false',EXPO_PUBLIC_IAP_ENABLED:'false'},
  });
  const properties=fs.readFileSync(path.join(root,'android/gradle.properties'),'utf8');
  assert.match(properties,/android.enableMinifyInReleaseBuilds=true/);
  assert.match(properties,/android.enableShrinkResourcesInReleaseBuilds=true/);
  let iosSceneChecked=false;
  if(platforms==='all'){
    const find=(dir,name)=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?find(path.join(dir,e.name),name):e.name===name?[path.join(dir,e.name)]:[]);
    const pluginReq=createRequire(req.resolve('@expo/config-plugins'));
    const plistModule=pluginReq('@expo/plist');
    const plist=plistModule.default ?? plistModule;
    assert.equal(typeof plist.parse,'function');
    const infos=find(path.join(root,'ios'),'Info.plist').map(file=>plist.parse(fs.readFileSync(file,'utf8')));
    assert.ok(infos.some(info=>info.UIApplicationSceneManifest?.UISceneConfigurations?.UIWindowSceneSessionRoleApplication?.some(scene=>scene.UISceneDelegateClassName==='EXExpoAppSceneDelegate')));
    const delegates=find(path.join(root,'ios'),'AppDelegate.swift').map(file=>fs.readFileSync(file,'utf8'));
    assert.ok(delegates.some(source=>source.includes('ExpoReactNativeFactoryProvider')&&!/^\s*factory\.startReactNative\(/m.test(source)));
    iosSceneChecked=true;
  }
  console.log(JSON.stringify({projectRoot:root,platforms,iosSceneChecked,androidOptimization:true,podsInstalled:false,nativeCompilation:false}));
}
