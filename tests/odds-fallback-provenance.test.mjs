import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadSiteModule} from './load-site-module.mjs';
const predictionReference=await loadSiteModule('../apps/site/src/lib/terminal/prediction-reference.ts');
const stamp='2027-01-01T20:00:00.000Z';
const row=(name,sportKey='americanfootball_nfl')=>({matchup:`${name} Away @ ${name} Home`,sportKey,sport:({americanfootball_nfl:'NFL',americanfootball_ncaaf:'NCAAF',basketball_nba:'NBA',basketball_wnba:'WNBA',basketball_ncaab:'NCAAB',icehockey_nhl:'NHL'}[sportKey]??'Other'),timestamp:stamp,line:{[`${name} Home`]:-110,[`${name} Away`]:100}});
const game=(name,sportKey='americanfootball_nfl')=>({home_team:`${name} Home`,away_team:`${name} Away`,sport_key:sportKey,sport_title:sportKey==='americanfootball_nfl'?'NFL':'NBA',bookmakers:[{title:'QA Book',markets:[{key:'h2h',outcomes:[{name:`${name} Home`,price:-110},{name:`${name} Away`,price:100}]}]}]});
async function fixture(board,games=[],status=200,mode='PRODUCTION'){
 const requests=[],events=[];
 const feeds=await loadSiteModule('../apps/site/src/lib/terminal/feeds/index.ts',{
  './provider-json':{fetchProviderJson:()=>assert.fail('crypto provider must not run')},
  '../market-truth':{getDataMode:()=>mode,allowsDemoFeeds:value=>value!=='PRODUCTION'},
  '../provider-switches':{isProviderEnabled:()=>true},'../prediction-reference':predictionReference,'../data-quality':{isOpenPrediction:()=>true},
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

for(const [requested,other] of [['americanfootball_nfl','americanfootball_ncaaf'],['basketball_nba','basketball_wnba'],['basketball_nba','basketball_ncaab']])test(`explicit ${requested} never treats ${other} rows as league matches`,async()=>{
 const f=await fixture({items:Array.from({length:4},(_,i)=>row(`Other-${i}`,other))},[game('Requested',requested)]);
 const result=await f.feeds.fetchLineMovesWithMeta(requested);
 assert.equal(result.provider,'the_odds_api');assert.deepEqual(Array.from(result.items,x=>x.sportKey),[requested]);
 assert.deepEqual(f.requests,[`/v4/sports/${requested}/odds`]);
});
test('unavailable exact league is explicitly disclosed before a mixed-board fallback',async()=>{
 const f=await fixture({items:Array.from({length:4},(_,i)=>row(`College-${i}`,'americanfootball_ncaaf'))},[]);
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');
 assert.match(result.error,/No live americanfootball_nfl lines right now.*showing mixed board/);
 assert.equal(f.requests.length,1);assert.equal(result.provider,'sharp_api');
});
test('an exact populated league remains isolated with no new fallback requests',async()=>{
 const items=[...Array.from({length:4},(_,i)=>row(`NFL-${i}`)),row('College','americanfootball_ncaaf')];
 const f=await fixture({items});const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');
 assert.equal(result.items.length,4);assert.ok(result.items.every(x=>x.sportKey==='americanfootball_nfl'));assert.equal(f.requests.length,0);
});

test('production total unavailability returns no sample rows or sample promise',async()=>{
 const f=await fixture({source:'demo',provider:undefined,items:[]},[]);
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');
 assert.equal(result.items.length,0);assert.doesNotMatch(result.error,/showing sample lines/i);assert.match(result.error,/unavailable/);
});
test('explicit review mode retains clearly tagged samples when no live board exists',async()=>{
 const f=await fixture({source:'demo',provider:undefined,items:[]},[],200,'APP_REVIEW');
 const result=await f.feeds.fetchLineMovesWithMeta('americanfootball_nfl');assert.equal(result.source,'demo');assert.ok(result.items.length>0);assert.match(result.error,/showing sample lines/);
});
