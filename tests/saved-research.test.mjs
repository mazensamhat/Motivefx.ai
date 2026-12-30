import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const missions=await loadSiteModule('../packages/shared/src/research-missions.ts');
const shared=await loadSiteModule('../packages/shared/src/saved-research.ts',{'./research-missions':missions});
const evidence={id:'one',symbol:'BTC',market:'crypto',summary:'Reported activity',provider:'CoinGecko',observedAt:null,kind:'derived',freshness:'unknown',score:null,limitations:['Independent verification unavailable']};
test('saved copies preserve unknown facts, bound input and neutralize spreadsheet formulas',()=>{
 const e=shared.researchCopy({...evidence,sourceUrl:'javascript:alert(1)',summary:'=IMPORTDATA("bad")',score:NaN});
 assert.equal(e.sourceUrl,undefined);assert.equal(e.score,null);assert.equal(e.observedAt,null);
 const csv=shared.researchCsv([{id:'a',savedAt:'2026-12-15',evidence:e}]);
 assert.ok(csv.includes("'=IMPORTDATA"));assert.ok(csv.includes('Independent verification unavailable'));
 assert.equal(shared.normalizeSavedResearch(Array.from({length:50},(_,i)=>({id:String(i),savedAt:'2026-12-15',evidence}))).length,20);
});
test('saved research scopes all database actions to the session owner and preserves other preferences',async()=>{
 let row={prefsJson:JSON.stringify({researchMissions:[{keep:true}],watchAgents:[{keep:true}],tracked:'untouched'})};let writes=0;
 const api=await loadSiteModule('../apps/site/src/lib/terminal/saved-research.ts',{'node:crypto':{randomUUID:()=> 'copy-id'},'@motivefx/database':{prisma:{userIntelPref:{findUnique:async q=>{assert.equal(q.where.userId,'owner');return row;},updateMany:async q=>{assert.equal(q.where.userId,'owner');assert.equal(q.where.prefsJson,row.prefsJson);row={prefsJson:q.data.prefsJson};writes++;return {count:1};}}}},'../../../../../packages/shared/src/saved-research':shared});
 const records=await api.changeSavedResearch('owner',{action:'save',evidence,userId:'attacker'});
 assert.equal(records.length,1);assert.equal(JSON.parse(row.prefsJson).tracked,'untouched');assert.equal(JSON.parse(row.prefsJson).researchMissions[0].keep,true);
 await api.changeSavedResearch('owner',{action:'save',evidence});assert.equal(writes,1);
 assert.equal((await api.readSavedResearch('owner')).length,1);
 await assert.rejects(api.changeSavedResearch('owner',{action:'remove',id:'another-owner-id'}),/not found/);
});
test('concurrent saved-research edits fail rather than overwriting another window',async()=>{
 const api=await loadSiteModule('../apps/site/src/lib/terminal/saved-research.ts',{'node:crypto':{randomUUID:()=> 'copy-id'},'@motivefx/database':{prisma:{userIntelPref:{findUnique:async()=>({prefsJson:'{}'}),updateMany:async()=>({count:0})}}},'../../../../../packages/shared/src/saved-research':shared});
 await assert.rejects(api.changeSavedResearch('owner',{action:'save',evidence}),/another window/);
});
test('saved-research endpoint enforces authentication and the existing decision-history entitlement',async()=>{
 let signedIn=false,allowed=false,readOwner;
 const route=await loadSiteModule('../apps/site/src/app/api/intel/research/route.ts',{'@/lib/api':{json:(data,status=200)=>({data,status})},'@/lib/terminal/auth':{requireTerminalSession:async()=>signedIn?{ok:true,session:{user:{id:'owner'}}}:{ok:false,response:{status:401}},accessErrorResponse:()=>({status:403})},'@/lib/terminal/access':{requireFeature:(plan,feature)=>{assert.equal(feature,'decision_history');if(!allowed)throw Error('plan');}},'@/lib/terminal/ios-reader':{entitlementsPlanForUser:async()=> 'existing'},'@/lib/terminal/saved-research':{readSavedResearch:async id=>{readOwner=id;return [];},changeSavedResearch:async()=>[],ResearchInputError:Error,ResearchConflict:class extends Error{}}});
 assert.equal((await route.GET()).status,401);signedIn=true;assert.equal((await route.GET()).status,403);allowed=true;assert.equal((await route.GET()).status,200);assert.equal(readOwner,'owner');
 assert.equal((await route.POST(new Request('http://localhost',{method:'POST',body:'x'.repeat(8193)}))).status,413);
});

test('CSV retains comparison risk and invalidation without changing existing column positions',()=>{
 const copy=shared.researchCopy({...evidence,risk:'high',invalidatedBy:'Source retracts the observation'});
 const [header,row]=shared.researchCsv([{id:'copy',savedAt:'2026-12-28',evidence:copy}]).split('\r\n');
 assert.ok(header.endsWith('"source_url","risk","invalidated_by"'));
 assert.ok(row.endsWith('"high","Source retracts the observation"'));
 const unsafe=shared.researchCopy({...evidence,risk:'=1+1',invalidatedBy:'@SUM(1)'});
 assert.ok(shared.researchCsv([{id:'copy',savedAt:'2026-12-28',evidence:unsafe}]).endsWith('"\'=1+1","\'@SUM(1)"'));
});
