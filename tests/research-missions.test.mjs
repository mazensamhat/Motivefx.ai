import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const shared=await loadSiteModule('../packages/shared/src/research-missions.ts');
const now=new Date('2026-12-15T15:00:00Z');
const mission=(at=now)=>shared.createResearchMission({question:'What changes the Bitcoin evidence?',terms:['BTC'],market:'crypto',days:14},'mission-test',at);
const opportunity=(patch={})=>({id:'btc-observation',symbol:'BTC',module:'crypto',confidence:62,reasons:['BTC participation increased 12 percent'],riskLevel:'medium',dataQuality:{provider:'CoinGecko',freshness:'fresh',observedAt:now.toISOString(),kind:'derived'},...patch});
const plain=x=>JSON.parse(JSON.stringify(x));
test('research records fresh evidence once and ignores routine numeric fluctuations',()=>{
  const first=shared.evaluateResearchMissions([mission()],[opportunity()],now);
  assert.equal(first.updates,1);assert.equal(first.missions[0].events[0].evidence[0].kind,'derived');
  const next=shared.evaluateResearchMissions(first.missions,[opportunity({reasons:['BTC participation increased 13 percent']})],now);
  assert.equal(next.changed,false);
  assert.equal(shared.evaluateResearchMissions(first.missions,[opportunity({riskLevel:'high'})],now).updates,1);
  assert.equal(first.missions[0].events[0].evidence[0].risk,'medium');
});
test('missing timestamps, stale records, future dates and substring matches cannot create evidence',()=>{
  for(const dataQuality of [{freshness:'fresh'},{freshness:'stale',observedAt:now.toISOString()},{freshness:'fresh',observedAt:'2026-12-15T14:40:00Z'},{freshness:'fresh',observedAt:'2026-12-16T14:40:00Z'}])assert.equal(shared.evaluateResearchMissions([mission()],[opportunity({dataQuality})],now).changed,false);
  assert.equal(shared.matchingMissionEvidence({...mission(),terms:['ETH']},[shared.evidenceFromOpportunity(opportunity({symbol:'TETHER',reasons:['Tether liquidity']}))]).length,0);
  assert.equal(shared.evaluateResearchMissions([{...mission(),market:'trades'}],[opportunity()],now).changed,false);
});

test('ongoing research records changed limitations and retains the prior observation',()=>{
  const first=shared.evaluateResearchMissions([mission()],[opportunity()],now);
  const next=shared.evaluateResearchMissions(first.missions,[opportunity({conflictingEvidence:['A conflicting source requires review.']})],new Date(now.getTime()+1000));
  assert.equal(next.updates,1);
  assert.match(next.missions[0].events[0].summary,/limitations or conflicting context changed/);
  assert.equal(next.missions[0].events[1].evidence[0].limitations.length,1);
  assert.equal(next.missions[0].events[0].evidence[0].limitations.length,2);
});
test('paused missions wait, expired missions end, and the daily budget caps all missions together',()=>{
  assert.equal(shared.evaluateResearchMissions([{...mission(),status:'paused'}],[opportunity()],now).changed,false);
  const expired={...mission(),expiresAt:now.toISOString()};
  assert.equal(shared.evaluateResearchMissions([expired],[],now).missions[0].status,'expired');
  const full=mission();full.events=Array.from({length:6},(_,i)=>({id:String(i),kind:'evidence',at:now.toISOString(),summary:'Prior recorded update',evidence:[]}));
  assert.equal(shared.evaluateResearchMissions([full,mission()],[opportunity()],now).updates,0);
});
test('untrusted history is normalized, bounded and unsafe links are omitted',()=>{
  const value=mission();value.events[0].evidence=[{symbol:'BTC',summary:'a'.repeat(50000),limitations:['b'.repeat(50000)],sourceUrl:'javascript:alert(1)'}];
  const normalized=shared.normalizeResearchMissions(Array.from({length:9},()=>value));
  assert.equal(normalized.length,6);assert.ok(JSON.stringify(normalized).length<32000);
  assert.equal(normalized[0].events[0].evidence[0].sourceUrl,undefined);
  assert.equal(shared.evidenceFromOpportunity(opportunity({confidence:null})).score,null);
  assert.equal(shared.safeResearchUrl('https://polymarket.com.evil.test/x'),undefined);
  assert.equal(shared.safeResearchUrl('https://polymarket.com/event/example?tracking=x'),'https://polymarket.com/event/example');
});

test('history pruning cannot reset the daily evidence budget',()=>{
 const many=Array.from({length:6},(_,i)=>({...mission(),id:`m-${i}`}));
 const large=Array.from({length:3},(_,i)=>opportunity({id:`large-${i}`,reasons:['BTC '+('context '.repeat(100))],conflictingEvidence:['a'.repeat(300),'b'.repeat(300)]}));
 const first=shared.evaluateResearchMissions(many,large,now);
 assert.equal(first.updates,6);assert.ok(JSON.stringify(first.missions).length<=32000);
 const again=shared.evaluateResearchMissions(first.missions,large.map(o=>({...o,riskLevel:'high'})),now);
 assert.equal(again.updates,0);
});
async function storage({conflict=false,fail=false,at=new Date()}={}){
  let value=JSON.stringify({theme:'keep',researchMissions:[mission(at)]});const writes=[];
  const db={findUnique:async({where})=>{assert.equal(where.userId,'owner');if(fail)throw Error('private storage failure');return {prefsJson:value};},updateMany:async input=>{writes.push(input);if(conflict)return {count:0};value=input.data.prefsJson;return {count:1};}};
  const service=await loadSiteModule('../apps/site/src/lib/terminal/research-missions.ts',{'node:crypto':{randomUUID:()=> 'new-mission'},'@motivefx/database':{prisma:{userIntelPref:db}},'../../../../../packages/shared/src/research-missions':shared});
  return {service,writes,get value(){return JSON.parse(value);}};
}
test('account mutations preserve unrelated preferences, refuse active removal and use conditional writes',async()=>{
  const f=await storage();await assert.rejects(f.service.changeResearchMission('owner',{action:'remove',id:'mission-test'}),/Complete/);
  await f.service.changeResearchMission('owner',{action:'pause',id:'mission-test'});
  assert.equal(f.value.theme,'keep');assert.equal(f.value.researchMissions[0].status,'paused');assert.equal(f.writes[0].where.userId,'owner');assert.ok(f.writes[0].where.prefsJson);
  const c=await storage({conflict:true});await assert.rejects(c.service.changeResearchMission('owner',{action:'complete',id:'mission-test'}),c.service.MissionConflict);
  const broken=await storage({fail:true});await assert.rejects(broken.service.changeResearchMission('owner',{action:'complete',id:'mission-test'}));assert.equal(broken.writes.length,0);
});

test('expired missions remain removable without changing other preferences',async()=>{
  const f=await storage({at:new Date(0)});
  await f.service.changeResearchMission('owner',{action:'remove',id:'mission-test'});
  assert.equal(f.value.theme,'keep');assert.equal(f.value.researchMissions.length,0);
  assert.equal(f.writes.length,1);
});
test('route rejects anonymous callers and uses the session owner, with safe storage failures',async()=>{
  const f=await storage();let session=null;const owners=[];
  const route=await loadSiteModule('../apps/site/src/app/api/intel/missions/route.ts',{'@/lib/api':{json:(body,status=200)=>Response.json(body,{status}),unauthorized:()=>Response.json({error:'Unauthorized'},{status:401})},'@/lib/session':{getSession:async()=>session},'@/lib/terminal/intel-prefs':{getIntelPrefs:async()=>{throw Error('secret');}},'@/lib/terminal/research-missions':{...f.service,changeResearchMission:async(owner)=>{owners.push(owner);throw Error('private credentials');}}});
  const req=()=>new Request('https://fixture.invalid/api/intel/missions',{method:'POST',body:JSON.stringify({userId:'attacker',action:'create'})});
  assert.equal((await route.POST(req())).status,401);assert.equal(owners.length,0);
  session={id:'owner'};const response=await route.POST(req());assert.equal(response.status,503);assert.deepEqual(owners,['owner']);assert.ok(!JSON.stringify(await response.json()).includes('credentials'));
  assert.equal((await route.GET()).status,503);
});

test('scheduled research writes only material changes and lets concurrent user edits win',async()=>{
 const f=await storage();const current=shared.createResearchMission({question:'Follow Bitcoin market evidence',terms:['BTC'],market:'crypto',days:14},'live-mission');
 const original=JSON.stringify({theme:'keep',researchMissions:[current]});
 assert.equal(await f.service.refreshResearchMissions('owner',original,[]),0);assert.equal(f.writes.length,0);
 const fresh=opportunity({dataQuality:{provider:'CoinGecko',freshness:'fresh',kind:'derived',observedAt:new Date().toISOString()}});
 assert.equal(await f.service.refreshResearchMissions('owner',original,[fresh]),1);
 assert.equal(await f.service.refreshResearchMissions('owner',f.writes[0].data.prefsJson,[fresh]),0);assert.equal(f.writes.length,1);
 const c=await storage({conflict:true});assert.equal(await c.service.refreshResearchMissions('owner',original,[fresh]),0);
});

test('removing completed missions cannot reset the account daily budget',async()=>{
 const f=await storage();const current=shared.createResearchMission({question:'Follow fresh Bitcoin evidence',terms:['BTC'],market:'crypto',days:14},'replacement');
 const prefs=JSON.stringify({researchMissions:[current],researchDailyUsage:{day:new Date().toISOString().slice(0,10),updates:6}});
 const fresh=opportunity({dataQuality:{provider:'CoinGecko',freshness:'fresh',kind:'derived',observedAt:new Date().toISOString()}});
 assert.equal(await f.service.refreshResearchMissions('owner',prefs,[fresh]),0);assert.equal(f.writes.length,0);
});
