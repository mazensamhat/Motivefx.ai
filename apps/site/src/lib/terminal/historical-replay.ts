/** Read recorded observations only. Never rerun the model or return proprietary weights. */
export type StoredReplayRow = {
  id: string; symbol: string; motiveSignal: number | null; confidence: number | null;
  stance: string | null; engineVersion: string; recordedAt: Date;
  evidenceJson: string; signalEvidenceJson: string;
};
const MARKETS = ["stocks", "crypto", "penny", "sports", "predictions"];
const CONFIDENCE_VERSIONS = ["MOTIVE_SIGNAL_V4_3_EVIDENCE_CONFIDENCE", "MOTIVE_SIGNAL_V4_4_SOURCE_QUALITY"];
export const REPLAY_LIMITS = { defaultPageSize: 50, maxPageSize: 100, maxRangeDays: 366, queryTimeoutMs: 4000 };
export const REPLAY_LIMITATION = "Stored observations, not a model rerun. Historical row immutability and original evidence completeness are not established. Upstream source events and strict as-of completeness are not established. Recorded factor changes are not causal explanations or predictive accuracy.";
function text(value: unknown, max = 240): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}
function identifier(value: unknown, max = 240): string | null {
  return typeof value === "string" && value.trim() && value.trim().length <= max ? value.trim() : null;
}
export function recordedScore(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}
function iso(value: unknown): string | null {
  // The writer records UTC ISO timestamps. Do not invent a zone for legacy text.
  if (typeof value !== "string") return null;
  try { return utc(value).toISOString(); } catch { return null; }
}
function bag(raw: string): Array<Record<string, unknown>> {
  if (raw.length > 200_000) return [];
  try { const data: unknown = JSON.parse(raw); return Array.isArray(data) ? data.filter((r): r is Record<string, unknown> => !!r && typeof r === "object" && !Array.isArray(r)).slice(0, 40) : []; }
  catch { return []; }
}
function evidence(row: StoredReplayRow) {
  const primary = bag(row.signalEvidenceJson);
  return primary.length ? primary : bag(row.evidenceJson);
}
export function snapshotIdentity(row: StoredReplayRow) {
  const rows = evidence(row);
  const markets = new Set(rows.map(e => identifier(e.market)?.toLowerCase()).filter(Boolean));
  const references = new Set(rows.map(e => identifier(e.sourceReference, 400)).filter(Boolean));
  const symbols = new Set(rows.map(e => identifier(e.symbol)?.toUpperCase()).filter(Boolean));
  const providers = new Set(rows.map(e => identifier(e.provider)).filter(Boolean));
  const market = markets.size === 1 ? [...markets][0]! : null;
  const identity = references.size === 1 ? [...references][0]! : null;
  const complete = rows.length > 0 && rows.every(e => identifier(e.market) && identifier(e.sourceReference, 400) && identifier(e.symbol) && identifier(e.provider));
  return { market: market && MARKETS.includes(market) ? market : null,
    identity: complete && providers.size === 1 && symbols.size === 1 && symbols.has(row.symbol.toUpperCase()) ? identity : null,
    identityProvider: complete && providers.size === 1 ? [...providers][0]! : null };
}
export function snapshotSummary(row: StoredReplayRow) {
  const identity = snapshotIdentity(row);
  return { id: row.id, symbol: row.symbol, ...identity, score: recordedScore(row.motiveSignal),
    evidenceConfidence: CONFIDENCE_VERSIONS.includes(row.engineVersion) ? recordedScore(row.confidence) : null,
    stance: text(row.stance), engineVersion: identifier(row.engineVersion), recordedAt: row.recordedAt.toISOString() };
}
export function snapshotDetail(row: StoredReplayRow) {
  const rows = evidence(row);
  const duplicateKeys = new Set<string>(); const seen = new Set<string>();
  const factors = rows.map(e => {
    const value = e.value && typeof e.value === "object" && !Array.isArray(e.value) ? e.value as Record<string, unknown> : {};
    const key = identifier(value.factor, 80);
    if (key && seen.has(key)) duplicateKeys.add(key);
    if (key) seen.add(key);
    const observedAt = iso(e.observedAt);
    const sourceType = identifier(e.sourceType, 30);
    const simulation = typeof e.simulation === "boolean" ? e.simulation : null;
    const timing = !observedAt ? "unknown" : Date.parse(observedAt) > row.recordedAt.getTime() ? "after-recording" : "at-or-before-recording";
    return { key, label: text(value.label) ?? key ?? "Unidentified factor", score: recordedScore(value.score),
      sourceType, provider: identifier(e.provider), sourceReference: identifier(e.sourceReference, 400), group: identifier(e.group, 80),
      observedAt, fetchedAt: iso(e.fetchedAt), timing, simulation,
      derived: typeof e.derived === "boolean" ? e.derived : null,
      evidenceKind: sourceType === "MODEL" ? "Model output" : sourceType === "DERIVED" ? "Derived observation" : ["LIVE", "DELAYED"].includes(sourceType ?? "") ? "Recorded source observation" : "Unknown provenance",
      upstreamSourceEvent: null,
      provenanceEligible: simulation === false && ["MODEL", "DERIVED", "LIVE", "DELAYED"].includes(sourceType ?? ""),
    };
  });
  return { ...snapshotSummary(row), evidenceBag: bag(row.signalEvidenceJson).length ? "signalEvidenceJson" : "evidenceJson fallback",
    factors: factors.map(f => ({ ...f, duplicateKey: f.key ? duplicateKeys.has(f.key) : true })),
    evidenceTruncated: rows.length === 40,
    limitation: REPLAY_LIMITATION };
}
export function compareSnapshots(before: StoredReplayRow, after: StoredReplayRow, now = Date.now()) {
  const a = snapshotDetail(before); const b = snapshotDetail(after); const reasons: string[] = [];
  if (!a.market || !a.identity || !a.identityProvider || a.identityProvider !== b.identityProvider || a.market !== b.market || a.identity !== b.identity || a.symbol !== b.symbol) reasons.push("Stable recorded market identity, provider and instrument must match.");
  if (!a.engineVersion || a.engineVersion !== b.engineVersion) reasons.push("Model versions must match.");
  if (!(before.recordedAt.getTime() < after.recordedAt.getTime())) reasons.push("Choose two strictly ordered snapshots: earlier first, later second.");
  if (after.recordedAt.getTime() > now || before.recordedAt.getTime() > now) reasons.push("Future recorded timestamps cannot establish a historical comparison.");
  if ([...a.factors, ...b.factors].some(f => !f.provenanceEligible)) reasons.push("Demo, simulated or unclassified factor provenance cannot establish a production comparison.");
  const compatible = reasons.length === 0;
  const delta = compatible && a.score != null && b.score != null ? Math.round((b.score - a.score) * 1e6) / 1e6 : null;
  const keys = [...new Set([...a.factors, ...b.factors].map(f => f.key).filter((k): k is string => !!k))];
  const factors = keys.map(key => {
    const x = a.factors.find(f => f.key === key); const y = b.factors.find(f => f.key === key);
    const comparable = compatible && x && y && !x.duplicateKey && !y.duplicateKey && x.provenanceEligible && y.provenanceEligible &&
      x.sourceType === y.sourceType && x.provider != null && x.provider === y.provider && x.sourceReference === y.sourceReference && x.group != null && x.group === y.group;
    return { key, label: y?.label ?? x?.label ?? key, before: x ?? null, after: y ?? null,
      delta: comparable && x.score != null && y.score != null ? Math.round((y.score - x.score) * 1e6) / 1e6 : null,
      status: comparable ? "recorded-values" : "unknown-or-incompatible" };
  });
  return { before: a, after: b, compatible, reasons, delta, factors,
    explanation: delta == null ? "Change is unknown or incompatible; no zero change is inferred." : delta === 0 ? "The stored scores are unchanged. This is a true zero comparison, not a prediction result." : "The stored scores changed. Factor differences describe recorded model outputs; upstream cause is not established.",
    limitation: REPLAY_LIMITATION };
}

export type ReplayLookup = { market: string; symbol: string; from: Date; to: Date; identity: string | null; pageSize: number; cursor: { recordedAt: Date; id: string } | null; scope: string };
function utc(raw: string | null): Date {
  if (!raw || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(raw)) throw Error("Dates must be explicit UTC timestamps.");
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== raw.slice(0, 19)) throw Error("Invalid UTC date.");
  return date;
}
export function parseReplayLookup(params: URLSearchParams): ReplayLookup {
  const market = params.get("market") ?? ""; const symbol = params.get("symbol")?.trim().toUpperCase() ?? "";
  if (!MARKETS.includes(market) || !symbol || symbol.length > 240) throw Error("Select a supported market and exact recorded instrument.");
  const from = utc(params.get("from")); const to = utc(params.get("to"));
  if (from >= to || to.getTime() - from.getTime() > REPLAY_LIMITS.maxRangeDays * 86400000) throw Error("Choose an ordered UTC range of at most 366 days.");
  const rawSize = params.get("pageSize") ?? String(REPLAY_LIMITS.defaultPageSize);
  if (!/^\d+$/.test(rawSize) || Number(rawSize) < 1 || Number(rawSize) > REPLAY_LIMITS.maxPageSize) throw Error("Page size must be between 1 and 100.");
  const identity = text(params.get("identity"), 400);
  if ((params.get("identity")?.length ?? 0) > 400) throw Error("Recorded identity is too long.");
  const scope = JSON.stringify([market, symbol, from.toISOString(), to.toISOString(), identity]);
  let cursor: ReplayLookup["cursor"] = null;
  const rawCursor = params.get("cursor");
  if (rawCursor) {
    if (rawCursor.length > 2600) throw Error("Invalid page cursor.");
    try {
      const value = JSON.parse(Buffer.from(rawCursor, "base64url").toString("utf8"));
      const recordedAt = utc(value.at);
      if (value.scope !== scope || typeof value.id !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(value.id) || recordedAt < from || recordedAt >= to) throw Error();
      cursor = { recordedAt, id: value.id };
    } catch { throw Error("Invalid page cursor for this lookup."); }
  }
  return { market, symbol, from, to, identity, pageSize: Number(rawSize), cursor, scope };
}
export function replayPage(rows: StoredReplayRow[], query: ReplayLookup) {
  const scanned = rows.slice(0, query.pageSize); const last = scanned.at(-1);
  return { snapshots: scanned.map(snapshotSummary).filter(s => s.market === query.market && (!query.identity || s.identity === query.identity)),
    scanned: scanned.length, pageSize: query.pageSize, hasMore: rows.length > query.pageSize,
    nextCursor: rows.length > query.pageSize && last ? Buffer.from(JSON.stringify({ scope: query.scope, at: last.recordedAt.toISOString(), id: last.id })).toString("base64url") : null,
    scope: { market: query.market, symbol: query.symbol, from: query.from.toISOString(), toExclusive: query.to.toISOString(), identity: query.identity },
    limitation: "Pages scan this exact instrument and UTC range in recorded-time order, not the latest 300 global rows. Rows without a known market are excluded; missing stable references remain unknown. This bounded lookup is not an all-history completeness claim." };
}
