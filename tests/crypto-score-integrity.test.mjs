import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {loadSiteModule as load} from './load-site-module.mjs';
const require=createRequire(new URL('../web/package.json',import.meta.url));
const react=require('react'),jsx=require('react/jsx-runtime'),{renderToStaticMarkup}=require('react-dom/server');
const truth=await load('../apps/site/src/lib/terminal/market-truth/signal-confluence.ts');
let recorded=[];
const engine=await load('../apps/site/src/lib/terminal/engines/probability.ts',{
 '@/lib/terminal/market-truth':{...truth,allowsDemoFeeds:()=>false},
 '@/lib/terminal/market-truth/record-from-views':{recordProbabilityViewsToLedger:views=>{recorded=views;}},
 '@/lib/marketing-copy':{OPPORTUNITY_RADAR_DEMO:[]},
});
const advisor=await load('../apps/site/src/lib/terminal/advisor-engine.ts',{'./feeds':{fetchWhaleAlerts:async()=>[{asset:'BTC',amountUsd:1000000,direction:'volume',note:'Reported 24h volume proxy'}]}});
const ratings=await load('../web/src/utils/motiveRating.ts',{'./signalClarity':{}});
const gauge=await load('../web/src/components/AiRadialGauge.tsx',{'react/jsx-runtime':jsx,'../utils/motiveRating':ratings});
const radar=await load('../web/src/components/OpportunityRadarBoard.tsx',{
 'react':react,'react/jsx-runtime':jsx,'lucide-react':require('lucide-react'),
 './ScoreHistoryLink':{ScoreHistoryLink:()=>null},
});

test('unsigned crypto activity cannot create or persist a directional score, even with a legacy strength',()=>{
 for(const confidence of [null,0,78,100]){
  const views=engine.buildProbabilityViews([{id:'crypto-BTC',module:'crypto',symbol:'BTC',confidence,signals:['Volume']}]);
  assert.equal(views.length,0);assert.equal(recorded.length,0);
 }
});

test('missing and invalid strengths never become default model scores; actual zero is retained',()=>{
 for(const confidence of [null,undefined,NaN,Infinity,-1,101])assert.equal(engine.buildProbabilityViews([{id:'stock-QA',module:'trades',confidence}]).length,0);
 const views=engine.buildProbabilityViews([{id:'stock-QA',module:'trades',confidence:0}]);
 assert.equal(views.length,1);assert.equal(views[0].factors.find(f=>f.key==='desk').score,0);
});

test('display direction derives from the actual composite score rather than a different desk input',()=>{
 const [view]=engine.buildProbabilityViews([{id:'stock-QA',module:'trades',confidence:68}]);
 assert.ok(view.probability<68);assert.equal(view.direction,'neutral');
});

test('crypto advisor preserves holding context without symbol-based scores, stance bias or invented prices',async()=>{
 const input=[{symbol:'BTC',amount:2,avg_cost:0},{symbol:'ETH',amount:1},{symbol:'SOL',amount:0}];const before=JSON.stringify(input);
 const {summary,recs}=await advisor.analyzeCryptoPortfolio(input);
 assert.equal(recs.length,3);assert.equal(JSON.stringify(input),before);
 for(const rec of recs){assert.equal(rec.confidence,null);assert.equal(rec.action,'unassessed');assert.match(rec.reasons.join(' '),/directional score is unavailable/);}
 const result=await advisor.buildAdvisorResponse('crypto',summary,recs);
 assert.match(result.ai_narrative,/Directional assessment unavailable/);assert.doesNotMatch(result.ai_narrative,/Constructive Stance Bias/);
});

test('unknown rating and gauge stay unavailable while true zero stays zero',()=>{
 assert.equal(ratings.resolveMotiveRating('unassessed',null).score,null);
 assert.equal(ratings.resolveMotiveRating('hold',0).score,0);
 const empty=renderToStaticMarkup(jsx.jsx(gauge.AiRadialGauge,{value:null}));
 assert.match(empty,/Unavailable/);assert.doesNotMatch(empty,/svg|0%|NaN/);
 const zero=renderToStaticMarkup(jsx.jsx(gauge.AiRadialGauge,{value:0}));assert.match(zero,/svg/);assert.doesNotMatch(zero,/Unavailable/);
});

test('radar retains unavailable context without counting it as a zero score or weakening signal',()=>{
 const [card]=radar.mapOpportunitiesToRadarCards([{id:'crypto-BTC',symbol:'BTC',module:'crypto',title:'Activity context',confidence:null,reasons:['Unsigned volume'],signals:[]}]);
 assert.equal(card.signalScore,null);assert.equal(card.status,'SCORE UNAVAILABLE');assert.equal(card.band,'unavailable');
 const markup=renderToStaticMarkup(jsx.jsx(radar.OpportunityRadarBoard,{cards:[card]}));
 assert.match(markup,/Signal score unavailable/);assert.doesNotMatch(markup,/Signal score 0|NaN|SCORE LOWER/);
});
