// Backport RevenueCat/purchases-ios#6949 to the pinned 5.67.1 Pod.
// Move the existing private initializer unchanged; no SDK/API/billing changes.
// Remove this backport when the native dependency includes the upstream fix.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const ORIGINAL_SHA256='7d5eb572233ad587841d61be7294b32583d35724be6aa39006982d298774c511';
const PATCHED_SHA256='c24c2c37e341bc2bd33dcdfeb9b0b6f394e1f5eb0609774c3aa50f41b3610344';
const digest=(source)=>createHash('sha256').update(source).digest('hex');

function relocateInitializer(source){
  const start=source.indexOf('    /// "Designated" initializer\n    private init(');
  const end=source.indexOf('\n    }\n',start);
  const anchor='\n}\n\n// MARK: - Public constructors';
  if(start<0||end<0||!source.includes(anchor))throw Error('Unexpected RevenueCat initializer layout');
  const block=source.slice(start,end+7);
  const rest=source.slice(0,start)+source.slice(end+8);
  return rest.replace(anchor,'\n'+block+'}\n\n// MARK: - Public constructors');
}

function patchSource(source){
  const normalized=source.replace(/\r\n/g,'\n');
  if(digest(normalized)===PATCHED_SHA256)return normalized;
  if(digest(normalized)!==ORIGINAL_SHA256)throw Error('RevenueCat source checksum changed; review or retire the Xcode 27 backport');
  const patched=relocateInitializer(normalized);
  if(digest(patched)!==PATCHED_SHA256)throw Error('RevenueCat backport output checksum mismatch');
  return patched;
}

function main(env=process.env){
  if(env.EAS_BUILD_PLATFORM!=='ios'||env.EAS_BUILD_PROFILE!=='production')return;
  const target=path.resolve(__dirname,'../ios/Pods/RevenueCat/Sources/Paywalls/PaywallColor.swift');
  const source=fs.readFileSync(target,'utf8');
  const patched=patchSource(source);
  const mode=fs.statSync(target).mode&0o7777;
  try{
    fs.chmodSync(target,mode|0o200);
    fs.writeFileSync(target,patched);
  }finally{
    fs.chmodSync(target,mode);
  }
  console.log(`Applied RevenueCat #6949 initializer placement backport; SHA256 ${digest(patched)}`);
}

module.exports={patchSource,relocateInitializer,main,digest};
if(require.main===module)main();
