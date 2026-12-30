import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {loadSiteModule} from './load-site-module.mjs';
const fixture=JSON.parse(await readFile(new URL('./fixtures/replay-public-records.json',import.meta.url),'utf8'));
const model=await loadSiteModule('../apps/site/src/lib/terminal/historical-replay.ts',{},'',{Buffer});
const rows=fixture.rows.map(r=>({...r,recordedAt:new Date(r.recordedAt),evidenceJson:JSON.stringify(r.factors),signalEvidenceJson:JSON.stringify(r.factors)}));
const scoped=(extra={})=>new URLSearchParams({market:'predictions',symbol:rows[0].symbol,from:'2026-10-14T00:00:00.000Z',to:'2026-10-29T00:00:00.000Z',pageSize:'2',...extra});
const changeFactors=(row,fn)=>({...row,signalEvidenceJson:JSON.stringify(fn(JSON.parse(row.signalEvidenceJson)))});

test('verified October public observations explain recorded +5 and true zero without weights or invented events',()=>{
  const changed=model.compareSnapshots(rows[0],rows[1]);
  assert.equal(changed.compatible,true);assert.equal(changed.delta,5);
  assert.equal(changed.before.score,63);assert.equal(changed.after.score,68);
  assert.equal(changed.before.evidenceConfidence,65);assert.equal(changed.after.evidenceConfidence,65);
  assert.equal(changed.before.stance,'Mild Constructive');assert.equal(changed.after.stance,'Mild Constructive');
  const desk=changed.factors.find(f=>f.key==='desk');
  assert.equal(desk.before.score,71);assert.equal(desk.after.score,85);assert.equal(desk.delta,14);
  assert.equal(changed.factors.filter(f=>f.delta===0).length,5);
  assert.equal(desk.before.sourceType,'MODEL');assert.equal(desk.before.derived,true);assert.equal(desk.before.simulation,false);
  assert.equal(desk.before.timing,'after-recording');assert.equal(desk.before.observedAt,'2026-10-14T23:21:52.369Z');
  assert.equal(Date.parse(desk.before.observedAt)-Date.parse(changed.before.recordedAt),961);
  assert.equal(desk.before.upstreamSourceEvent,null);assert.match(changed.limitation,/immutability.*not established/);
  assert.match(changed.explanation,/upstream cause is not established/);
  const stable=model.compareSnapshots(rows[1],rows[2]);assert.equal(stable.delta,0);assert.equal(stable.factors.filter(f=>f.delta===0).length,6);
  assert.match(stable.explanation,/true zero/);
  const injected=changeFactors(rows[0],fs=>fs.map(f=>({...f,customerEmail:'private@example.test',signalContribution:99,value:{...f.value,weight:0.9}})));
  assert.doesNotMatch(JSON.stringify(model.compareSnapshots(injected,rows[1])),/"weight"|"signalContribution"|private@example/);
});

test('reversed, simultaneous, mismatched version/market/provider/event, future and absent identities remain unknown',()=>{
  const alternatives=[rows[0],{...rows[1],engineVersion:'OTHER_VERSION'},
    changeFactors(rows[1],fs=>fs.map(f=>({...f,market:'crypto'}))),
    changeFactors(rows[1],fs=>fs.map(f=>({...f,provider:'other-provider'}))),
    changeFactors(rows[1],fs=>fs.map(f=>({...f,sourceReference:'different-event'}))),
    {...rows[1],evidenceJson:'[]',signalEvidenceJson:'[]'},
    {...rows[1],recordedAt:new Date('2099-01-01T00:00:00Z')}];
  for(const after of alternatives){const c=model.compareSnapshots(rows[0],after);assert.equal(c.compatible,false);assert.equal(c.delta,null);assert.ok(c.reasons.length);assert.ok(c.factors.every(f=>f.delta===null));}
  assert.equal(model.compareSnapshots(rows[1],rows[0]).delta,null);
});

test('unknown scores, factor/timing gaps, duplicates and legacy confidence never become zero',()=>{
  const missing={...rows[0],motiveSignal:null,confidence:0};
  assert.equal(model.snapshotSummary(missing).score,null);assert.equal(model.snapshotSummary(missing).evidenceConfidence,0);
  assert.equal(model.snapshotSummary({...rows[0],engineVersion:'LEGACY',confidence:99}).evidenceConfidence,null);
  assert.equal(model.compareSnapshots(missing,rows[1]).delta,null);
  assert.equal(model.compareSnapshots({...rows[0],motiveSignal:0},{...rows[1],motiveSignal:0}).delta,0);
  const gap=changeFactors(rows[0],fs=>fs.map(f=>f.value.factor==='desk'?{...f,observedAt:null,value:{...f.value,score:null}}:f));
  const c=model.compareSnapshots(gap,rows[1]);assert.equal(c.factors.find(f=>f.key==='desk').delta,null);
  assert.equal(c.before.factors.find(f=>f.key==='desk').timing,'unknown');
  const duplicate=changeFactors(rows[0],fs=>[...fs,fs[0]]);
  assert.equal(model.compareSnapshots(duplicate,rows[1]).factors.find(f=>f.key==='desk').delta,null);
  const unknown=changeFactors(rows[0],fs=>fs.map(f=>({...f,simulation:undefined})));
  assert.ok(model.compareSnapshots(unknown,rows[1]).factors.every(f=>f.delta===null));
  assert.equal(model.compareSnapshots(unknown,rows[1]).delta,null);
  assert.equal(model.compareSnapshots(changeFactors(rows[0],fs=>fs.map(f=>({...f,simulation:true}))),rows[1]).delta,null);
  const oversized=changeFactors(rows[1],fs=>fs.map(f=>({...f,sourceReference:'x'.repeat(401)})));
  assert.equal(model.compareSnapshots(rows[0],oversized).delta,null);
  assert.equal(model.compareSnapshots({...rows[0],engineVersion:'X'.repeat(241)},{...rows[1],engineVersion:'X'.repeat(241)}).delta,null);
  const noZone=changeFactors(rows[0],fs=>fs.map(f=>({...f,observedAt:'2026-10-14 23:21:51.408'})));
  assert.ok(model.snapshotDetail(noZone).factors.every(f=>f.observedAt===null));
});

test('UTC range and cursor validation are bounded, scoped and preserve tied timestamp ordering',()=>{
  const q=model.parseReplayLookup(scoped()); const page=model.replayPage(rows,q);
  assert.equal(page.snapshots.length,2);assert.equal(page.scanned,2);assert.equal(page.hasMore,true);
  const next=model.parseReplayLookup(scoped({cursor:page.nextCursor}));
  assert.equal(next.cursor.id,rows[1].id);assert.equal(next.cursor.recordedAt.toISOString(),rows[1].recordedAt.toISOString());
  assert.throws(()=>model.parseReplayLookup(scoped({symbol:'BTC',cursor:page.nextCursor})),/cursor/);
  for(const patch of [{pageSize:'101'},{pageSize:'0'},{pageSize:'2.5'},{from:'2026-02-30T00:00:00.000Z'},
    {from:'2026-10-14T00:00:00-04:00'},{from:'2024-01-01T00:00:00.000Z'},
    {from:'2026-10-29T00:00:00.000Z'},{market:'forex'},{symbol:''},{cursor:'bad'}]){
    assert.throws(()=>model.parseReplayLookup(scoped(patch)));
  }
  const tied=[rows[0],{...rows[0],id:'next-tied-record'},rows[1]];
  const p=model.replayPage(tied,q);assert.equal(model.parseReplayLookup(scoped({cursor:p.nextCursor})).cursor.id,'next-tied-record');
  assert.equal(model.replayPage([rows[2]],q).nextCursor,null);
});

async function routeHarness({authorized=true,feature=true,module=true,failure=null}={}){
  const calls=[];
  const api=await loadSiteModule('../apps/site/src/app/api/intel/replay/route.ts',{
    '@motivefx/database':{prisma:{$transaction:async(fn,options)=>{
      assert.equal(options.timeout,5000);assert.equal(options.maxWait,1000);assert.equal(options.isolationLevel,'RepeatableRead');
      if(failure)throw Error(failure);
      return fn({$executeRaw:async(parts)=>{calls.push(parts.join(''));return 0;},signalSnapshot:{findMany:async(q)=>{
        calls.push(q);assert.equal(q.select.evidenceJson,true);assert.equal(q.select.signalEvidenceJson,true);
        assert.equal(q.where.symbol,rows[0].symbol);assert.equal(q.orderBy[0].recordedAt,'asc');assert.equal(q.orderBy[1].id,'asc');
        if(q.where.id)return rows.filter(r=>q.where.id.in.includes(r.id));
        return rows.filter(r=>!q.where.OR||r.recordedAt>q.where.OR[0].recordedAt.gt||r.recordedAt.getTime()===q.where.OR[1].recordedAt.getTime()&&r.id>q.where.OR[1].id.gt).slice(0,q.take);
      }}});
    }}},
    '@/lib/api':{json:(body,status=200,init)=>({body,status,headers:init?.headers})},
    '@/lib/terminal/auth':{requireTerminalSession:async(options)=>{
      assert.equal(options.recordLastSeen,false);return authorized?{ok:true,session:{user:{id:'signed-in-user'}}}:{ok:false,response:{status:401}};
    },accessErrorResponse:error=>({status:403,body:{error:error.message}})},
    '@/lib/terminal/ios-reader':{entitlementsPlanForUser:async()=>({})},
    '@/lib/terminal/access':{requireFeature:(_plan,name)=>{assert.equal(name,'advanced_analytics');if(!feature)throw Error('Feature denied');},requireModule:(_plan,name)=>{assert.equal(name,'predictions');if(!module)throw Error('Market denied');}},
    '@/lib/terminal/historical-replay':model,
  });
  return {calls,get:(params=scoped())=>api.GET(new Request('https://local.test/api/intel/replay?'+params))};
}

test('API selects October beyond recent global samples, pages safely and compares exact recorded IDs read-only',async()=>{
  const r=await routeHarness();const page=await r.get();assert.equal(page.status,200);assert.equal(page.body.snapshots[0].score,63);
  assert.equal(page.headers['Cache-Control'],'private, no-store');
  assert.deepEqual(r.calls.slice(0,2),['SET TRANSACTION READ ONLY',"SET LOCAL statement_timeout = '4000ms'"]);
  const next=await r.get(scoped({cursor:page.body.nextCursor}));assert.equal(next.body.snapshots.length,1);assert.equal(next.body.snapshots[0].id,rows[2].id);
  const changed=await r.get(scoped({beforeId:rows[0].id,afterId:rows[1].id}));assert.equal(changed.body.comparison.delta,5);
  const stable=await r.get(scoped({beforeId:rows[1].id,afterId:rows[2].id}));assert.equal(stable.body.comparison.delta,0);
  const reversed=await r.get(scoped({beforeId:rows[1].id,afterId:rows[0].id}));assert.equal(reversed.body.comparison.delta,null);
  const missing=await r.get(scoped({beforeId:'missing',afterId:rows[1].id}));assert.equal(missing.status,404);
  const wrongIdentity=await r.get(scoped({beforeId:rows[0].id,afterId:rows[1].id,identity:'another-event'}));assert.equal(wrongIdentity.status,404);
});

test('read-only session resolution preserves authentication and disables optional last-seen writes only when requested',async()=>{
  const callbacks=[];let updates=0;let disabled=false;
  const auth=await loadSiteModule('../apps/site/src/lib/terminal/auth.ts',{
    'next/server':{after:callback=>callbacks.push(callback)},
    '@motivefx/database':{prisma:{user:{update:async()=>{updates++;}}}},
    '../api':{forbidden:()=>({status:403}),unauthorized:()=>({status:401})},
    '../load-user':{findUserSafe:async()=>null,findUserSafeCached:async()=>({id:'signed-in-user',disabledAt:disabled?new Date():null})},
    '@/lib/ops/impersonation':{getEffectiveSession:async()=>({id:'signed-in-user'})},
  },'',{Response});
  const read=await auth.requireTerminalSession({recordLastSeen:false});assert.equal(read.ok,true);assert.equal(callbacks.length,0);assert.equal(updates,0);
  const normal=await auth.requireTerminalSession();assert.equal(normal.ok,true);assert.equal(callbacks.length,1);await callbacks[0]();assert.equal(updates,1);
  disabled=true;const blocked=await auth.requireTerminalSession({recordLastSeen:false});assert.equal(blocked.ok,false);assert.equal(blocked.response.status,401);
});

test('API keeps session, tier and market gates and returns unknown on timeout/failure without leaking database details',async()=>{
  for(const options of [{authorized:false},{feature:false},{module:false}]){
    const r=await routeHarness(options);const response=await r.get();assert.equal(response.status,options.authorized===false?401:403);assert.equal(r.calls.length,0);
  }
  const invalid=await routeHarness();assert.equal((await invalid.get(scoped({pageSize:'5000'}))).status,400);assert.equal(invalid.calls.length,0);
  for(const failure of ['statement timeout','SECRET_DATABASE_URL private provider weights']){
    const r=await routeHarness({failure});const response=await r.get();assert.equal(response.status,503);assert.doesNotMatch(JSON.stringify(response.body),/SECRET_DATABASE_URL|private provider weights/);assert.match(response.body.error,/no comparison was inferred/);
  }
});

test('saved comparison link contains only scoped public record selectors, never tokens or user IDs',async()=>{
  const links=await loadSiteModule('../web/src/lib/replayLink.ts');
  const query=scoped({access_token:'secret',user_id:'private'}).toString();
  const href=links.replayComparisonLink('/terminal/',query,rows[0].id,rows[1].id);
  assert.doesNotMatch(href,/secret|private|user_id|access_token/);assert.match(href,/replay=history/);
  const restored=links.readReplayLink(new URL(href,'https://local.test').search);
  assert.equal(restored.before,rows[0].id);assert.equal(restored.after,rows[1].id);
  assert.equal(new URLSearchParams(restored.query).get('from'),'2026-10-14T00:00:00.000Z');
  assert.equal(links.readReplayLink('?replay=history'),null);
});
