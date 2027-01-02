import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule as load} from './load-site-module.mjs';
const ref=await load('../apps/site/src/lib/terminal/prediction-reference.ts');
const stamp='2027-01-02T00:00:00.000Z';
const market=(extra={})=>({id:'123',question:'Controlled reference question?',outcomes:'["No","Yes"]',outcomePrices:'["0.7","0.3"]',clobTokenIds:'["10","20"]',description:'Controlled resolution-rule fixture.',updatedAt:'2027-01-01T12:00:00Z',endDate:'2030-01-01T00:00:00Z',...extra});
const plain=value=>JSON.parse(JSON.stringify(value));

test('Yes and No prices and tokens follow supplied outcome identities, not array position',()=>{
 const value=ref.captureBinaryReference({id:'event-1'},market(),stamp);
 assert.deepEqual(plain(value.quotedPrices),{yes:.3,no:.7});assert.deepEqual(plain(value.tokenIds),{yes:'20',no:'10'});
 assert.equal(value.marketId,'123');assert.equal(value.captureState,'REFERENCE_CAPTURED');assert.equal(value.modelOutcomeTarget,null);
 assert.equal(value.historicalUpstreamAsOfProven,false);
});
test('zero and one quotes remain genuine observed values',()=>{
 const quote=ref.binaryQuote(market({outcomes:['Yes','No'],outcomePrices:[0,1]}));assert.equal(quote.yes,0);assert.equal(quote.no,1);
});
test('missing, ambiguous and invalid binary values never become a guessed quote',()=>{
 for(const extra of [{outcomes:undefined},{outcomes:['Yes','Yes']},{outcomes:['A','B']},{outcomes:['Yes','No','Other']},{outcomePrices:[null,1]},{outcomePrices:['',1]},{outcomePrices:[true,0]},{outcomePrices:[.8,.8]},{outcomePrices:['NaN',1]}])assert.equal(ref.binaryQuote(market(extra)),null);
});
test('missing/oversize rules and provider identifiers remain incomplete rather than invented',()=>{
 for(const change of [{description:undefined},{description:'x'.repeat(2049)},{id:undefined},{question:undefined}]){
  const value=ref.captureBinaryReference({},market(change),stamp);assert.equal(value.captureState,'INCOMPLETE_REFERENCE');assert.equal(value.modelOutcomeTarget,null);
 }
 const value=ref.captureBinaryReference({},market({description:'x'.repeat(2049),updatedAt:'2031-01-01'}),stamp);
 assert.equal(value.resolutionRules,null);assert.equal(value.rulesState,'EXCEEDS_LIMIT');assert.equal(value.providerUpdatedAt,null);
 assert.ok(new TextEncoder().encode(JSON.stringify(value)).length<=4096);
});

async function feedFixture(payload,{mode='PRODUCTION',status=200,fail=false}={}){
 const requests=[];
 const feeds=await load('../apps/site/src/lib/terminal/feeds/index.ts',{
  './provider-json':{fetchProviderJson:()=>assert.fail('No unrelated provider is permitted')},
  '../prediction-reference':ref,'../market-truth':{getDataMode:()=>mode,allowsDemoFeeds:m=>m!=='PRODUCTION'},
  '../provider-switches':{isProviderEnabled:()=>true},'../data-quality':{isOpenPrediction:m=>m.closed!==true&&m.active!==false},
  '../../ops/telemetry-envelope':{recordTelemetryDurable:async()=>{}},'../../../../../../packages/shared/src/insider-activity':{insiderActivity:()=>[]},
 },'',{AbortSignal,DOMException,process:{env:{}},fetch:async url=>{assert.equal(new URL(url).hostname,'gamma-api.polymarket.com');requests.push(String(url));if(fail)throw Error('controlled network failure');return Response.json(payload,{status});}});
 return {feeds,requests};
}
test('actual feed chooses an open valid binary child, freezes its reference and caches repeat reads',async()=>{
 const f=await feedFixture([{id:'event-1',title:'Parent grouping',markets:[market({id:'bad',outcomes:['Other','Choice'],volume24hr:99999}),market({volume24hr:10})]}]);
 const result=await f.feeds.fetchPredictionMarketsWithMeta(4);
 assert.equal(result.source,'live');assert.equal(result.items.length,1);assert.equal(result.items[0].yes,.3);assert.equal(result.items[0].no,.7);
 assert.equal(result.items[0].outcomeReference.marketId,'123');assert.equal(result.items[0].outcomeReference.eventId,'event-1');
 await f.feeds.fetchPredictionMarketsWithMeta(4);assert.equal(f.requests.length,1);
});
for(const failure of [{payload:[],options:{}},{payload:[],options:{status:503}},{payload:[],options:{fail:true}}]){
 test(`production failure stays unavailable with no illustrative records: ${JSON.stringify(failure.options)}`,async()=>{
  const f=await feedFixture(failure.payload,failure.options);const result=await f.feeds.fetchPredictionMarketsWithMeta();
  assert.equal(result.source,'unavailable');assert.equal(result.items.length,0);assert.doesNotMatch(result.error,/sample|illustrative/i);
 });
}
test('explicit review mode retains labeled illustrations when the source is missing',async()=>{
 const f=await feedFixture([],{mode:'APP_REVIEW'});const result=await f.feeds.fetchPredictionMarketsWithMeta();
 assert.equal(result.source,'demo');assert.ok(result.items.length>0);assert.ok(result.items.every(row=>row.sourceType==='DEMO'&&row.simulation===true));
});

async function recorder(){
 const records=[];
 const api=await load('../apps/site/src/lib/terminal/market-truth/record-from-views.ts',{
  './data-mode':{allowsDemoFeeds:()=>false},'./evidence':{wrapMarketEvidence:value=>({...value,simulation:false,fetchedAt:stamp})},'./evidence-ledger':{recordSignalEvidence:value=>records.push(value)},
 });return {api,records};
}
test('frozen reference is attached once to existing model factors and exact ID wins over a shared question',async()=>{
 const f=await recorder();const factors=Array.from({length:6},(_,i)=>({key:`factor${i}`,label:'Recorded factor',score:60+i,weight:1/6}));
 const reference=ref.captureBinaryReference({id:'e'},market(),stamp);
 const opp=id=>({id,symbol:'Same question?',module:'predictions',dataQuality:{provider:'Polymarket',observedAt:stamp,freshness:'fresh',kind:'observed'},outcomeReference:{...reference,marketId:id}});
 const view={id:'opp-second',relatedSymbols:['Same question?'],module:'predictions',probability:66,confidence:65,factors};
 f.api.recordProbabilityViewsToLedger([view],[opp('first'),opp('second')]);
 assert.equal(f.records.length,1);const evidence=f.records[0].evidence;assert.equal(evidence.length,6);
 assert.equal(evidence[0].value.inputReference.marketId,'second');assert.equal(evidence.filter(row=>row.value.inputReference).length,1);
 assert.equal(evidence[0].sourceType,'MODEL');assert.equal(evidence[0].provider,'motive-signal-engine');assert.equal(f.records[0].motiveSignal,66);
 assert.equal(factors[0].inputReference,undefined);
});
test('ambiguous symbol-only identity and future reference observations cannot be relabeled as known lineage',async()=>{
 for(const scenario of ['ambiguous','future']){
  const f=await recorder(),reference=ref.captureBinaryReference({},market(),scenario==='future'?'2099-01-01':stamp);
  const opp={id:'one',symbol:'Same?',module:'predictions',outcomeReference:reference};
  f.api.recordProbabilityViewsToLedger([{id:scenario==='future'?'opp-one':'opp-missing',relatedSymbols:['Same?'],module:'predictions',probability:60,confidence:65,factors:[{key:'desk',label:'Desk',score:60,weight:1}]}],scenario==='future'?[opp]:[opp,{...opp,id:'two'}]);
  assert.equal(f.records.length,0);
 }
});

test('captured contract IDs keep same-question replay comparisons separate',async()=>{
 const replay=await load('../apps/site/src/lib/terminal/historical-replay.ts');
 const stored=async(id,at)=>{
  const f=await recorder();const reference=ref.captureBinaryReference({id:'e'},market({id}),stamp);
  f.api.recordProbabilityViewsToLedger([{id:`opp-${id}`,relatedSymbols:['Same?'],module:'predictions',probability:66,confidence:65,factors:[{key:'desk',label:'Desk',score:66,weight:1}]}],[{id,symbol:'Same?',module:'predictions',outcomeReference:reference}]);
  return {id,recordedAt:new Date(at),symbol:'Same?',motiveSignal:66,confidence:65,stance:'watch',engineVersion:'V4',evidenceJson:JSON.stringify(f.records[0].evidence),signalEvidenceJson:JSON.stringify(f.records[0].evidence)};
 };
 const before=await stored('123',stamp),same=await stored('123','2027-01-02T00:01:00Z'),different=await stored('456','2027-01-02T00:01:00Z');
 assert.equal(replay.compareSnapshots(before,same).compatible,true);assert.equal(replay.compareSnapshots(before,same).delta,0);
 assert.equal(replay.compareSnapshots(before,different).compatible,false);assert.equal(replay.compareSnapshots(before,different).delta,null);
});
