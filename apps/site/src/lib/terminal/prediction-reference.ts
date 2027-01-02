/** Exact upstream binary-contract observations; not a model side or settlement. */
export type BinaryMarketReference = {
  schemaVersion: "POLYMARKET_REFERENCE_V1";
  provider: "polymarket_gamma";
  eventId: string | null;
  marketId: string | null;
  conditionId: string | null;
  question: string | null;
  sourceOutcomeOrder: string[];
  tokenIds: { yes: string | null; no: string | null };
  quotedPrices: { yes: number; no: number };
  receivedAt: string;
  providerUpdatedAt: string | null;
  closesAt: string | null;
  resolutionRules: string | null;
  rulesState: "CAPTURED" | "MISSING" | "EXCEEDS_LIMIT";
  rulesScope: "PROVIDER_DESCRIPTION_ONLY";
  captureState: "REFERENCE_CAPTURED" | "INCOMPLETE_REFERENCE";
  modelOutcomeTarget: null;
  historicalUpstreamAsOfProven: false;
};

function array(value: unknown): unknown[] | null {
  try { const parsed = typeof value === "string" ? JSON.parse(value) : value; return Array.isArray(parsed) ? parsed : null; }
  catch { return null; }
}
function text(value: unknown, maxBytes: number): string | null {
  if (typeof value !== "string" || !value.trim() || new TextEncoder().encode(value).length > maxBytes) return null;
  return value.trim();
}
function id(value: unknown): string | null {
  const candidate = typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? String(value) : text(value, 128);
  return candidate && /^[a-zA-Z0-9_-]+$/.test(candidate) ? candidate : null;
}
function date(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const at = Date.parse(value); return Number.isFinite(at) ? new Date(at).toISOString() : null;
}

/** Never assume the first price/token is Yes or infer a missing No quote. */
export function binaryQuote(market: Record<string, unknown>): { yes: number; no: number; order: string[]; yesIndex: number; noIndex: number } | null {
  const outcomes = array(market.outcomes), prices = array(market.outcomePrices);
  if (!outcomes || !prices || outcomes.length !== 2 || prices.length !== 2 || outcomes.some(v => typeof v !== "string")) return null;
  const order = outcomes.map(v => String(v).trim());
  const yesIndex = order.findIndex(v => v.toLowerCase() === "yes"), noIndex = order.findIndex(v => v.toLowerCase() === "no");
  if (yesIndex < 0 || noIndex < 0 || yesIndex === noIndex) return null;
  const parsed = prices.map(value => (typeof value === "number" || typeof value === "string" && value.trim() !== "") ? Number(value) : NaN);
  if (parsed.some(value => !Number.isFinite(value) || value < 0 || value > 1) || Math.abs(parsed[0]! + parsed[1]! - 1) > .020000001) return null;
  return { yes: parsed[yesIndex]!, no: parsed[noIndex]!, order, yesIndex, noIndex };
}

export function captureBinaryReference(event: Record<string, unknown>, market: Record<string, unknown>, receivedAt: string): BinaryMarketReference | null {
  const quote = binaryQuote(market), received = date(receivedAt);
  if (!quote || !received) return null;
  const tokenArray = array(market.clobTokenIds);
  const token = (index: number) => tokenArray?.length === 2 && typeof tokenArray[index] === "string" && /^\d{1,100}$/.test(tokenArray[index] as string) ? tokenArray[index] as string : null;
  const rules = text(market.description, 2048);
  let rulesState: BinaryMarketReference["rulesState"] = rules ? "CAPTURED" : typeof market.description === "string" && market.description.trim() ? "EXCEEDS_LIMIT" : "MISSING";
  const updated = date(market.updatedAt);
  const reference: BinaryMarketReference = {
    schemaVersion: "POLYMARKET_REFERENCE_V1", provider: "polymarket_gamma", eventId: id(event.id), marketId: id(market.id), conditionId: id(market.conditionId),
    question: text(market.question, 768), sourceOutcomeOrder: quote.order,
    tokenIds: {yes: token(quote.yesIndex), no: token(quote.noIndex)}, quotedPrices: {yes: quote.yes, no: quote.no}, receivedAt: received,
    providerUpdatedAt: updated && Date.parse(updated) <= Date.parse(received) ? updated : null, closesAt: date(market.endDate),
    resolutionRules: rules, rulesState, rulesScope: "PROVIDER_DESCRIPTION_ONLY", captureState: "INCOMPLETE_REFERENCE", modelOutcomeTarget: null, historicalUpstreamAsOfProven: false,
  };
  if (new TextEncoder().encode(JSON.stringify(reference)).length > 4096) {
    reference.resolutionRules = null; reference.rulesState = rulesState = "EXCEEDS_LIMIT";
  }
  if (reference.marketId && reference.question && rulesState === "CAPTURED") reference.captureState = "REFERENCE_CAPTURED";
  return reference;
}
