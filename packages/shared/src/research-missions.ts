export const MISSION_LIMIT = 6;
export const DAILY_RESEARCH_UPDATES = 6;
export const RESEARCH_MARKETS = ["all","trades","penny","crypto","betting","predictions"] as const;
export type ResearchMarket = typeof RESEARCH_MARKETS[number];
export type ResearchEvidence = {id:string;symbol:string;market:string;summary:string;provider:string;observedAt:string|null;freshness:string;kind:string;score:number|null;risk:string;limitations:string[];invalidatedBy:string;sourceUrl?:string};
export type MissionEvent = {id:string;at:string;kind:"created"|"evidence"|"expired";summary:string;evidence:ResearchEvidence[]};
export type ResearchMission = {id:string;question:string;terms:string[];market:ResearchMarket;status:"active"|"paused"|"completed"|"expired";createdAt:string;expiresAt:string;fingerprint?:string;updateDay?:string;updatesToday?:number;events:MissionEvent[]};
const clean=(value:unknown,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";
const words=(value:string)=>" "+value.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()+" ";
export function safeResearchUrl(value:unknown):string|undefined {
  if(typeof value!=="string"||value.length>500)return undefined;
  try{const url=new URL(value);if(url.protocol!=="https:"||url.username||url.password)return undefined;
    if(!["polymarket.com","www.polymarket.com","www.coingecko.com","coingecko.com","www.sec.gov","sec.gov"].includes(url.hostname))return undefined;
    url.search="";url.hash="";return url.toString();
  }catch{return undefined;}
}
export function evidenceFromOpportunity(input:unknown):ResearchEvidence|null {
  if(!input||typeof input!=="object")return null;
  const row=input as Record<string,unknown>, q=(row.dataQuality??{}) as Record<string,unknown>;
  const symbol=clean(row.symbol,200);if(!symbol)return null;
  const reasons=Array.isArray(row.reasons)?row.reasons.filter((x):x is string=>typeof x==="string"):[];
  const rawScore=row.probability??row.confidence;
  const score=typeof rawScore==="number"?rawScore:NaN;
  const at=typeof q.observedAt==="string"&&Number.isFinite(Date.parse(q.observedAt))?q.observedAt:null;
  return {id:clean(row.id,240)||symbol,symbol,market:clean(row.module,20),summary:(reasons[0]||clean(row.title,600)||"Source explanation unavailable").slice(0,600),
    provider:clean(q.provider,100)||"Source not provided",observedAt:at,freshness:["fresh","stale"].includes(String(q.freshness))?String(q.freshness):"unknown",
    kind:q.kind==="derived"?"derived":q.kind==="observed"?"observed":"unknown",score:Number.isFinite(score)&&score>=0&&score<=100?score:null,risk:clean(row.riskLevel,30)||"unknown",
    limitations:["Independent corroboration is not established.",...(Array.isArray(row.conflictingEvidence)?row.conflictingEvidence.filter((x):x is string=>typeof x==="string").slice(0,2).map(x=>x.slice(0,300)):[])],
    invalidatedBy:clean(row.invalidatedBy,300)||"Newer or contradictory evidence could change this assessment.",sourceUrl:safeResearchUrl(row.sourceUrl)};
}
export function normalizeResearchMissions(value:unknown):ResearchMission[] {
  if(!Array.isArray(value))return [];
  const missions=value.slice(0,MISSION_LIMIT).flatMap((item)=>{
    if(!item||typeof item!=="object")return [];
    const row=item as ResearchMission;
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(row.id)||typeof row.question!=="string"||!Array.isArray(row.terms)||!Number.isFinite(Date.parse(row.expiresAt))||!Number.isFinite(Date.parse(row.createdAt)))return [];
    return [{id:row.id,question:row.question.slice(0,400),terms:row.terms.filter(x=>typeof x==="string"&&x.trim().length>=2).slice(0,6).map(x=>x.trim().slice(0,80)),market:RESEARCH_MARKETS.includes(row.market)?row.market:"all",
      status:["active","paused","completed","expired"].includes(row.status)?row.status:"paused",createdAt:row.createdAt,expiresAt:row.expiresAt,
      fingerprint:typeof row.fingerprint==="string"?row.fingerprint.slice(0,100):undefined,
      updateDay:typeof row.updateDay==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(row.updateDay)?row.updateDay:undefined,
      updatesToday:typeof row.updatesToday==="number"&&Number.isInteger(row.updatesToday)?Math.max(0,Math.min(DAILY_RESEARCH_UPDATES,row.updatesToday)):undefined,
      events:Array.isArray(row.events)?row.events.slice(0,12).filter(e=>e&&typeof e.id==="string"&&typeof e.summary==="string"&&["created","evidence","expired"].includes(e.kind)&&Number.isFinite(Date.parse(e.at))).map(e=>({id:e.id.slice(0,100),at:new Date(e.at).toISOString(),kind:e.kind,summary:e.summary.slice(0,700),evidence:Array.isArray(e.evidence)?e.evidence.slice(0,3).flatMap(item=>{
        if(!item||typeof item!=="object"||!clean(item.symbol,200))return [];
        return [{id:clean(item.id,240),symbol:clean(item.symbol,200),market:clean(item.market,20),summary:clean(item.summary,600),provider:clean(item.provider,100),observedAt:typeof item.observedAt==="string"&&Number.isFinite(Date.parse(item.observedAt))?new Date(item.observedAt).toISOString():null,freshness:["fresh","stale"].includes(item.freshness)?item.freshness:"unknown",kind:item.kind==="derived"?"derived":item.kind==="observed"?"observed":"unknown",score:typeof item.score==="number"&&Number.isFinite(item.score)&&item.score>=0&&item.score<=100?item.score:null,risk:clean(item.risk,30),limitations:Array.isArray(item.limitations)?item.limitations.filter(x=>typeof x==="string").slice(0,3).map(x=>x.slice(0,300)):[],invalidatedBy:clean(item.invalidatedBy,300),sourceUrl:safeResearchUrl(item.sourceUrl)}];
      }):[]})):[]} as ResearchMission];
  });
  // A bounded recent history fits in the existing preference row; oldest events expire first.
  while(JSON.stringify(missions).length>32_000){
    const candidates=missions.filter(m=>m.events.length>1).sort((a,b)=>Date.parse(a.events[a.events.length-1]!.at)-Date.parse(b.events[b.events.length-1]!.at));
    if(candidates.length){candidates[0]!.events.pop();continue;}
    const largest=missions.flatMap(m=>m.events).filter(e=>e.evidence.length).sort((a,b)=>JSON.stringify(b.evidence).length-JSON.stringify(a.evidence).length)[0];
    if(!largest)break;largest.evidence.pop();
  }
  return missions;
}
export function createResearchMission(input:unknown,id:string,now=new Date()):ResearchMission {
  if(!input||typeof input!=="object")throw Error("Mission details are required.");
  const row=input as Record<string,unknown>, question=clean(row.question,400);
  const terms=Array.isArray(row.terms)?[...new Set(row.terms.filter((x):x is string=>typeof x==="string").map(x=>x.trim()).filter(Boolean))]:[];
  if(question.length<12)throw Error("Describe the research question in at least 12 characters.");
  if(!terms.length||terms.length>6||terms.some(x=>x.length<2||x.length>80||!/[a-z0-9]/i.test(x)))throw Error("Add one to six matching terms, with 2–80 characters each.");
  if(!RESEARCH_MARKETS.includes(row.market as ResearchMarket))throw Error("Choose a supported market.");
  const days=Number(row.days);if(![7,14,30].includes(days))throw Error("Choose a 7, 14 or 30 day mission.");
  return {id,question,terms,market:row.market as ResearchMarket,status:"active",createdAt:now.toISOString(),expiresAt:new Date(now.getTime()+days*86400000).toISOString(),events:[{id:`${id}-created`,at:now.toISOString(),kind:"created",summary:"Mission saved. Waiting for matching evidence in MotiveFX’s shared data.",evidence:[]}]};
}
export function matchingMissionEvidence(mission:ResearchMission,evidence:ResearchEvidence[]):ResearchEvidence[] {
  return evidence.filter(item=>(mission.market==="all"||mission.market===item.market)&&mission.terms.some(term=>words(`${item.symbol} ${item.summary}`).includes(words(term)))).slice(0,3);
}
export function evaluateResearchMissions(missions:ResearchMission[],opportunities:unknown[],now=new Date(),accountUpdatesToday=0):{missions:ResearchMission[];changed:boolean;updates:number} {
  const evidence=opportunities.map(evidenceFromOpportunity).filter((e):e is ResearchEvidence=>!!e&&e.freshness==="fresh"&&!!e.observedAt&&now.getTime()-Date.parse(e.observedAt)<=15*60000&&Date.parse(e.observedAt)<=now.getTime()+60000);
  const day=now.toISOString().slice(0,10);
  let updates=0,changed=false;
  const todayCount=(m:ResearchMission)=>m.updateDay===day&&m.updatesToday!=null?m.updatesToday:m.events.filter(e=>e.kind==="evidence"&&e.at.startsWith(day)).length;
  let remaining=Math.max(0,DAILY_RESEARCH_UPDATES-Math.max(accountUpdatesToday,missions.reduce((sum,m)=>sum+todayCount(m),0)));
  const next=missions.map(m=>{
    if(m.status==="completed"||m.status==="expired")return m;
    if(Date.parse(m.expiresAt)<=now.getTime()){changed=true;return {...m,status:"expired" as const,events:[{id:`${m.id}-expired`,at:now.toISOString(),kind:"expired" as const,summary:"Mission reached its end date. Its evidence history is retained.",evidence:[]},...m.events].slice(0,12)};}
    if(m.status!=="active"||remaining===0)return m;
    const matches=matchingMissionEvidence(m,evidence);if(!matches.length)return m;
    const signature=JSON.stringify(matches.map(e=>[e.id,e.provider,e.kind,e.risk,e.score==null?null:Math.floor(e.score/10),e.summary.replace(/[\d.,]+/g,"#"),e.limitations,e.invalidatedBy]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
    let hash=2166136261;for(let i=0;i<signature.length;i++){hash^=signature.charCodeAt(i);hash=Math.imul(hash,16777619);}const fingerprint=(hash>>>0).toString(16);
    if(fingerprint===m.fingerprint)return m;
    remaining--;updates++;changed=true;
    const prior=m.events.find(event=>event.kind==="evidence")?.evidence??[];
    const changes=matches.flatMap(e=>{
      const previous=prior.find(p=>p.id===e.id);
      if(!previous)return `${e.symbol}: new matching observation`;
      if(JSON.stringify(e.limitations)!==JSON.stringify(previous.limitations)||e.invalidatedBy!==previous.invalidatedBy)return `${e.symbol}: limitations or conflicting context changed`;
      if(e.provider!==previous.provider||e.kind!==previous.kind)return `${e.symbol}: source context changed`;
      if(e.risk===previous.risk&&(e.score==null?null:Math.floor(e.score/10))===(previous.score==null?null:Math.floor(previous.score/10))&&e.summary.replace(/[\d.,]+/g,"#")===previous.summary.replace(/[\d.,]+/g,"#"))return [];
      return `${e.symbol}: recorded assessment changed`;
    }).join("; ");
    return {...m,fingerprint,updateDay:day,updatesToday:todayCount(m)+1,events:[{id:`${m.id}-${now.getTime()}`,at:now.toISOString(),kind:"evidence" as const,summary:`${changes||"Matching coverage changed; a missing observation is not proof of no activity"}. Review the sources; this is not independent corroboration.`.slice(0,700),evidence:matches},...m.events].slice(0,12)};
  });
  return {missions:changed?normalizeResearchMissions(next):next,changed,updates};
}
