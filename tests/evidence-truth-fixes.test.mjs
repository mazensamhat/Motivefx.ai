import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const predictionReference=await loadSiteModule('../apps/site/src/lib/terminal/prediction-reference.ts');
const insider=await loadSiteModule('../packages/shared/src/insider-activity.ts');
const plain=x=>JSON.parse(JSON.stringify(x));
test('insider filings preserve transaction meaning without invented prices or balances-as-volume',()=>{
 const records=insider.insiderActivity(['P','S','A','G','F','M','D','X'].map(transactionCode=>({transactionCode,change:10,transactionPrice:null,filingDate:'2026-12-12'})),'TEST',0,'2026-12-15T12:00:00Z');
 assert.deepEqual(plain(records.map(r=>r.side)),['buy','sell','grant','gift','tax_withholding','exercise','issuer_transfer','other']);
 for(const row of records){assert.equal(row.price,undefined);assert.equal(row.amountUsd,undefined);assert.equal(row.timestamp,'2026-12-12');assert.equal(row.timestampKind,'filing');assert.equal(row.fetchedAt,'2026-12-15T12:00:00Z');}
 const [missing]=insider.insiderActivity([{share:100000,transactionPrice:100,transactionDate:'bad'}],'TEST');
 assert.equal(missing.shares,undefined);assert.equal(missing.amountUsd,undefined);assert.equal(missing.timestamp,'');assert.equal(missing.timestampKind,'unknown');
 const [sale]=insider.insiderActivity([{transactionCode:'S',change:-12,transactionPrice:2.25,transactionDate:'2026-12-11',filingDate:'2026-12-12'}],'TEST');
 assert.equal(sale.amountUsd,27);assert.equal(sale.shares,12);assert.equal(sale.timestampKind,'transaction');
});
test('production Congress feed never returns examples; explicit demo records retain labels',async()=>{
 const feeds=await loadSiteModule('../apps/site/src/lib/terminal/feeds/index.ts',{'./provider-json':{fetchProviderJson:()=>{throw Error('Congress fixture must not call crypto providers');}},'../market-truth':{getDataMode:()=> 'PRODUCTION',allowsDemoFeeds:mode=>mode==='DEMO'},'../provider-switches':{isProviderEnabled:()=>true},'../prediction-reference':predictionReference,'../data-quality':{isOpenPrediction:()=>true},'../../ops/telemetry-envelope':{recordTelemetryDurable:async()=>{}},'../../../../../../packages/shared/src/insider-activity':insider});
 assert.equal((await feeds.fetchCongressTrades()).length,0);
 const demo=await feeds.fetchCongressTrades(2,'DEMO');assert.equal(demo.length,2);assert.ok(demo.every(r=>r.sourceType==='DEMO'&&r.simulation===true));
});
test('stock buy filters exclude grants and gifts, price filters exclude missing values',async()=>{
 const {filterStockActivity}=await loadSiteModule('../apps/site/src/lib/terminal/activity-feeds.ts');
 const rows=insider.insiderActivity([{transactionCode:'P',change:1},{transactionCode:'G',change:1,transactionPrice:5},{transactionCode:'A',change:1,transactionPrice:5}],'TEST');
 assert.equal(filterStockActivity(rows,{side:'buy'}).length,1);
 assert.equal(filterStockActivity(rows,{maxPrice:6}).length,2);
});
async function opsFixture(ledger=[],snaps=[],dna=[]){return loadSiteModule('../apps/site/src/lib/ops/intelligence-quality.ts',{'@/lib/terminal/market-truth/evidence-ledger':{getRecentLedgerEntries:()=>ledger},'./truth-state':{truthStateFromSourceType:()=> 'LIVE'},'@/lib/terminal/market-truth/signal-confluence':{classifyMotiveStance:()=> 'neutral'},'./durable':{loadSignalSnapshots:async()=>snaps,loadLatestDna:async()=>dna,loadLatestGraphEdges:async()=>[]}});}
const version='MOTIVE_SIGNAL_V4_4_SOURCE_QUALITY';
const entry=(patch={})=>({ledgerId:'entry',symbol:'TEST',motiveSignal:60,engineVersion:version,recordedAt:'2026-12-15T12:00:00Z',evidence:Array.from({length:6},()=>({provider:'single',sourceType:'LIVE'})),signalEvidence:Array.from({length:6},()=>({provider:'single',sourceType:'LIVE'})),...patch});
test('Ops never derives confidence from row counts and preserves recorded source confidence',async()=>{
 const api=await opsFixture([entry(),entry({ledgerId:'old',engineVersion:'legacy',evidenceConfidence:99}),entry({ledgerId:'new',evidenceConfidence:41})]);
 const radar=await api.buildOpportunityRadarOps();assert.deepEqual(plain(radar.opportunities.map(r=>r.confidence)),[null,null,41]);assert.equal(radar.totals.unknownConfidence,2);assert.equal(radar.totals.highConfidence,0);assert.equal(radar.opportunities[0].horizon,'Not recorded');
 const dna=await api.buildMarketDnaOps();assert.equal(dna.profiles[0].confidence,null);
 const trace=await api.buildIntelligenceDebugger('TEST');assert.ok(JSON.stringify(trace).includes('confidence unavailable'));assert.ok(!JSON.stringify(trace).includes('Proxy 99%'));
});
test('durable source quality survives cold starts; historical DNA confidence remains unverified',async()=>{
 const row=entry({confidence:52,recordedAt:new Date(),evidenceJson:'[]',signalEvidenceJson:'[]'});
 const api=await opsFixture([],[row]);assert.equal((await api.buildOpportunityRadarOps()).opportunities[0].confidence,52);
 const fallback=await opsFixture([],[],[{asset:'TEST',version,recordedAt:new Date(),confidence:99,signal:60,primaryDriversJson:'[]',negativeJson:'[]'}]);
 assert.equal((await fallback.buildMarketDnaOps()).profiles[0].confidence,null);
});
