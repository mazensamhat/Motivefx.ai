import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadSiteModule} from './load-site-module.mjs';
const stamp='2027-01-01T20:00:00.000Z';
const row=(name,sportKey='americanfootball_nfl')=>({matchup:`${name} Away @ ${name} Home`,sportKey,sport:sportKey==='americanfootball_nfl'?'NFL':'NHL',timestamp:stamp,line:{[`${name} Home`]:-110,[`${name} Away`]:100}});
const game=name=>({home_team:`${name} Home`,away_team:`${name} Away`,sport_key:'americanfootball_nfl',sport_title:'NFL',bookmakers:[{title:'QA Book',markets:[{key:'h2h',outcomes:[{name:`${name} Home`,price:-110},{name:`${name} Away`,price:100}]}]}]});
async function fixture(board,games=[],status=200){
 const requests=[],events=[];
 const feeds=await loadSiteModule('../apps/site/src/lib/terminal/feeds/index.ts',{
  './provider-json':{fetchProviderJson:()=>assert.fail('crypto provider must not run')},
  '../market-truth':{getDataMode:()=> 'PRODUCTION',allowsDemoFeeds:()=>false},
  '../provider-switches':{isProviderEnabled:()=>true},'../data-quality':{isOpenPrediction:()=>true},
  '../../ops/telemetry-envelope':{recordTelemetryDurable:async e=>events.push(e)},
  '../../../../../../packages/shared/src/insider-activity':{insiderActivity:()=>null},
 },'\nexport function seedFixture(key,value){lineMovesCache.set(key,{expires:Date.now()+600000,value});}',{
  process:{env:{THE_ODDS_API_KEY:'qa-fixture-only'}},
  fetch:async(url)=>{requests.push(new URL(url).pathname);return Response.json(games,{status,headers:{'x-requests-remaining':'499','x-requests-used':'1'}});},
 });
 feeds.seedFixture('board',{source:'live',provider:'sharp_api',updatedAt:'2027-01-01T19:00:00.000Z',...board});
 return {feeds,requests,events};
}
test('NFL fallback-only rows retain Odds provenance and their retrieval time, with cached repeat reads',async()=>{
 const f=await fixture({items:[row('Hockey','icehockey_nhl')],sharpDerived:[{matchup:'Hockey Away @ Hockey Home'}]},[game('NFL')]);
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');
 assert.equal(result.provider,'the_odds_api');assert.equal(result.source,'live');assert.notEqual(result.updatedAt,'2027-01-01T19:00:00.000Z');
 assert.deepEqual(Array.from(result.items,x=>x.matchup),['NFL Away @ NFL Home']);assert.equal(result.sharpDerived.length,0);
 await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');assert.deepEqual(f.requests,['/v4/sports/americanfootball_nfl/odds']);
 assert.equal(f.feeds.getOddsApiQuota().remaining,499);assert.equal(f.events[0].provider,'the_odds_api');
});
test('genuinely mixed contributing rows label both providers and preserve oldest retrieval time',async()=>{
 const primary=row('Primary');const f=await fixture({items:[primary],sharpDerived:[{matchup:primary.matchup,sharpSide:'Primary Home'}]},[game('Primary'),game('Fallback')]);
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');
 assert.equal(result.provider,'mixed');assert.equal(result.updatedAt,'2027-01-01T19:00:00.000Z');assert.equal(result.items.length,2);assert.equal(result.items[0],primary);
 const sharp=await f.feeds.fetchSharpActionWithMeta('americanfootball_nfl');assert.equal(sharp.provider,'sharp_api','Sharp-derived subset must not inherit mixed line-board attribution');assert.equal(sharp.items.length,1);assert.equal(f.requests.length,1);
});
test('duplicate-only fallback cannot claim to contribute rows',async()=>{
 const primary=row('Same');const f=await fixture({items:[primary]},[game('Same')]);
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');assert.equal(result.provider,'sharp_api');assert.equal(result.items.length,1);assert.equal(result.updatedAt,'2027-01-01T19:00:00.000Z');
});
test('sample primary rows cannot be promoted to live by a successful fallback',async()=>{
 const f=await fixture({source:'demo',provider:undefined,items:[row('SAMPLE')]},[game('Actual')]);
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');assert.equal(result.provider,'the_odds_api');assert.equal(result.source,'live');assert.deepEqual(Array.from(result.items,x=>x.matchup),['Actual Away @ Actual Home']);
});
test('failed fallback preserves the real primary rows and source',async()=>{
 const f=await fixture({items:[row('Primary')]},{error_code:'OUT_OF_USAGE_CREDITS'},401);
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');assert.equal(result.provider,'sharp_api');assert.equal(result.items.length,1);assert.match(result.error,/unauthorized/);assert.equal(f.requests.length,1);
});
test('a sufficiently populated primary board makes no Odds request',async()=>{
 const f=await fixture({items:[row('One'),row('Two'),row('Three'),row('Four')]});
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');assert.equal(result.provider,'sharp_api');assert.equal(f.requests.length,0);
});
test('two contributing batches from the same provider remain single-provider',async()=>{
 const f=await fixture({provider:'the_odds_api',items:[row('One')]},[game('Two')]);
 assert.equal((await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl')).provider,'the_odds_api');
});
test('an older cached fallback keeps a genuinely mixed board from claiming newer freshness',async()=>{
 const f=await fixture({items:[row('Primary')]});
 f.feeds.seedFixture('sport:americanfootball_nfl',{source:'live',provider:'the_odds_api',updatedAt:'2027-01-01T18:00:00.000Z',items:[row('Fallback')]});
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');assert.equal(result.provider,'mixed');assert.equal(result.updatedAt,'2027-01-01T18:00:00.000Z');assert.equal(f.requests.length,0);
});
