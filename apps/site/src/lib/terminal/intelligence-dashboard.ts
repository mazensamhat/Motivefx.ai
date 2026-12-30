import { prisma } from "@motivefx/database";
import { listBets } from "@/lib/terminal/bets";
import { listPredictions } from "@/lib/terminal/predictions";
import { listWatchlist } from "@/lib/terminal/watchlist";

type Holding = { symbol?: string; shares?: number; amount?: number; avg_cost?: number };
type MarketKey = "stocks" | "penny" | "crypto" | "sports" | "predictions" | "unknown";

type SignalRow = {
  symbol: string;
  motiveSignal: number | null;
  confidence: number | null;
  stance: string | null;
  evidenceJson: string;
  signalEvidenceJson: string;
  evidenceCount: number;
  signalEvidenceCount: number;
  engineVersion: string;
  recordedAt: Date;
};

function parseArray(raw: string): Array<Record<string, unknown>> {
  try {
    const value = JSON.parse(raw) as unknown;
    return Array.isArray(value)
      ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v))
      : [];
  } catch {
    return [];
  }
}

function parseHoldings(raw: string): Holding[] {
  const unavailable = () => new Error("Saved portfolio data is unavailable. Retry before interpreting holdings or relevance.");
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw unavailable();
  }
  if (!Array.isArray(value) || value.some(row => !row || typeof row !== "object" || Array.isArray(row) || typeof row.symbol !== "string" || !row.symbol.trim())) throw unavailable();
  return value as Holding[];
}

export function inferSignalMarket(row: Pick<SignalRow, "symbol" | "evidenceJson">): MarketKey {
  const evidence = parseArray(row.evidenceJson);
  for (const ev of evidence) {
    const market = String(ev.market ?? "").toLowerCase();
    if (market === "stocks" || market === "penny" || market === "crypto" || market === "sports" || market === "predictions") return market;
    const id = String(ev.id ?? "").toLowerCase();
    if (id.startsWith("opp-crypto-")) return "crypto";
    if (id.startsWith("opp-penny-")) return "penny";
    if (id.startsWith("opp-betting-")) return "sports";
    if (id.startsWith("opp-pred-")) return "predictions";
    if (id.startsWith("opp-stock-") || id.startsWith("opp-trades-")) return "stocks";
  }
  return /^[A-Z][A-Z0-9.\-]{0,12}$/.test(row.symbol) ? "stocks" : "unknown";
}

function groupSignals(rows: SignalRow[]) {
  const grouped = new Map<string, SignalRow[]>();
  for (const row of rows) {
    const symbol = row.symbol.trim().toUpperCase();
    if (!symbol) continue;
    const key = `${inferSignalMarket(row)}:${symbol}`;
    const list = grouped.get(key) ?? [];
    if (list.length < 12) list.push(row);
    grouped.set(key, list);
  }
  return grouped;
}

function signalChange(rows: SignalRow[]) {
  const latest = rows[0];
  if (!latest || !latest.engineVersion.trim() || inferSignalMarket(latest) === "unknown") return null;
  const prior = rows.find(row => row.engineVersion === latest.engineVersion && row.recordedAt.getTime() < latest.recordedAt.getTime());
  const current = safeSignal(latest.motiveSignal);
  const previous = safeSignal(prior?.motiveSignal ?? null);
  return current != null && previous != null ? Math.round((current - previous) * 10) / 10 : null;
}

function holdingMarket(module: string): MarketKey {
  if (module === "trades" || module === "stocks") return "stocks";
  if (module === "penny" || module === "crypto") return module;
  return "unknown";
}

function safeSignal(value: number | null) {
  return value != null && Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value * 10) / 10 : null;
}

function recordedEvidenceConfidence(row: SignalRow | undefined) {
  // Earlier engines derived this field from factor count, not evidence confidence.
  if (!row || !["MOTIVE_SIGNAL_V4_3_EVIDENCE_CONFIDENCE","MOTIVE_SIGNAL_V4_4_SOURCE_QUALITY"].includes(row.engineVersion)) return null;
  return safeSignal(row.confidence);
}

function evidenceSummary(row: SignalRow | undefined) {
  if (!row) return [] as string[];
  const evidence = parseArray(row.signalEvidenceJson || row.evidenceJson);
  return evidence.slice(0, 4).map((ev) => {
    const provider = String(ev.provider ?? "source");
    const group = String(ev.group ?? ev.market ?? "evidence").replace(/_/g, " ").toLowerCase();
    return `${provider}: ${group}`;
  });
}

export async function buildPortfolioIntelligence(userId: string) {
  const [portfolios, bets, predictions, watchlist] = await Promise.all([
    prisma.userPortfolio.findMany({ where: { userId }, orderBy: { module: "asc" } }),
    listBets(userId),
    listPredictions(userId),
    listWatchlist(userId),
  ]);

  const assets = portfolios.flatMap((row) =>
    parseHoldings(row.holdingsJson)
      .filter((h) => typeof h.symbol === "string" && h.symbol.trim())
      .map((h) => ({
        module: row.module,
        symbol: String(h.symbol).trim().toUpperCase(),
        quantity: row.module === "crypto" ? h.amount ?? null : h.shares ?? null,
        avgCost: h.avg_cost ?? null,
      }))
  );
  const symbols = [...new Set(assets.map((a) => a.symbol))];
  const signalRows = symbols.length
    ? await prisma.signalSnapshot.findMany({
        where: { symbol: { in: symbols } },
        orderBy: { recordedAt: "desc" },
        take: Math.min(1200, Math.max(120, symbols.length * 12)),
        select: {
          symbol: true, motiveSignal: true, confidence: true, stance: true,
          evidenceJson: true, signalEvidenceJson: true, evidenceCount: true,
          signalEvidenceCount: true, engineVersion: true, recordedAt: true,
        },
      })
    : [];
  const grouped = groupSignals(signalRows);
  const enrichedAssets = assets.map((asset) => {
    const market = holdingMarket(asset.module);
    const rows = market === "unknown" ? [] : grouped.get(`${market}:${asset.symbol}`) ?? [];
    const latest = rows[0];
    return {
      ...asset,
      motiveSignal: safeSignal(latest?.motiveSignal ?? null),
      evidenceConfidence: recordedEvidenceConfidence(latest),
      stance: latest?.stance ?? null,
      signalChange: signalChange(rows),
      lastSignalAt: latest?.recordedAt.toISOString() ?? null,
      evidence: evidenceSummary(latest),
    };
  });

  // Shared context comes from the same market-matched observations used above.
  // Historical DNA rows lack reliable market identity and remain stored untouched.
  const sharedGroups = new Map<string, Map<string, { symbol: string; market: MarketKey; providers: string[]; observedAt: string }>>();
  for (const asset of assets) {
    const market = holdingMarket(asset.module);
    if (market === "unknown") continue;
    const latest = grouped.get(`${market}:${asset.symbol}`)?.[0];
    if (!latest) continue;
    const evidence = [...parseArray(latest.evidenceJson), ...parseArray(latest.signalEvidenceJson)];
    for (const ev of evidence) {
      if (typeof ev.group !== "string" || !ev.group.trim()) continue;
      const label = ev.group.trim().replace(/_/g, " ").toLowerCase();
      const holdingKey = `${market}:${asset.symbol}`;
      const observations = sharedGroups.get(label) ?? new Map();
      const observation = observations.get(holdingKey) ?? { symbol: asset.symbol, market, providers: [], observedAt: latest.recordedAt.toISOString() };
      const provider = typeof ev.provider === "string" ? ev.provider.trim() : "";
      if (provider && !observation.providers.includes(provider)) observation.providers.push(provider);
      observations.set(holdingKey, observation);
      sharedGroups.set(label, observations);
    }
  }
  const commonDrivers = [...sharedGroups.entries()]
    .filter(([, observations]) => observations.size > 1)
    .sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([driver, observations]) => ({ driver, count: observations.size, observations: [...observations.values()].slice(0, 8) }));

  const moduleCounts: Record<string, number> = {};
  for (const asset of enrichedAssets) moduleCounts[asset.module] = (moduleCounts[asset.module] ?? 0) + 1;
  const openBets = bets.filter((b) => b.status === "open" && !b.is_simulation);
  const openPredictions = predictions.filter((p) => p.status === "open" && !p.is_simulation);
  moduleCounts.betting = openBets.length;
  moduleCounts.predictions = openPredictions.length;
  const totalTracked = Object.values(moduleCounts).reduce((sum, n) => sum + n, 0);
  const moduleMix = Object.entries(moduleCounts)
    .map(([module, count]) => ({ module, count, sharePct: totalTracked ? Math.round((count / totalTracked) * 1000) / 10 : 0 }))
    .sort((a, b) => b.count - a.count);

  const attention = enrichedAssets
    .filter((a) => a.motiveSignal != null)
    .sort((a, b) => {
      const aMove = Math.abs(a.signalChange ?? 0) + Math.abs((a.motiveSignal ?? 50) - 50) / 10;
      const bMove = Math.abs(b.signalChange ?? 0) + Math.abs((b.motiveSignal ?? 50) - 50) / 10;
      return bMove - aMove;
    })
    .slice(0, 10);

  return {
    generatedAt: new Date().toISOString(),
    totalTracked,
    holdingsCount: enrichedAssets.length,
    openBetCount: openBets.length,
    openPredictionCount: openPredictions.length,
    watchlistCount: watchlist.length,
    moduleMix,
    assets: enrichedAssets,
    sports: openBets.slice(0, 12),
    predictions: openPredictions.slice(0, 12),
    commonDrivers,
    driverNote: "Groups shared by at least two distinct saved market instruments in their latest sampled observations. Repeated records count once per instrument. Up to eight groups and eight source observations per group are shown. Shared evidence groups are recorded context, not measured correlation or proof of a causal driver; missing group or provider data remains unknown.",
    attention,
    comparisonCoverage: {
      sampledSnapshots: signalRows.length,
      sampleLimit: Math.min(1200, Math.max(120, symbols.length * 12)),
      comparableHoldings: enrichedAssets.filter(asset => asset.signalChange != null).length,
      unavailableHoldings: enrichedAssets.filter(asset => asset.signalChange == null).length,
      note: "Holding signals match the saved market and symbol. Movement compares the nearest strictly older observation from the same model version, not a fixed-period return. The sample is bounded to 120–1,200 snapshots across requested symbols and 12 per symbol/market; missing signals or comparisons remain unknown.",
    },
    dataNote: "Portfolio Intelligence summarizes recorded holdings and Motive evidence. It does not value the portfolio or recommend transactions when verified live prices are unavailable.",
  };
}

export async function buildDiscovery(userId: string | null) {
  const [rows, portfolioRows, watchlist] = await Promise.all([
    prisma.signalSnapshot.findMany({
      orderBy: { recordedAt: "desc" },
      take: 900,
      select: {
        symbol: true, motiveSignal: true, confidence: true, stance: true,
        evidenceJson: true, signalEvidenceJson: true, evidenceCount: true,
        signalEvidenceCount: true, engineVersion: true, recordedAt: true,
      },
    }),
    userId ? prisma.userPortfolio.findMany({ where: { userId } }) : Promise.resolve([]),
    userId ? listWatchlist(userId) : Promise.resolve([]),
  ]);
  const relevant = new Set<string>();
  for (const p of portfolioRows) for (const h of parseHoldings(p.holdingsJson)) if (h.symbol) relevant.add(String(h.symbol).toUpperCase());
  for (const w of watchlist) relevant.add(w.symbol.toUpperCase());
  const grouped = new Map<string, SignalRow[]>();
  for (const row of rows) {
    const symbol = row.symbol.trim().toUpperCase();
    if (!symbol) continue;
    const key = `${inferSignalMarket(row)}:${symbol}`;
    const history = grouped.get(key) ?? [];
    if (history.length < 12) history.push(row);
    grouped.set(key, history);
  }
  let comparableSymbols = 0, unavailableSymbols = 0;
  const items = [...grouped.values()].map((history) => {
    const latest = history[0]!;
    const symbol = latest.symbol.trim().toUpperCase();
    const prior = history.find(row => !!latest.engineVersion.trim() && row.engineVersion === latest.engineVersion && row.recordedAt.getTime() < latest.recordedAt.getTime());
    const currentScore = safeSignal(latest.motiveSignal);
    const priorScore = prior ? safeSignal(prior.motiveSignal) : null;
    const delta = currentScore != null && priorScore != null && inferSignalMarket(latest) !== "unknown" ? Math.round((currentScore - priorScore) * 10) / 10 : null;
    if (delta == null) unavailableSymbols++; else comparableSymbols++;
    return {
      symbol,
      market: inferSignalMarket(latest),
      motiveSignal: safeSignal(latest.motiveSignal),
      evidenceConfidence: recordedEvidenceConfidence(latest),
      stance: latest.stance,
      delta,
      recordedAt: latest.recordedAt.toISOString(),
      evidenceCount: latest.signalEvidenceCount || latest.evidenceCount,
      relevant: relevant.has(symbol),
      evidence: evidenceSummary(latest),
    };
  }).filter((item) => item.motiveSignal != null)
    .sort((a, b) => Number(b.relevant) - Number(a.relevant) || Math.abs((b.delta ?? 0)) - Math.abs((a.delta ?? 0)) || (b.motiveSignal ?? 0) - (a.motiveSignal ?? 0))
    .slice(0, 160);
  return {
    generatedAt: new Date().toISOString(), items,
    comparisonCoverage: {
      sampledSnapshots: rows.length, sampleLimit: 900, comparableSymbols, unavailableSymbols,
      note: "Scanner uses up to the latest 900 recorded snapshots and up to 12 per symbol/market. Movement compares the latest observation with the nearest strictly older observation from the same model version; it is not a fixed-period return. Missing comparisons remain unknown. Results are limited to 160 instruments before filters and 50 displayed matches.",
    },
  };
}

function torontoHour(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  return Number(parts.find((p) => p.type === "hour")?.value ?? 0);
}

export async function buildMarketClose(userId: string | null) {
  const now = new Date();
  const since = new Date(now.getTime() - 36 * 60 * 60 * 1000);
  const rows = await prisma.signalSnapshot.findMany({
    where: { recordedAt: { gte: since } },
    orderBy: { recordedAt: "desc" },
    take: 1600,
    select: {
      symbol: true, motiveSignal: true, confidence: true, stance: true,
      evidenceJson: true, signalEvidenceJson: true, evidenceCount: true,
      signalEvidenceCount: true, engineVersion: true, recordedAt: true,
    },
  });
  const relevant = new Set<string>();
  if (userId) {
    const [portfolios, watchlist] = await Promise.all([
      prisma.userPortfolio.findMany({ where: { userId } }),
      listWatchlist(userId),
    ]);
    for (const p of portfolios) for (const h of parseHoldings(p.holdingsJson)) if (h.symbol) relevant.add(String(h.symbol).toUpperCase());
    for (const w of watchlist) relevant.add(w.symbol.toUpperCase());
  }
  const grouped = new Map<string, SignalRow[]>();
  for (const row of rows) {
    const symbol = row.symbol.trim().toUpperCase();
    if (!symbol) continue;
    const key = `${inferSignalMarket(row)}:${symbol}`;
    const history = grouped.get(key) ?? [];
    if (history.length < 12) history.push(row);
    grouped.set(key, history);
  }
  let comparableSymbols = 0, unavailableSymbols = 0, unchangedSymbols = 0;
  const changes = [...grouped.values()].flatMap((history) => {
    const latest = history[0]!;
    const compatible = history.filter(row => !!latest.engineVersion.trim() && row.engineVersion === latest.engineVersion && row.recordedAt.getTime() < latest.recordedAt.getTime());
    const oldest = compatible[compatible.length - 1];
    const current = safeSignal(latest.motiveSignal);
    const prior = oldest ? safeSignal(oldest.motiveSignal) : null;
    const delta = current != null && prior != null && inferSignalMarket(latest) !== "unknown" ? Math.round((current - prior) * 10) / 10 : null;
    if (delta == null) unavailableSymbols++;
    else { comparableSymbols++; if (delta === 0) unchangedSymbols++; }
    return [{
      symbol: latest.symbol.trim().toUpperCase(),
      market: inferSignalMarket(latest),
      currentSignal: current,
      startSignal: prior,
      delta,
      evidenceConfidence: recordedEvidenceConfidence(latest),
      stance: latest.stance,
      relevant: relevant.has(latest.symbol.trim().toUpperCase()),
      latestAt: latest.recordedAt.toISOString(),
      evidence: evidenceSummary(latest),
    }];
  }).filter((x) => x.currentSignal != null);
  const strengthened = changes.filter((x) => (x.delta ?? 0) > 0).sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0)).slice(0, 8);
  const weakened = changes.filter((x) => (x.delta ?? 0) < 0).sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0)).slice(0, 8);
  const carry = changes.sort((a, b) => Number(b.relevant) - Number(a.relevant) || Math.abs((b.currentSignal ?? 50) - 50) - Math.abs((a.currentSignal ?? 50) - 50)).slice(0, 10);
  return {
    generatedAt: now.toISOString(),
    mode: torontoHour(now) >= 16 ? "MARKET_CLOSE" : "SESSION_RECAP",
    strengthened,
    weakened,
    carry,
    comparisonCoverage: {
      sampledSnapshots: rows.length, sampleLimit: 1600, comparableSymbols, unavailableSymbols, unchangedSymbols,
      note: "Comparisons use up to the latest 1,600 snapshots in the last 36 hours and up to 12 per symbol/market. Only strictly older observations from the same model version are comparable. Missing comparisons remain unknown; this is not a complete market session.",
    },
    summary: `${strengthened.length} signals strengthened and ${weakened.length} weakened among the sampled compatible comparisons. ${carry.filter((x) => x.relevant).length} carry item(s) overlap your holdings or watchlist.`,
    disclaimer: "Recorded signal changes are historical context, not a forecast or instruction.",
  };
}

export async function buildSinceAway(userId: string, sinceIso: string) {
  const parsed = new Date(sinceIso);
  const since = Number.isFinite(parsed.getTime()) ? parsed : new Date(Date.now() - 24 * 60 * 60 * 1000);
  const maxSince = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const bounded = since < maxSince ? maxSince : since;
  const [rows, alerts] = await Promise.all([
    prisma.signalSnapshot.findMany({
      where: { recordedAt: { gt: bounded } },
      orderBy: { recordedAt: "desc" },
      take: 500,
      select: {
        symbol: true, motiveSignal: true, confidence: true, stance: true,
        evidenceJson: true, signalEvidenceJson: true, evidenceCount: true,
        signalEvidenceCount: true, engineVersion: true, recordedAt: true,
      },
    }),
    prisma.intelAlert.findMany({
      where: { userId, createdAt: { gt: bounded } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, module: true, symbol: true, title: true, body: true, confidence: true, createdAt: true },
    }),
  ]);
  const grouped = new Map<string, SignalRow[]>();
  for (const row of rows) {
    const symbol = row.symbol.trim().toUpperCase();
    if (!symbol) continue;
    const key = `${inferSignalMarket(row)}:${symbol}`;
    const history = grouped.get(key) ?? [];
    if (history.length < 12) history.push(row);
    grouped.set(key, history);
  }
  let comparableSymbols = 0, unavailableSymbols = 0, unchangedSymbols = 0;
  const changes = [...grouped.values()].flatMap((history) => {
    const latest = history[0]!;
    const comparable = history.filter(row => !!latest.engineVersion.trim() && row.engineVersion === latest.engineVersion && row.recordedAt.getTime() < latest.recordedAt.getTime());
    const oldest = comparable[comparable.length - 1];
    const current = safeSignal(latest.motiveSignal);
    const start = oldest ? safeSignal(oldest.motiveSignal) : null;
    if (current == null || start == null || inferSignalMarket(latest) === "unknown") { unavailableSymbols++; return []; }
    comparableSymbols++;
    const delta = Math.round((current - start) * 10) / 10;
    const latestView = latest.stance?.trim().toLowerCase();
    const priorView = oldest?.stance?.trim().toLowerCase();
    const viewChanged = !!latestView && !!priorView && latestView !== priorView;
    if (delta === 0 && !viewChanged) { unchangedSymbols++; return []; }
    return [{
      symbol: latest.symbol.trim().toUpperCase(),
      market: inferSignalMarket(latest),
      currentSignal: current,
      delta,
      changeKind: delta !== 0 ? "score_change" : "model_view_change",
      stance: latest.stance,
      recordedAt: latest.recordedAt.toISOString(),
    }];
  }).sort((a, b) => Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0)).slice(0, 12);
  return {
    since: bounded.toISOString(),
    generatedAt: new Date().toISOString(),
    changes,
    comparisonCoverage: {
      sampledSnapshots: rows.length, sampleLimit: 500, comparableSymbols, unavailableSymbols, unchangedSymbols,
      note: "Comparisons use up to the latest 500 snapshots in this window and up to 12 per symbol/market. Missing or incompatible prior observations remain unknown; unchanged snapshots are omitted.",
    },
    alerts: alerts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
    summary: changes.length || alerts.length
      ? `${changes.length} notable signal update(s) and ${alerts.length} alert(s) were recorded since your last visit.`
      : "No material signal updates were established in the sampled comparisons. Review coverage before inferring that nothing changed.",
  };
}
