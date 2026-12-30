import { prisma } from "@motivefx/database";
import { summarizeOutcomeValidation } from "@/lib/ops/outcome-validation";
import { json } from "@/lib/api";
import { requireFeature } from "@/lib/terminal/access";
import { accessErrorResponse, requireTerminalSession } from "@/lib/terminal/auth";
import { entitlementsPlanForUser } from "@/lib/terminal/ios-reader";
import { OUTCOME_EVALUATOR_VERSION, summarizeCalibration } from "@/lib/ops/outcome-policy";

export const dynamic = "force-dynamic";

function evidenceConfidence(row: { engineVersion: string; confidence: number | null } | undefined) {
  return row && ["MOTIVE_SIGNAL_V4_3_EVIDENCE_CONFIDENCE","MOTIVE_SIGNAL_V4_4_SOURCE_QUALITY"].includes(row.engineVersion) ? validScore(row.confidence) : null;
}

function validScore(value: number | null | undefined) {
  return value != null && Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value * 10) / 10 : null;
}

function replayMarket(raw: string) {
  for (const ev of parseEvidence(raw)) {
    const market = typeof ev.market === "string" ? ev.market.toLowerCase() : "";
    if (["stocks", "penny", "crypto", "sports", "predictions"].includes(market)) return market;
    const id = typeof ev.id === "string" ? ev.id.toLowerCase() : "";
    for (const [prefix, name] of [["opp-crypto-", "crypto"], ["opp-penny-", "penny"], ["opp-betting-", "sports"], ["opp-pred-", "predictions"], ["opp-stock-", "stocks"], ["opp-trades-", "stocks"]]) {
      if (id.startsWith(prefix)) return name;
    }
  }
  return "unknown";
}

function parseEvidence(raw: string) {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [] as Array<Record<string, unknown>>;
    return value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v));
  } catch {
    return [] as Array<Record<string, unknown>>;
  }
}

function evidenceSummary(primary: string | undefined, fallback: string | undefined) {
  const preferred = parseEvidence(primary ?? "[]");
  const rows = preferred.length ? preferred : parseEvidence(fallback ?? "[]");
  return rows.slice(0, 5).map((ev) => {
    const group = typeof ev.group === "string" ? ev.group : typeof ev.market === "string" ? ev.market : "";
    return {
      provider: typeof ev.provider === "string" && ev.provider.trim() ? ev.provider.trim() : null,
      group: group.trim() || null,
      observedAt: typeof ev.observedAt === "string" && Number.isFinite(Date.parse(ev.observedAt)) ? ev.observedAt : null,
      confidence: typeof ev.confidence === "number" ? validScore(ev.confidence) : null,
    };
  });
}

export async function GET() {
  const auth = await requireTerminalSession({ recordLastSeen: false });
  if (!auth.ok) return auth.response;
  try {
    const plan = await entitlementsPlanForUser(auth.session.user);
    requireFeature(plan, "advanced_analytics");

    const [snapshotCount, pendingOutcomes, rawResolvedRows, latest] = await Promise.all([
      prisma.signalSnapshot.count(),
      prisma.signalOutcome.count({ where: { outcome: "PENDING" } }),
      prisma.signalOutcome.findMany({
        where: {
          evaluatorVersion: OUTCOME_EVALUATOR_VERSION,
          outcome: { in: ["CONFIRMED", "PARTIAL", "REJECTED"] },
        },
        select: {
          id: true, snapshotId: true, symbol: true, claim: true, horizonDays: true,
          predictedScore: true, predictedConf: true, entryPrice: true, outcomePrice: true,
          realizedReturnPct: true, outcome: true, evaluatedAt: true, notes: true,
          snapshot: { select: { recordedAt: true, engineVersion: true } },
        },
        orderBy: { evaluatedAt: "desc" },
        take: 5000,
      }),
      prisma.signalSnapshot.findMany({
        orderBy: { recordedAt: "desc" },
        take: 300,
        include: {
          outcomes: {
            orderBy: { createdAt: "desc" },
            take: 4,
            select: {
              id: true, claim: true, horizonDays: true, predictedScore: true, predictedConf: true,
              entryPrice: true, outcomePrice: true, realizedReturnPct: true, evaluatorVersion: true,
              outcome: true, evaluatedAt: true, notes: true,
            },
          },
        },
      }),
    ]);

    const resolvedRows = rawResolvedRows.map((row) => ({
      ...row,
      predictedConf: ["MOTIVE_SIGNAL_V4_3_EVIDENCE_CONFIDENCE","MOTIVE_SIGNAL_V4_4_SOURCE_QUALITY"].includes(row.snapshot.engineVersion) ? row.predictedConf : null,
    }));
    const calibration = summarizeCalibration(resolvedRows);
    const resolvedOutcomes = resolvedRows.length;
    const minimumResolvedForScore = 30;
    const score = resolvedOutcomes >= minimumResolvedForScore
      ? Math.round((resolvedRows.reduce((sum, row) => sum + (row.outcome === "CONFIRMED" ? 1 : row.outcome === "PARTIAL" ? 0.5 : 0), 0) / resolvedOutcomes) * 1000) / 10
      : null;

    const bySymbol = new Map<string, typeof latest>();
    for (const row of latest) {
      const symbol = row.symbol.trim().toUpperCase();
      if (!symbol) continue;
      const key = `${replayMarket(row.evidenceJson)}:${symbol}`;
      const rows = bySymbol.get(key) ?? [];
      if (rows.length < 8) rows.push(row);
      bySymbol.set(key, rows);
    }

    const replay = [...bySymbol.values()].slice(0, 18).map((rows) => {
      const current = rows[0]!;
      const market = replayMarket(current.evidenceJson);
      const previous = market !== "unknown" && current.engineVersion.trim()
        ? rows.find(row => row.engineVersion === current.engineVersion && row.recordedAt.getTime() < current.recordedAt.getTime()) : undefined;
      const currentSignal = validScore(current.motiveSignal);
      const previousSignal = validScore(previous?.motiveSignal);
      const latestOutcome = rows.flatMap((r) => r.outcomes.map((o) => ({ ...o, predictedConf: evidenceConfidence(r) == null ? null : o.predictedConf, snapshotAt: r.recordedAt.toISOString() })))
        .find((o) => o.outcome !== "PENDING") ?? null;
      return {
        symbol: current.symbol.trim().toUpperCase(),
        market,
        currentSignal,
        previousSignal,
        delta: currentSignal != null && previousSignal != null ? Math.round((currentSignal - previousSignal) * 10) / 10 : null,
        confidence: evidenceConfidence(current),
        stance: current?.stance ?? null,
        engineVersion: current?.engineVersion ?? null,
        recordedAt: current?.recordedAt.toISOString() ?? null,
        evidence: evidenceSummary(current.signalEvidenceJson, current.evidenceJson),
        latestOutcome,
        history: rows.map((row) => ({
          motiveSignal: validScore(row.motiveSignal),
          confidence: evidenceConfidence(row),
          stance: row.stance,
          recordedAt: row.recordedAt.toISOString(),
          engineVersion: row.engineVersion,
          evidence: evidenceSummary(row.signalEvidenceJson, row.evidenceJson),
          outcomes: row.outcomes.map((o) => ({
            ...o,
            predictedConf: evidenceConfidence(row) == null ? null : o.predictedConf,
            evaluatedAt: o.evaluatedAt?.toISOString() ?? null,
          })),
        })),
      };
    });

    return json({
      generatedAt: new Date().toISOString(),
      snapshotCount,
      pendingOutcomes,
      resolvedOutcomes,
      minimumResolvedForScore,
      readiness: resolvedOutcomes >= minimumResolvedForScore ? "READY" : "COLLECTING_OUTCOMES",
      score,
      validation: summarizeOutcomeValidation(resolvedRows),
      calibration: {
        evaluatorVersion: OUTCOME_EVALUATOR_VERSION,
        evaluated: calibration.evaluated,
        forecastReady: calibration.forecastReady,
        buckets: calibration.buckets,
      },
      recentOutcomes: resolvedRows.slice(0, 20).map((row) => ({
        ...row,
        evaluatedAt: row.evaluatedAt?.toISOString() ?? null,
        snapshotAt: row.snapshot.recordedAt.toISOString(),
      })),
      note: resolvedOutcomes >= minimumResolvedForScore
        ? `Track Record is based on the latest ${resolvedOutcomes} market-grounded resolved outcomes (up to 5,000 records, not an all-time total). The score is historical reliability, not a forecast probability.`
        : `Track Record is collecting resolved outcomes. ${resolvedOutcomes}/${minimumResolvedForScore} minimum resolved outcomes available; no score is shown yet.`,
      replay,
      replayCoverage: {
        sampledSnapshots: latest.length, sampleLimit: 300,
        note: "Replay uses the latest 300 snapshots, up to eight per recorded market/symbol, 18 returned instruments and 12 displayed cards. Movement compares the nearest strictly older observation from the same model version, not a fixed-period return. Missing market identity or compatible observations remain unknown. Outcome and calibration samples have separate coverage.",
      },
    });
  } catch (error) {
    return accessErrorResponse(error);
  }
}
