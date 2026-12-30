import {randomUUID} from "node:crypto";
import {prisma} from "@motivefx/database";
import {createResearchMission,evaluateResearchMissions,normalizeResearchMissions,MISSION_LIMIT,type ResearchMission} from "../../../../../packages/shared/src/research-missions";
export class MissionConflict extends Error {}
export class MissionInputError extends Error {}
export async function changeResearchMission(userId:string,input:unknown) {
  if(!input||typeof input!=="object")throw new MissionInputError("Mission action required.");
  const body=input as Record<string,unknown>;
  const row=await prisma.userIntelPref.findUnique({where:{userId}});
  const raw=row?.prefsJson?JSON.parse(row.prefsJson):{};
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Saved research settings are unavailable.");
  let missions=normalizeResearchMissions(raw.researchMissions);
  if(body.action==="create"){
    if(missions.length>=MISSION_LIMIT)throw new MissionInputError(`Keep at most ${MISSION_LIMIT} saved missions. Remove a completed mission before adding another.`);
    try{missions=[createResearchMission(body.mission,randomUUID()),...missions];}catch(error){throw new MissionInputError(error instanceof Error?error.message:"Invalid mission details.");}
  }else{
    const mission=missions.find(m=>m.id===body.id);if(!mission)throw new MissionInputError("Mission not found.");
    if(body.action==="remove"){
      if(!["completed","expired"].includes(mission.status)&&Date.parse(mission.expiresAt)>Date.now())throw new MissionInputError("Complete a mission before removing it.");
      missions=missions.filter(m=>m.id!==mission.id);
    }else{
      const status=body.action==="pause"?"paused":body.action==="resume"?"active":body.action==="complete"?"completed":null;
      if(!status)throw new MissionInputError("Unsupported mission action.");
      if(status!=="completed"&&(mission.status==="completed"||mission.status==="expired"||Date.parse(mission.expiresAt)<=Date.now()))throw new MissionInputError("This mission has ended. Create a new mission to continue.");
      missions=missions.map(m=>m.id===mission.id?{...m,status}:m);
    }
  }
  const prefsJson=JSON.stringify({...raw,researchMissions:missions});
  if(row){const changed=await prisma.userIntelPref.updateMany({where:{userId,prefsJson:row.prefsJson},data:{prefsJson}});if(changed.count!==1)throw new MissionConflict("Research settings changed in another window. Refresh and retry.");}
  else {try{await prisma.userIntelPref.create({data:{userId,prefsJson}});}catch(error){if((error as {code?:string}).code==="P2002")throw new MissionConflict("Research settings changed. Refresh and retry.");throw error;}}
  return missions;
}
export async function refreshResearchMissions(userId:string,prefsJson:string,opportunities:unknown[]) {
  const raw=JSON.parse(prefsJson);
  const now=new Date(),day=now.toISOString().slice(0,10);
  const stored=raw.researchDailyUsage;
  const used=stored?.day===day&&Number.isInteger(stored.updates)?Math.max(0,Math.min(6,stored.updates)):0;
  const result=evaluateResearchMissions(normalizeResearchMissions(raw.researchMissions),opportunities,now,used);
  if(!result.changed)return 0;
  const saved=await prisma.userIntelPref.updateMany({where:{userId,prefsJson},data:{prefsJson:JSON.stringify({...raw,researchMissions:result.missions,researchDailyUsage:{day,updates:used+result.updates}})}});
  // A concurrent user edit wins. The next scheduled pass can safely try again.
  return saved.count===1?result.updates:0;
}
export type {ResearchMission};
