import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url);
const apply=require('../mobile/plugins/withAndroidFirebaseConfig.js');
const config={name:'MotiveFX',android:{package:'com.motivefx.app',versionCode:2},ios:{bundleIdentifier:'ai.motivefx.app'},plugins:['./plugins/withReaderEntitlements']};
const valid={project_info:{project_number:'12345',project_id:'fixture-project'},client:[{client_info:{mobilesdk_app_id:'fixture-app',android_client_info:{package_name:'com.motivefx.app'}},api_key:[{current_key:'fixture-key'}]}]};
function fixture(t,value){const dir=mkdtempSync(path.join(tmpdir(),'motivefx-firebase-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'google-services.json');writeFileSync(file,typeof value==='string'?value:JSON.stringify(value));return file;}

test('absent Firebase input preserves reader config and never enables push',()=>{
 assert.equal(apply(config,{}),config);assert.equal(apply(config,{EXPO_PUBLIC_PUSH_ENABLED:'true'}),config);
});
test('matching Firebase client preserves native identity, reader plugin and unrelated options',t=>{
 const file=fixture(t,valid),result=apply(config,{MOTIVEFX_GOOGLE_SERVICES_FILE:file});
 assert.equal(result.android.googleServicesFile,file);assert.equal(result.android.versionCode,2);
 assert.equal(result.android.package,'com.motivefx.app');assert.equal(result.ios,config.ios);assert.equal(result.plugins,config.plugins);
});
test('other-app configuration, incomplete client and malformed JSON fail closed',t=>{
 const other=structuredClone(valid);other.client[0].client_info.android_client_info.package_name='com.other.app';
 assert.throws(()=>apply(config,{MOTIVEFX_GOOGLE_SERVICES_FILE:fixture(t,other)}),/com.motivefx.app/);
 const missing=structuredClone(valid);delete missing.project_info.project_number;
 assert.throws(()=>apply(config,{MOTIVEFX_GOOGLE_SERVICES_FILE:fixture(t,missing)}),/missing required/);
 assert.throws(()=>apply(config,{MOTIVEFX_GOOGLE_SERVICES_FILE:fixture(t,'{broken')}),/readable JSON/);
});
