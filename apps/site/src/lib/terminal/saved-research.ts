import {randomUUID} from "node:crypto";
import {prisma} from "@motivefx/database";
import {normalizeSavedResearch,researchCopy,SAVED_RESEARCH_LIMIT} from "../../../../../packages/shared/src/saved-research";
export class ResearchInputError extends Error {}
export class ResearchConflict extends Error {}
export async function readSavedResearch(userId:string){
  const row=await prisma.userIntelPref.findUnique({where:{userId}});
  return normalizeSavedResearch(row?.prefsJson?JSON.parse(row.prefsJson).savedResearch:[]);
}
export async function changeSavedResearch(userId:string,body:Record<string,unknown>){
  const row=await prisma.userIntelPref.findUnique({where:{userId}});
  const raw=row?.prefsJson?JSON.parse(row.prefsJson):{};
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Saved research settings unavailable.");
  let records=normalizeSavedResearch(raw.savedResearch);
  if(body.action==="save"){
    let evidence;try{evidence=researchCopy(body.evidence);}catch(e){throw new ResearchInputError(e instanceof Error?e.message:"Invalid evidence.");}
    if(records.some(r=>JSON.stringify(r.evidence)===JSON.stringify(evidence)))return records;
    if(records.length>=SAVED_RESEARCH_LIMIT)throw new ResearchInputError("Keep at most 20 saved research copies. Export and remove an old copy before saving another.");
    records=[{id:randomUUID(),savedAt:new Date().toISOString(),evidence},...records];
  }else if(body.action==="remove"){
    if(!records.some(r=>r.id===body.id))throw new ResearchInputError("Saved copy not found.");
    records=records.filter(r=>r.id!==body.id);
  }else throw new ResearchInputError("Unsupported research action.");
  const prefsJson=JSON.stringify({...raw,savedResearch:records});
  if(row){const changed=await prisma.userIntelPref.updateMany({where:{userId,prefsJson:row.prefsJson},data:{prefsJson}});if(changed.count!==1)throw new ResearchConflict("Research changed in another window. Refresh and retry.");}
  else try{await prisma.userIntelPref.create({data:{userId,prefsJson}});}catch(e){if((e as {code?:string}).code==="P2002")throw new ResearchConflict("Research changed. Refresh and retry.");throw e;}
  return records;
}
