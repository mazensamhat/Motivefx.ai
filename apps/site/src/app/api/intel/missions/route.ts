import {json,unauthorized} from "@/lib/api";
import {getSession} from "@/lib/session";
import {getIntelPrefs} from "@/lib/terminal/intel-prefs";
import {changeResearchMission,MissionConflict,MissionInputError} from "@/lib/terminal/research-missions";
export const dynamic="force-dynamic";
export async function GET(){
  const session=await getSession();if(!session?.id)return unauthorized();
  try{return json({missions:(await getIntelPrefs(session.id,{strict:true})).researchMissions??[]},200,{headers:{"Cache-Control":"private, no-store"}});}
  catch{return json({error:"Saved missions are unavailable. Please retry."},503);}
}
export async function POST(request:Request){
  const session=await getSession();if(!session?.id)return unauthorized();
  const text=await request.text();if(text.length>8192)return json({error:"Mission details are too long."},413);
  let body:unknown;try{body=JSON.parse(text);}catch{return json({error:"JSON details required."},400);}
  try{return json({missions:await changeResearchMission(session.id,body)},200,{headers:{"Cache-Control":"private, no-store"}});}
  catch(error){if(error instanceof MissionConflict)return json({error:error.message},409);
    if(error instanceof MissionInputError)return json({error:error.message},400);
    return json({error:"Mission could not be saved. Please retry."},503);}
}
