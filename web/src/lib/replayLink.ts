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
