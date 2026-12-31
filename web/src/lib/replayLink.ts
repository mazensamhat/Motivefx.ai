const fields=["market","symbol","from","to","identity","pageSize"] as const;
/** Public recorded identities only; no account identifiers, tokens or raw evidence. */
export function replayComparisonLink(pathname:string,query:string,beforeId:string,afterId:string){
  const source=new URLSearchParams(query); const target=new URLSearchParams({replay:"history"});
  for(const key of fields){const value=source.get(key);if(value)target.set(`replay_${key}`,value);}
  target.set("replay_before",beforeId);target.set("replay_after",afterId);
  return `${pathname}?${target}#v2-track-record`;
}
export function readReplayLink(search:string){
  const input=new URLSearchParams(search);
  if(input.get("replay")!=="history")return null;
  const query=new URLSearchParams();for(const key of fields){const value=input.get(`replay_${key}`);if(value)query.set(key,value);}
  const before=input.get("replay_before"),after=input.get("replay_after");
  if(!before||!after||!query.get("market")||!query.get("symbol")||!query.get("from")||!query.get("to"))return null;
  return {query:query.toString(),before,after,market:query.get("market")!,symbol:query.get("symbol")!,
    from:query.get("from")!.replace(/Z$/,""),to:query.get("to")!.replace(/Z$/,""),identity:query.get("identity")??"",pageSize:query.get("pageSize")??"50"};
}
export function scoreHistoryLink(market?:string,symbol?:string,recordedAt?:string|null,now=Date.now()){
  const markets:Record<string,string>={stocks:'stocks',trades:'stocks',penny:'penny',crypto:'crypto',sports:'sports',betting:'sports',predictions:'predictions'};
  const query=new URLSearchParams({replay:'history'});const mapped=market&&typeof markets[market]==="string"?markets[market]:undefined;
  if(mapped)query.set('replay_market',mapped);
  if(mapped&&symbol?.trim()&&symbol.trim().length<=240){
    const at=recordedAt?Date.parse(recordedAt):now;const end=Number.isFinite(at)?at:now;
    query.set('replay_symbol',symbol.trim());query.set('replay_from',new Date(end-90*86400000).toISOString());query.set('replay_to',new Date(end+1).toISOString());
  }
  return `/terminal/index.html?${query}#v2-track-record`;
}
export function readReplayLookup(search:string){
  const input=new URLSearchParams(search);if(input.get('replay')!=='history')return null;
  const market=input.get('replay_market')??'',symbol=input.get('replay_symbol')??'',from=input.get('replay_from')??'',to=input.get('replay_to')??'';
  if(!['stocks','penny','crypto','sports','predictions'].includes(market)||!symbol.trim()||symbol.length>240||!Number.isFinite(Date.parse(from))||!Number.isFinite(Date.parse(to))||Date.parse(from)>=Date.parse(to))return null;
  return {market,symbol,from:from.replace(/Z$/,''),to:to.replace(/Z$/,''),identity:input.get('replay_identity')??'',pageSize:'50'};
}
