import { json } from "@/lib/api";
import { moduleAccessResponse, resolveAccess } from "@/lib/terminal/request-access";
import { fetchCongressTrades } from "@/lib/terminal/feeds";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await resolveAccess(request, "trades");
    const items=await fetchCongressTrades(10);
    return json({items,coverage:items.length?"demo":"unavailable",notice:items.length?"Illustrative disclosures only. Not verified filings.":"Verified congressional disclosure coverage is not available. This is not a no-activity result."});
  } catch (err) {
    return moduleAccessResponse(err);
  }
}
