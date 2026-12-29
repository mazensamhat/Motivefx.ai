import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadSiteModule} from './load-site-module.mjs';
async function evidence(primary,fallback){
  const policy=await loadSiteModule('../apps/site/src/lib/ops/outcome-policy.ts');
  const validation=await loadSiteModule('../apps/site/src/lib/ops/outcome-validation.ts');
  const rows=[{symbol:'BTC',motiveSignal:70,confidence:60,stance:'watch',engineVersion:'MOTIVE_SIGNAL_V4_4_SOURCE_QUALITY',recordedAt:new Date('2026-12-29T12:00:00Z'),evidenceJson:fallback,signalEvidenceJson:primary,outcomes:[]}];
  const route=await loadSiteModule('../apps/site/src/app/api/intel/track-record/route.ts',{
    '@motivefx/database':{prisma:{signalSnapshot:{count:async()=>1,findMany:async()=>rows},signalOutcome:{count:async()=>0,findMany:async()=>[]}}},
    '@/lib/api':{json:value=>value},'@/lib/terminal/access':{requireFeature(){}},'@/lib/ops/outcome-validation':validation,
    '@/lib/terminal/auth':{requireTerminalSession:async()=>({ok:true,session:{user:{id:'owner'}}}),accessErrorResponse:error=>{throw error;}},
    '@/lib/terminal/ios-reader':{entitlementsPlanForUser:async()=>({})},'@/lib/ops/outcome-policy':policy,
  });
  const result=await route.GET();const replay=result.replay[0];
  assert.deepEqual(replay.evidence,replay.history[0].evidence);return replay;
}
test('empty or malformed primary evidence falls back to supplied historical evidence',async()=>{
  const supplied=[{market:'crypto',provider:'Recorded feed',group:'market_activity',observedAt:'2026-12-28T10:00:00Z',confidence:0}];
  for(const primary of ['[]','malformed','null','[null,42]']){
    const replay=await evidence(primary,JSON.stringify(supplied));
    assert.equal(replay.evidence[0].provider,'Recorded feed');assert.equal(replay.evidence[0].observedAt,supplied[0].observedAt);
    assert.equal(replay.evidence[0].confidence,0);assert.notEqual(replay.evidence[0].observedAt,replay.recordedAt);
  }
});
test('valid primary evidence stays preferred and invalid metadata remains unknown',async()=>{
  const replay=await evidence(JSON.stringify([{provider:{unknown:true},group:42,observedAt:'not-a-date',confidence:120}]),JSON.stringify([{provider:'Fallback'}]));
  assert.equal(replay.evidence.length,1);assert.equal(replay.evidence[0].provider,null);assert.equal(replay.evidence[0].group,null);
  assert.equal(replay.evidence[0].observedAt,null);assert.equal(replay.evidence[0].confidence,null);
});
test('historical evidence summaries remain bounded and absent records stay empty',async()=>{
  const replay=await evidence(JSON.stringify(Array.from({length:8},(_,i)=>({provider:`Feed ${i}`,group:'activity'}))),'[]');
  assert.equal(replay.evidence.length,5);assert.equal((await evidence('[]','[]')).evidence.length,0);
});
