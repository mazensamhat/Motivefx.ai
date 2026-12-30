import {safeResearchUrl,type ResearchEvidence} from "./research-missions";
export type SavedResearch={id:string;savedAt:string;evidence:ResearchEvidence};
export const SAVED_RESEARCH_LIMIT=20;
const text=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
export function researchCopy(input:unknown):ResearchEvidence {
  if(!input||typeof input!=="object")throw Error("Evidence details required.");
  const e=input as Record<string,unknown>;
  if(!text(e.id,240)||!text(e.symbol,200)||!text(e.summary,600))throw Error("A source observation is required.");
  return {id:text(e.id,240),symbol:text(e.symbol,200),market:text(e.market,20),summary:text(e.summary,600),provider:text(e.provider,100)||"Source not provided",
    observedAt:typeof e.observedAt==="string"&&Number.isFinite(Date.parse(e.observedAt))?new Date(e.observedAt).toISOString():null,
    freshness:["fresh","stale"].includes(String(e.freshness))?String(e.freshness):"unknown",kind:["observed","derived"].includes(String(e.kind))?String(e.kind):"unknown",
    score:typeof e.score==="number"&&Number.isFinite(e.score)&&e.score>=0&&e.score<=100?e.score:null,risk:text(e.risk,30)||"unknown",
    limitations:Array.isArray(e.limitations)?e.limitations.slice(0,3).map(x=>text(x,300)).filter(Boolean):[],invalidatedBy:text(e.invalidatedBy,300)||"New evidence could change this view.",sourceUrl:safeResearchUrl(e.sourceUrl)};
}
export function normalizeSavedResearch(input:unknown):SavedResearch[] {
  if(!Array.isArray(input))return [];
  return input.slice(0,SAVED_RESEARCH_LIMIT).flatMap(row=>{
    try{if(!row||!/^[a-zA-Z0-9_-]{1,100}$/.test(row.id)||!Number.isFinite(Date.parse(row.savedAt)))return [];
      return [{id:row.id,savedAt:new Date(row.savedAt).toISOString(),evidence:researchCopy(row.evidence)}];
    }catch{return [];}
  });
}
export function researchCsv(rows:SavedResearch[]):string {
  const cell=(value:unknown)=>{const s=String(value??"");return `"${(/^[\s]*[=+\-@]/.test(s)?"'":"")+s.replaceAll('"','""')}"`;};
  return [["symbol","market","summary","provider","observed_at","saved_at","recorded_freshness","kind","model_score","limitations","source_url","risk","invalidated_by"],...rows.map(r=>[r.evidence.symbol,r.evidence.market,r.evidence.summary,r.evidence.provider,r.evidence.observedAt,r.savedAt,r.evidence.freshness,r.evidence.kind,r.evidence.score,r.evidence.limitations.join("; "),r.evidence.sourceUrl,r.evidence.risk,r.evidence.invalidatedBy])].map(row=>row.map(cell).join(",")).join("\r\n");
}
