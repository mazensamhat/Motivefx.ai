import {json} from "@/lib/api";
import {accessErrorResponse,requireTerminalSession} from "@/lib/terminal/auth";
import {requireFeature} from "@/lib/terminal/access";
import {entitlementsPlanForUser} from "@/lib/terminal/ios-reader";
import {readSavedResearch,changeSavedResearch,ResearchInputError,ResearchConflict} from "@/lib/terminal/saved-research";
export const dynamic="force-dynamic";
async function access(){const auth=await requireTerminalSession();if(!auth.ok)return auth;try{requireFeature(await entitlementsPlanForUser(auth.session.user),"decision_history");return auth;}catch(e){return {ok:false as const,response:accessErrorResponse(e)};}}
const response=(records:unknown)=>json({records},200,{headers:{"Cache-Control":"private, no-store"}});
export async function GET(){const auth=await access();if(!auth.ok)return auth.response;try{return response(await readSavedResearch(auth.session.user.id));}catch{return json({error:"Saved research unavailable. Retry without clearing existing copies."},503);}}
export async function POST(request:Request){const auth=await access();if(!auth.ok)return auth.response;
  const text=await request.text();if(text.length>8192)return json({error:"Research copy too long."},413);
  let body;try{body=JSON.parse(text);if(!body||typeof body!=="object"||Array.isArray(body))throw Error();}catch{return json({error:"Research action required."},400);}
  try{return response(await changeSavedResearch(auth.session.user.id,body));}catch(e){if(e instanceof ResearchInputError)return json({error:e.message},400);if(e instanceof ResearchConflict)return json({error:e.message},409);return json({error:"Research could not be saved. Please retry."},503);}
}
