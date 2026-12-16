import {matchingMissionEvidence, type ResearchEvidence, type ResearchMission} from "./research-missions";

const contains=(text:string,term:string)=>{
  const normalize=(value:string)=>` ${value.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()} `;
  return term.trim().length>=2&&normalize(text).includes(normalize(term));
};
/** Personal relevance is separate from evidence quality and model strength. */
export function researchPriority(evidence:ResearchEvidence,tracked:Set<string>,missions:ResearchMission[],themes:string[],now=new Date()):string[] {
  const reasons:string[]=[];
  if([...tracked].some(symbol=>contains(evidence.symbol,symbol)))reasons.push("Matches your holdings or watchlist");
  if(missions.some(m=>m.status==="active"&&Date.parse(m.expiresAt)>now.getTime()&&matchingMissionEvidence(m,[evidence]).length))reasons.push("Matches an active research question");
  if(themes.some(theme=>contains(`${evidence.symbol} ${evidence.summary}`,theme)))reasons.push("Matches a saved interest");
  return reasons;
}
