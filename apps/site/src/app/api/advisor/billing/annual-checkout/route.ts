import {json} from "@/lib/api";
/** Retired annual promotion: never create a customer or checkout session. */
export async function POST(){
  return json({error:"The annual Elite offer is no longer available. Choose a current monthly plan."},410);
}
