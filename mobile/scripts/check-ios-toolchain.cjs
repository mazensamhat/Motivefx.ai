const {execFileSync}=require('node:child_process');

function verifyToolchain(xcodeOutput,sdkOutput){
  const xcode=/^Xcode (\d+)(?:\.\d+)*\s*$/m.exec(xcodeOutput);
  const sdk=/^(\d+)(?:\.\d+)*$/.exec(sdkOutput.trim());
  if(!xcode||!sdk)throw new Error('Cannot verify the iOS release toolchain.');
  if(Number(xcode[1])<27||Number(sdk[1])<27){
    throw new Error('iOS release builds require Xcode 27+ and iPhoneOS SDK 27+. Check the pinned EAS image.');
  }
  return {xcode:xcode[0].trim(),sdk:sdkOutput.trim()};
}

function main(env=process.env,run=execFileSync){
  if(env.EAS_BUILD_PLATFORM!=='ios'||env.EAS_BUILD_PROFILE!=='production')return;
  const result=verifyToolchain(run('xcodebuild',['-version'],{encoding:'utf8'}),run('xcrun',['--sdk','iphoneos','--show-sdk-version'],{encoding:'utf8'}));
  console.log(`Verified iOS release toolchain: ${result.xcode}; iPhoneOS ${result.sdk}`);
}

module.exports={verifyToolchain,main};
if(require.main===module)main();
