const {test}=require('node:test');
const assert=require('node:assert/strict');
const {verifyToolchain,main}=require('../mobile/scripts/check-ios-toolchain.cjs');

test('rejects the previously uploaded toolchain and SDK independently',()=>{
  assert.throws(()=>verifyToolchain('Xcode 26.6\nBuild version 17F113','26.5'),/require Xcode 27/);
  assert.throws(()=>verifyToolchain('Xcode 27.2\nBuild version 27B52','26.5'),/require Xcode 27/);
  assert.throws(()=>verifyToolchain('Xcode 26.6\nBuild version 17F113','27.2'),/require Xcode 27/);
  assert.throws(()=>verifyToolchain('unavailable','27.2'),/Cannot verify/);
});

test('accepts the supported toolchain and runs actual commands only for iOS production',()=>{
  assert.deepEqual(verifyToolchain('Xcode 27.2\nBuild version 27B52','27.2\n'),{xcode:'Xcode 27.2',sdk:'27.2'});
  const noRun=()=>{throw Error('Must not run Xcode');};
  main({EAS_BUILD_PLATFORM:'android',EAS_BUILD_PROFILE:'production'},noRun);
  main({EAS_BUILD_PLATFORM:'ios',EAS_BUILD_PROFILE:'preview'},noRun);
  assert.throws(()=>main({EAS_BUILD_PLATFORM:'ios',EAS_BUILD_PROFILE:'production'},noRun),/Must not run/);
});
