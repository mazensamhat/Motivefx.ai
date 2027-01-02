import type {BinaryMarketReference} from "../prediction-reference";
/**
 * G1/G2 — persist Motive Signal evidence to the in-process ledger when views are built.
 */
import type { ProbabilityView } from "@/lib/terminal/engines/types";
import { allowsDemoFeeds } from "./data-mode";
import { wrapMarketEvidence } from "./evidence";
import { recordSignalEvidence } from "./evidence-ledger";

type FeedOpp = { outcomeReference?:BinaryMarketReference; id?: string; symbol?: string; module?: string; dataQuality?: {provider:string;observedAt:string|null;freshness:string;kind:string} };
function marketFor(module: string | undefined) {
  if (module === "crypto") return { market: "crypto" as const, group: "PRICE" as const };
  if (module === "betting") return { market: "sports" as const, group: "MARKET_CONSENSUS" as const };
  if (module === "predictions") return { market: "predictions" as const, group: "MARKET_PRICE" as const };
  return { market: "stocks" as const, group: "PRICE_MOMENTUM" as const };
}

function resolveSymbol(view: ProbabilityView, opportunities: FeedOpp[]): string | undefined {
  const fromRelated = view.relatedSymbols?.find((s) => s.trim());
  if (fromRelated) return fromRelated.toUpperCase();
  const suffix = view.id.replace(/^opp-/, "");
  const hit = opportunities.find((o) => String(o.id ?? o.symbol ?? "") === suffix);
  return hit?.symbol ? String(hit.symbol).toUpperCase() : suffix ? suffix.toUpperCase() : undefined;
}

/** Record live opportunity views (`opp-*`) into the evidence ledger. */
export function recordProbabilityViewsToLedger(
  views: ProbabilityView[],
  opportunities: FeedOpp[] = []
): void {
  const demoMode = allowsDemoFeeds();

  for (const view of views) {
    if (!view.id.startsWith("opp-")) continue;
    const symbol = resolveSymbol(view, opportunities);
    if (!symbol) continue;

    const exact = opportunities.filter(o => String(o.id ?? o.symbol ?? "") === view.id.replace(/^opp-/, ""));
    const bySymbol = opportunities.filter(o => String(o.symbol ?? "").toUpperCase() === symbol && (!view.module || o.module === view.module));
    const opportunity = exact.length === 1 ? exact[0] : exact.length > 1 ? undefined : bySymbol.length === 1 ? bySymbol[0] : undefined;
    const truth = marketFor(view.module ?? opportunity?.module);
    const quality = opportunity?.dataQuality;
    if (!demoMode && quality && (quality.freshness !== "fresh" || !quality.observedAt)) continue;
    let inputReference: BinaryMarketReference | undefined;
    const candidate = opportunity?.outcomeReference;
    try {
      if (view.module === "predictions" && candidate?.schemaVersion === "POLYMARKET_REFERENCE_V1" &&
          Number.isFinite(Date.parse(candidate.receivedAt)) && Date.parse(candidate.receivedAt) <= Date.now() &&
          new TextEncoder().encode(JSON.stringify(candidate)).length <= 4096) inputReference = candidate;
    } catch { /* Invalid optional lineage must not become a guessed reference. */ }
    // An unidentified/ambiguous contract must not become a new archived claim.
    // Existing historical rows are preserved; no identity is reconstructed.
    if (view.module === "predictions" && !inputReference?.marketId) continue;
    const evidence = (view.factors ?? []).map((f, index) =>
      wrapMarketEvidence({
        id: `${view.id}-${f.key}`,
        value: { factor: f.key, label: f.label, score: f.score, weight: f.weight, ...(index === 0 && inputReference ? {inputReference} : {}) },
        sourceType: demoMode ? "DEMO" : quality?.kind === "derived" ? "DERIVED" : "MODEL",
        provider: "motive-signal-engine",
        market: truth.market,
        symbol,
        sourceReference: inputReference ? `polymarket_gamma:${inputReference.marketId}` : opportunity?.id ?? view.id,
        observedAt: quality?.observedAt ?? undefined,
        derived: Boolean(quality),
        group: truth.group,
        confidence: f.score,
        signalContribution: Math.round(f.score * f.weight),
      })
    );

    recordSignalEvidence({
      symbol,
      motiveSignal: view.probability,
      evidenceConfidence: view.confidence,
      observedAt: quality?.observedAt ?? undefined,
      evidence,
    });
  }
}
