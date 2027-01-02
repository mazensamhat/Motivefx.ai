import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const require = createRequire(new URL('../web/package.json',import.meta.url));
const ts=require('typescript');
async function load(path,mocks={}) {
 const module={exports:{}};
 vm.runInNewContext(ts.transpileModule(await readFile(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
  module,exports:module.exports,console,setTimeout,clearTimeout,
  require:name=>{if(name in mocks)return mocks[name];throw Error(`Unmocked ${name}`);},
 });return module.exports;
}
const research=await load("../packages/shared/src/research-missions.ts");
const priority=await load("../packages/shared/src/research-priority.ts",{"./research-missions":research});
const saved=await load('../packages/shared/src/saved-data-state.ts');
const provenance=await load('../packages/shared/src/provenance.ts');
const quality=await load('../apps/site/src/lib/terminal/data-quality.ts',{'../../../../../packages/shared/src/provenance':provenance});
async function fixture({failed=false,count=0,trackedSymbols,shared}={}) {
 let reads=0;
 const api=await load('../apps/site/src/lib/terminal/home-briefing.ts',{
  './portfolio':{portfolioSnapshot:async()=>{reads++;if(failed)throw Error('pool unavailable');return {counts:{trades:count,penny:0,crypto:0},symbols:{trades:trackedSymbols ?? (count?['NVDA']:[]),penny:[],crypto:[]}};}},
  './data-quality':quality,
  '../../../../../packages/shared/src/research-priority':priority,
  '../../../../../packages/shared/src/research-missions':research,
  '../../../../../packages/shared/src/provenance':provenance,
  './shared-home-feeds':{getSharedHomeFeeds:shared ?? (async()=>({whales:[],lines:[],markets:[],congressTrades:[],options:[],penny:[],collectedAt:new Date().toISOString()}))},
  './bets':{listBets:async()=>[]},'./predictions':{listPredictions:async()=>[]},'./watchlist':{listWatchlist:async()=>[]},
  './feeds':{fetchCongressTrades:async()=>[],fetchLineMoves:async()=>[],fetchPredictionMarkets:async()=>[],fetchWhaleAlerts:async()=>[],scanPennyMovers:()=>[],scanUnusualOptions:()=>[]},
  './engines':{runPhase2Engines:()=>({probabilityViews:[],consensusBreaks:[],marketGenomes:[],signalGraph:{},consensusHistory:[],futureScenarios:{},themeSuggestions:[]}),enrichOpportunitiesWithProbability:x=>x},
  './intel-prefs':{getIntelPrefs:async()=>({themeWatchlist:[],alertRules:[],watchAgents:[]})},
  './signal-clarity':{pickSignalsForOpportunity:()=>[],stancePlainExplain:()=>''},
  '../../../../../packages/shared/src/saved-data-state':saved,
  '../../../../../packages/shared/src/briefing-period':{getBriefingPeriod:()=> 'morning',formatBriefingGreeting:()=> 'QA',formatBriefingKicker:()=> 'QA'},
 });return {api,reads:()=>reads};
}
test('a failed customer read produces unknown counts across every market',async()=>{
 const f=await fixture({failed:true});const b=await f.api.buildHomeBriefing({userId:'owner'});
 assert.equal(b.personalized.savedDataStatus,'unavailable');assert.equal(b.personalized.holdingsCount,null);assert.equal(b.personalized.watchlistCount,null);
 assert.ok(b.moduleSummaries.every(x=>x.count===null && x.newSignals===null));assert.doesNotMatch(b.personalized.intelNote,/add holdings/i);
});
test('a successful empty customer ledger remains a confirmed zero',async()=>{
 const f=await fixture();const b=await f.api.buildHomeBriefing({userId:'owner'});assert.equal(b.personalized.savedDataStatus,'available');assert.equal(b.personalized.holdingsCount,0);
});
test('loaded holdings retain their actual count',async()=>{
 const f=await fixture({count:3});const b=await f.api.buildHomeBriefing({userId:'owner'});assert.equal(b.personalized.holdingsCount,3);assert.equal(b.moduleSummaries[0].count,3);
});
test('anonymous briefings do not attempt customer database reads',async()=>{
 const f=await fixture({failed:true});const b=await f.api.buildHomeBriefing({userId:'demo'});assert.equal(f.reads(),0);assert.equal(b.personalized.savedDataStatus,'anonymous');
});

test('saved account reads start before a slow shared feed finishes and no historical comparison is invented',async()=>{
 let release;const wait=new Promise(resolve=>{release=resolve;});
 const f=await fixture({count:3,shared:()=>wait});
 const pending=f.api.buildHomeBriefing({userId:'owner'});
 assert.equal(f.reads(),1);
 release({whales:[],lines:[],markets:[],congressTrades:[],options:[],penny:[],collectedAt:new Date().toISOString()});
 const brief=await pending;assert.equal(brief.personalized.holdingsCount,3);
 assert.equal(brief.compareLens.length,0);assert.equal(brief.breakingNewsCount,0);
 assert.equal(brief.marketConfidence,'UNAVAILABLE');
 assert.match(brief.biggestRisk,/does not establish an overall risk assessment/);
 assert.doesNotMatch(brief.biggestRisk,/headline-driven|position sizing/i);
});

test('volume proxy drivers do not imply on-chain transfers or wallet clusters',async()=>{
 const f=await fixture({shared:async()=>({whales:[{asset:'BTC',amountUsd:1000000,sourceType:'DERIVED',note:'24h volume proxy',timestamp:new Date().toISOString()}],lines:[],markets:[],congressTrades:[],options:[],penny:[],collectedAt:new Date().toISOString()})});
 const brief=await f.api.buildHomeBriefing({userId:'demo'});
 assert.equal(brief.opportunities[0].dataQuality.kind,'derived');
 assert.equal(brief.opportunities[0].signals.join(', '),'Trading volume, Market activity, Volume proxy');
 assert.doesNotMatch(brief.opportunities[0].signals.join(' '),/whale|wallet|on-chain/i);
 assert.equal(brief.opportunities[0].confidence,null);
 assert.equal(brief.opportunities[0].scoreStatus,'UNAVAILABLE');
 assert.equal(brief.opportunities[0].stance,'unassessed');
 assert.equal(brief.opportunities[0].riskLevel,'unknown');
 assert.equal(brief.opportunities[0].stars,null);
});

test('Today forwards supplied contract references without guessing a model outcome side',async()=>{
 const reference={schemaVersion:'POLYMARKET_REFERENCE_V1',provider:'polymarket_gamma',marketId:'123',modelOutcomeTarget:null};
 const f=await fixture({shared:async()=>({whales:[],lines:[],markets:[{market:'Controlled binary question?',platform:'Polymarket',yes:.3,no:.7,outcomeReference:reference,timestamp:new Date().toISOString()}],congressTrades:[],options:[],penny:[],collectedAt:new Date().toISOString()})});
 const brief=await f.api.buildHomeBriefing({userId:'demo'});assert.equal(brief.opportunities[0].outcomeReference.marketId,'123');assert.equal(brief.opportunities[0].outcomeReference.modelOutcomeTarget,null);
});

test('Today retains actual source context without presenting heuristic weights as percentages',async()=>{
 const f=await fixture({count:1,shared:async()=>({whales:[],lines:[],markets:[],congressTrades:[],options:[{symbol:'NVDA',type:'call',volOiRatio:5,premium:50000,timestamp:new Date().toISOString()}],penny:[],collectedAt:new Date().toISOString()})});
 const brief=await f.api.buildHomeBriefing({userId:'owner'});
 assert.equal(brief.opportunities[0].symbol,'NVDA');
 assert.equal(brief.opportunities[0].dataQuality.provider,'Options flow');
 assert.equal(brief.opportunities[0].dataQuality.freshness,'fresh');
 assert.match(brief.topAiTip,/NVDA/);
 assert.match(brief.personalized.intelNote,/Radar hit: NVDA/);
 for(const text of [brief.topAiTip,brief.personalized.intelNote]) {
  assert.doesNotMatch(text,/\d+(?:\.\d+)?%\s*signal (?:attention|strength)/i);
  assert.match(text,/sources and limitations/);
 }
});

for(const [holding,signal,expected] of [
 ['A','NVDA',0],['NVDA','A',0],['NVDA','NVDAX',0],['NVDA','',0],['A','A',1],
 ['','NVDA',0],['NVDA','NVDA',1],[' $nvda ','NVDA',1],['NVDA',' $nvda ',1],
]) test(`Today relevance requires exact nonempty identity: ${JSON.stringify(holding)} vs ${JSON.stringify(signal)}`,async()=>{
 const f=await fixture({count:1,trackedSymbols:[holding],shared:async()=>({whales:[],lines:[],markets:[],congressTrades:[],options:[{symbol:signal,type:'call',volOiRatio:5,premium:50000,timestamp:new Date().toISOString()}],penny:[],collectedAt:new Date().toISOString()})});
 const brief=await f.api.buildHomeBriefing({userId:'owner'});
 assert.equal(brief.personalized.holdingsCount,1);
 assert.equal(brief.opportunities.length,1,'Unrelated feed evidence remains available for research');
 assert.equal(brief.personalized.radarSignalCount,expected);
 assert.equal(brief.personalized.radarHits.length,expected);
 assert.equal(brief.moduleSummaries.find(row=>row.module==='trades').newSignals,expected);
 assert.equal(brief.opportunities[0].relevance,expected?'Matches your holdings or watchlist':'Market context; no saved-symbol match');
 assert.equal(brief.opportunities[0].priorityReasons.includes('Matches your holdings or watchlist'),!!expected);
});
