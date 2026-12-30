import { requireAdminCapability } from "@/lib/admin";
import { checkOddsAccess } from "@/lib/ops/odds-access";

export const dynamic="force-dynamic";
export const maxDuration=10;
export async function POST(request:Request){
  const auth=await requireAdminCapability("view_providers");
  if(!auth.ok)return Response.json({error:auth.error},{status:auth.status});
  if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({error:"Same-origin request required"},{status:403});
  return Response.json(await checkOddsAccess(),{headers:{"Cache-Control":"private, no-store"}});
}
