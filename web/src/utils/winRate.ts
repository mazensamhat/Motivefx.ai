import type { Recommendation } from "../types";

/** Legacy average score helper. This is not outcome accuracy or a win rate. */
export function calcWinRate(recommendations?: Recommendation[]): number | undefined {
  if (!recommendations?.length) return undefined;
  const reported = recommendations.flatMap(r => typeof r.confidence === "number" && Number.isFinite(r.confidence) ? [r.confidence] : []);
  return reported.length ? Math.round(reported.reduce((a,b)=>a+b,0) / reported.length) : undefined;
}
