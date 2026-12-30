import {matchingMissionEvidence, type ResearchEvidence, type ResearchMission} from "./research-missions";

const contains=(text:string,term:string)=>{
  const normalize=(value:string)=>` ${value.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()} `;
  return term.trim().length>=2&&normalize(text).includes(normalize(term));
};
/** Asset identity is exact; saved interest text uses the separate phrase matcher. */
export function matchesTrackedSymbol(tracked:Set<string>,symbol:string):boolean {
  const normalize=(value:string)=>value.trim().replace(/^\$/,"").trim().toUpperCase();
  const identity=normalize(symbol);
  return !!identity&&[...tracked].some(value=>normalize(value)===identity);
}
/** Personal relevance is separate from evidence quality and model strength. */
export function researchPriority(evidence:ResearchEvidence,tracked:Set<string>,missions:ResearchMission[],themes:string[],now=new Date()):string[] {
  const reasons:string[]=[];
  if(matchesTrackedSymbol(tracked,evidence.symbol))reasons.push("Matches your holdings or watchlist");
  if(missions.some(m=>m.status==="active"&&Date.parse(m.expiresAt)>now.getTime()&&matchingMissionEvidence(m,[evidence]).length))reasons.push("Matches an active research question");
  if(themes.some(theme=>contains(`${evidence.symbol} ${evidence.summary}`,theme)))reasons.push("Matches a saved interest");
  return reasons;
}
