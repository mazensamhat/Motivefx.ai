import { prisma } from "@motivefx/database";
import {refreshResearchMissions} from "@/lib/terminal/research-missions";
import { buildHomeBriefing } from "@/lib/terminal/home-briefing";
import { evaluateWatchAgents, normalizePrefs } from "@/lib/terminal/engines";
import type { ConsensusBreak, ProbabilityView } from "@/lib/terminal/engines";
import { upsertAlerts } from "@/lib/terminal/alerts";
import { flushSignalEvidencePersistence } from "@/lib/terminal/market-truth/evidence-ledger";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

async function buildSharedIntel() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      buildHomeBriefing({ displayName: null, userId: "demo", plan: null, refreshMarketData: true }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("watch_agent_intel_timeout")), 12_000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const startedAt = Date.now();

  const prefRows = await prisma.userIntelPref.findMany({
    take: 1000,
    select: { userId: true, prefsJson: true },
  });

  const configured = prefRows.flatMap((row) => {
    try {
      const prefs = normalizePrefs(JSON.parse(row.prefsJson || "{}"));
      const watchAgents = (prefs.watchAgents ?? []).filter((agent) => agent.enabled);
      const missions=prefs.researchMissions ?? [];
      return watchAgents.length || missions.some(m=>m.status==="active"||m.status==="paused") ? [{ userId: row.userId, watchAgents, prefsJson:row.prefsJson, hasMissions:missions.length>0 }] : [];
    } catch {
      return [];
    }
  });

  // Refresh durable Motive Signal + Market DNA on every scheduled run.
  // Intelligence freshness must not depend on whether a user has configured a watch agent.
  const briefing = await buildSharedIntel();
  await flushSignalEvidencePersistence();
  const [signal, dna] = await Promise.all([
    prisma.signalSnapshot.findFirst({ orderBy: { recordedAt: "desc" }, select: { recordedAt: true } }),
    prisma.marketDnaSnapshot.findFirst({ orderBy: { recordedAt: "desc" }, select: { recordedAt: true } }),
  ]);
  const refreshed = (at: Date | undefined) => !!at && at.getTime() >= startedAt - 60_000 && at.getTime() <= Date.now() + 60_000;
  if (!refreshed(signal?.recordedAt) || !refreshed(dna?.recordedAt)) {
    return Response.json({ ok: false, error: "durable_intelligence_stale" }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }

  // A successful provider request or cron HTTP response is not proof that
  // the latest Signal and Market DNA evidence reached durable storage.
  // Keep the same 2.5h freshness threshold as the production watch.
  const [latestSignal, latestDna] = await Promise.all([
    prisma.signalSnapshot.findFirst({
      orderBy: { recordedAt: "desc" },
      select: { recordedAt: true },
    }),
    prisma.marketDnaSnapshot.findFirst({
      orderBy: { recordedAt: "desc" },
      select: { recordedAt: true },
    }),
  ]);
  const checkedAtMs = Date.now();
  const freshnessCutoff = checkedAtMs - 150 * 60_000;
  const signalAtMs = latestSignal?.recordedAt?.getTime();
  const dnaAtMs = latestDna?.recordedAt?.getTime();
  const hasFreshSignal = signalAtMs != null && Number.isFinite(signalAtMs) && signalAtMs >= freshnessCutoff;
  const hasFreshDna = dnaAtMs != null && Number.isFinite(dnaAtMs) && dnaAtMs >= freshnessCutoff;

  if (!hasFreshSignal || !hasFreshDna) {
    const ageMinutes = (observedAtMs: number | undefined) =>
      observedAtMs != null && Number.isFinite(observedAtMs)
        ? Math.max(0, Math.round((checkedAtMs - observedAtMs) / 60_000))
        : null;
    console.error("[cron/watch-agents] durable_intelligence_stale", {
      signalAgeMinutes: ageMinutes(signalAtMs),
      marketDnaAgeMinutes: ageMinutes(dnaAtMs),
    });
    return Response.json(
      { ok: false, error: "durable_intelligence_stale", generatedAt: new Date().toISOString() },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!configured.length) {
    return Response.json(
      {
        ok: true,
        generatedAt: new Date().toISOString(),
        usersScanned: prefRows.length,
        usersWithAgents: 0,
        agentsEvaluated: 0,
        triggered: 0,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const probabilityViews = (Array.isArray(briefing.probabilityViews)
    ? briefing.probabilityViews
    : []) as ProbabilityView[];
  const consensusBreaks = (Array.isArray(briefing.consensusBreaks)
    ? briefing.consensusBreaks
    : []) as ConsensusBreak[];

  let agentsEvaluated = 0;
  let triggered = 0;
  let usersFailed = 0;

  for (let start = 0; start < configured.length; start += 20) {
    const batch = configured.slice(start, start + 20);
    const results = await Promise.allSettled(
      batch.map(async ({ userId, watchAgents, prefsJson, hasMissions }) => {
        if(hasMissions)await refreshResearchMissions(userId,prefsJson,Array.isArray(briefing.opportunities)?briefing.opportunities:[]);
        const alerts = evaluateWatchAgents(watchAgents, { probabilityViews, consensusBreaks });
        if (!alerts.length) return { evaluated: watchAgents.length, triggered: 0 };
        await upsertAlerts(
          userId,
          alerts.map((alert) => ({
            module: String(alert.module ?? ""),
            symbol: String(alert.symbol ?? ""),
            title: alert.title,
            body: alert.body ?? "",
            confidence: Number(alert.confidence ?? 0),
            alertKey: alert.alertKey,
          }))
        );
        return { evaluated: watchAgents.length, triggered: alerts.length };
      })
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        agentsEvaluated += result.value.evaluated;
        triggered += result.value.triggered;
      } else {
        usersFailed += 1;
      }
    }
  }

  return Response.json(
    {
      ok: usersFailed === 0,
      generatedAt: new Date().toISOString(),
      usersScanned: prefRows.length,
      usersWithAgents: configured.length,
      agentsEvaluated,
      triggered,
      usersFailed,
    },
    {
      status: usersFailed === configured.length ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
