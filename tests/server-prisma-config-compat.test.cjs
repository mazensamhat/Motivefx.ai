const {test}=require('node:test');
const {createRequire}=require('module'),fs=require('fs'),path=require('path'),assert=require('assert');
const db=createRequire(path.resolve('packages/database/package.json'));
const prisma=createRequire(db.resolve('prisma/package.json'));
const config=prisma('@prisma/config');
test('Prisma loads a local config with patched deepmerge',async()=>{
 const dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'fx-prisma-config-'));
 const file=path.join(dir,'prisma.config.cjs');
 fs.writeFileSync(file,"module.exports={schema:'prisma/schema.prisma',migrations:{path:'prisma/migrations'}};");
 const result=await config.loadConfigFromFile({configFile:file,configRoot:dir});
 assert.equal(result.error,undefined);assert.ok(result.config.schema.endsWith(path.join('prisma','schema.prisma')));
 assert.ok(result.config.migrations.path.endsWith(path.join('prisma','migrations')));
 console.log(JSON.stringify({loadedConfig:true,schema:true,migrations:true,remoteConfig:false,databaseConnected:false}));
});
