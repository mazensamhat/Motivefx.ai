import type { MarketGenome, GenomeTrait } from "./types";
import { matchesTrackedSymbol } from "../../../../../../packages/shared/src/research-priority";

type FeedOpp = {
  id?: string; module?: string; symbol?: string; title?: string;
  confidence?: number; signals?: string[]; reasons?: string[];
  riskLevel?: string; expectedMove?: string; stance?: string;
  dataQuality?: {provider?: string; observedAt?: string | null; kind?: string};
};
const text = (value: unknown, limit = 200) => typeof value === "string" ? value.trim().slice(0, limit) : "";

/** Summarize supplied observation fields; never substitute neutral priors. */
export function buildMarketGenome(opp: FeedOpp): MarketGenome {
  const module = text(opp.module, 30) || "unknown";
  const symbol = (typeof opp.symbol === "string" ? opp.symbol.trim() : "") || "Not provided";
  const provider = text(opp.dataQuality?.provider) || "Source not provided";
  const at = opp.dataQuality?.observedAt;
  const observedAt = typeof at === "string" && Number.isFinite(Date.parse(at)) ? new Date(at).toISOString() : null;
  const strength = typeof opp.confidence === "number" && Number.isFinite(opp.confidence) && opp.confidence >= 0 && opp.confidence <= 100 ? opp.confidence : "Unavailable";
  const risk = ["low", "medium", "high", "extreme"].includes(String(opp.riskLevel)) ? String(opp.riskLevel) : "Unavailable";
  const traits: GenomeTrait[] = [
    {key:"signal_strength",value:strength,source:"Provided desk score"},
    {key:"stance",value:text(opp.stance) || "Unavailable",source:"Provided desk view"},
    {key:"risk",value:risk,source:"Provided risk label"},
    {key:"reported_context",value:text(opp.expectedMove,300) || "Unavailable",source:"Provided desk context"},
  ];
  const factors = Array.isArray(opp.signals) ? [...new Set(opp.signals.map(value => text(value)).filter(Boolean))].slice(0,4) : [];
  for (const factor of factors) traits.push({key:"factor",value:factor,source:"Provided signal label"});
  return {
    symbol,module,traits,relatedThemes:factors,relatedNodes:[],provider,observedAt,
    coverageNote: `${opp.dataQuality?.kind === "derived" ? "Derived proxy context" : "Supplied desk context"}. Missing traits remain unknown. Independent verification and measured cross-asset relationships are not established.`,
    updatedAt:new Date().toISOString(),
  };
}
export function buildMarketGenomes(opportunities: FeedOpp[]): MarketGenome[] {
  return opportunities.filter(opp => !!text(opp.symbol)).slice(0,8).map(buildMarketGenome);
}
export function genomeForSymbol(opportunities: FeedOpp[], symbol: string): MarketGenome | null {
  const query = typeof symbol === "string" ? symbol.trim() : "";
  if (!query) return null;
  const tracked = new Set([query]);
  const hit = opportunities.find(opp => matchesTrackedSymbol(tracked,typeof opp.symbol === "string" ? opp.symbol : ""));
  return hit ? buildMarketGenome(hit) : null;
}
