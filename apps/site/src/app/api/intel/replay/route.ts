import { prisma } from "@motivefx/database";
import { json } from "@/lib/api";
import { requireFeature, requireModule } from "@/lib/terminal/access";
import { accessErrorResponse, requireTerminalSession } from "@/lib/terminal/auth";
import { entitlementsPlanForUser } from "@/lib/terminal/ios-reader";
import { compareSnapshots, parseReplayLookup, replayPage, snapshotIdentity, REPLAY_LIMITS } from "@/lib/terminal/historical-replay";

export const dynamic = "force-dynamic";
export const maxDuration = 10;
const headers = { "Cache-Control": "private, no-store" };
const select = { id: true, symbol: true, motiveSignal: true, confidence: true, stance: true,
  engineVersion: true, recordedAt: true, evidenceJson: true, signalEvidenceJson: true } as const;

export async function GET(request: Request) {
  let auth;
  try { auth = await requireTerminalSession({ recordLastSeen: false }); }
  catch { return json({ error: "Account verification is unavailable. No historical lookup was performed." }, 503, { headers }); }
  if (!auth.ok) return auth.response;
  const params = new URL(request.url).searchParams;
  let query;
  try { query = parseReplayLookup(params); }
  catch (error) { return json({ error: error instanceof Error ? error.message : "Invalid lookup." }, 400, { headers }); }
  let plan;
  try { plan = await entitlementsPlanForUser(auth.session.user); }
  catch { return json({ error: "Research access verification is unavailable. No historical lookup was performed." }, 503, { headers }); }
  try {
    requireFeature(plan, "advanced_analytics");
    requireModule(plan, query.market === "stocks" ? "trades" : query.market === "sports" ? "betting" : query.market);
  } catch (error) { return accessErrorResponse(error); }
  try {
    const beforeId = params.get("beforeId"); const afterId = params.get("afterId");
    if ((beforeId || afterId) && (!beforeId || !afterId || ![beforeId, afterId].every(id => /^[a-zA-Z0-9_-]{1,128}$/.test(id)))) {
      return json({ error: "Select two recorded snapshot IDs." }, 400, { headers });
    }
    const rows = await prisma.$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      await tx.$executeRaw`SET LOCAL statement_timeout = '4000ms'`;
      return tx.signalSnapshot.findMany({
        where: { symbol: query.symbol, recordedAt: { gte: query.from, lt: query.to },
          ...(beforeId && afterId ? { id: { in: [beforeId, afterId] } } : query.cursor ? { OR: [
            { recordedAt: { gt: query.cursor.recordedAt } },
            { recordedAt: query.cursor.recordedAt, id: { gt: query.cursor.id } },
          ] } : {}),
        },
        select, orderBy: [{ recordedAt: "asc" }, { id: "asc" }], take: beforeId && afterId ? 2 : query.pageSize + 1,
      });
    }, { maxWait: 1000, timeout: REPLAY_LIMITS.queryTimeoutMs + 1000, isolationLevel: "RepeatableRead" });
    if (beforeId && afterId) {
      const before = rows.find(r => r.id === beforeId); const after = rows.find(r => r.id === afterId);
      if (!before || !after || [before, after].some(r => {
        const identity = snapshotIdentity(r);
        return identity.market !== query.market || (query.identity && identity.identity !== query.identity);
      })) return json({ error: "Selected snapshots are unavailable in this authorized lookup scope." }, 404, { headers });
      return json({ retrievedAt: new Date().toISOString(), comparison: compareSnapshots(before, after) }, 200, { headers });
    }
    return json({ ...replayPage(rows, query), retrievedAt: new Date().toISOString() }, 200, { headers });
  } catch (error) {
    if (error instanceof Error && /timeout|timed out|P2024|P2028|statement timeout/i.test(error.message)) {
      return json({ error: "Historical lookup timed out. Narrow the UTC range or reduce the page size; no comparison was inferred." }, 503, { headers });
    }
    return json({ error: "Historical records are unavailable. Retry with a narrower UTC range; no comparison was inferred." }, 503, { headers });
  }
}
