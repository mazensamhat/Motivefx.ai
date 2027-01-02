import {fetchProviderJson} from "./provider-json";
import {binaryQuote,captureBinaryReference,type BinaryMarketReference} from "../prediction-reference";
import { allowsDemoFeeds, getDataMode, type DataMode } from "../market-truth";
import type { LiveFeedResult } from "../market-truth";

function demoFeedsAllowed(dataMode: DataMode = getDataMode()): boolean {
  return allowsDemoFeeds(dataMode);
}
import { isProviderEnabled } from "../provider-switches";
import { isOpenPrediction } from "../data-quality";
import { recordTelemetryDurable } from "../../ops/telemetry-envelope";
import {insiderActivity} from "../../../../../../packages/shared/src/insider-activity";

const now = () => new Date().toISOString();

async function recordProviderResult(
  provider: string,
  status: "ok" | "error" | "timeout",
  startedAtMs: number,
  errorCode?: string,
  metadata?: Record<string, unknown>
) {
  await recordTelemetryDurable({
    eventName: status === "ok" ? "provider.request.completed" : "provider.request.failed",
    provider,
    durationMs: Math.max(0, Date.now() - startedAtMs),
    status,
    errorCode,
    sourceClass: "provider",
    privacyClass: "internal",
    metadata: metadata ?? {},
  }).catch((error) => {
    console.warn("[feeds] provider telemetry persist failed", provider, error);
  });
}

function futureExpiryIso(daysAhead: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  // Snap to the next Friday (common weekly options expiry).
  const day = d.getUTCDay();
  const toFriday = (5 - day + 7) % 7;
  d.setUTCDate(d.getUTCDate() + toFriday);
  return d.toISOString().slice(0, 10);
}

export type UnusualOptionRow = {
  symbol: string;
  type: string;
  strike: number;
  expiry: string;
  volume: number;
  openInterest: number;
  premium: number;
  volOiRatio: number;
  sentiment: string;
  note: string;
  timestamp: string;
  /** G1 provenance — DEMO rows are never production-signal eligible. */
  sourceType?: "LIVE" | "DEMO" | "SYNTHETIC";
  simulation?: boolean;
};

export type PennyMoverRow = {
  symbol: string;
  price: number;
  changePct: number;
  volume: number;
  volRatio: number;
  sentiment: string;
  note: string;
  timestamp: string;
  sourceType?: "LIVE" | "DEMO" | "SYNTHETIC";
  simulation?: boolean;
};

export type WhaleAlertRow = {
  asset: string;
  amountUsd: number;
  from: string;
  to: string;
  direction: string;
  note: string;
  timestamp: string;
  price?: number;
  sourceType?: "LIVE" | "DERIVED" | "DEMO" | "SYNTHETIC";
  simulation?: boolean;
};

/** Demo/sample only — never call from PRODUCTION signal paths. */
export function scanUnusualOptionsDemo(): UnusualOptionRow[] {
  return [
    {
      symbol: "NVDA",
      type: "call",
      strike: 950,
      expiry: futureExpiryIso(14),
      volume: 12400,
      openInterest: 820,
      premium: 1840000,
      volOiRatio: 15.1,
      sentiment: "bullish",
      note: "Vol/OI 15.1x — block flow (sample)",
      timestamp: now(),
      sourceType: "DEMO",
      simulation: true,
    },
    {
      symbol: "TSLA",
      type: "put",
      strike: 180,
      expiry: futureExpiryIso(21),
      volume: 8900,
      openInterest: 2100,
      premium: 620000,
      volOiRatio: 4.2,
      sentiment: "bearish",
      note: "Vol/OI 4.2x — defensive flow (sample)",
      timestamp: now(),
      sourceType: "DEMO",
      simulation: true,
    },
    {
      symbol: "AAPL",
      type: "call",
      strike: 210,
      expiry: futureExpiryIso(7),
      volume: 15200,
      openInterest: 4800,
      premium: 980000,
      volOiRatio: 3.2,
      sentiment: "bullish",
      note: "Vol/OI 3.2x — unusual activity (sample)",
      timestamp: now(),
      sourceType: "DEMO",
      simulation: true,
    },
  ];
}

/** @deprecated Use scanUnusualOptionsDemo — kept for explicit demo UIs. */
export function demoUnusualOptions() {
  return scanUnusualOptionsDemo();
}

/**
 * Live unusual-options path. Until a live options provider is wired,
 * PRODUCTION returns empty + LIVE_DATA_UNAVAILABLE (never demo).
 */
export function scanUnusualOptionsLive(): LiveFeedResult<UnusualOptionRow> {
  if (!isProviderEnabled("OPTIONS_FLOW") || !isProviderEnabled("FINNHUB")) {
    return {
      items: [],
      status: "PROVIDER_DISABLED",
      sourceType: "NONE",
      updatedAt: now(),
      error: "OPTIONS_FLOW_ENABLED=false or FINNHUB disabled",
    };
  }
  return {
    items: [],
    status: "OPTIONS_FEED_UNAVAILABLE",
    sourceType: "NONE",
    updatedAt: now(),
    error: "LIVE_DATA_UNAVAILABLE",
  };
}

/**
 * Mode-aware scanner. PRODUCTION never returns demo options.
 * DEMO / TEST / APP_REVIEW may return labeled sample rows.
 */
export function scanUnusualOptions(dataMode: DataMode = getDataMode()): UnusualOptionRow[] {
  if (demoFeedsAllowed(dataMode)) {
    return scanUnusualOptionsDemo();
  }
  return scanUnusualOptionsLive().items;
}

export function scanUnusualOptionsWithMeta(
  dataMode: DataMode = getDataMode()
): LiveFeedResult<UnusualOptionRow> {
  if (demoFeedsAllowed(dataMode)) {
    const items = scanUnusualOptionsDemo();
    return {
      items,
      status: "OK",
      sourceType: "DEMO",
      provider: "demo",
      updatedAt: now(),
    };
  }
  return scanUnusualOptionsLive();
}

/** Demo/sample only — never call from PRODUCTION signal paths. */
export function scanPennyMoversDemo(): PennyMoverRow[] {
  return [
    { symbol: "SNDL", price: 0.42, changePct: 12.4, volume: 48200000, volRatio: 4.2, sentiment: "bullish", note: "Vol 4.2x avg — breakout on cannabis sector news", timestamp: now(), sourceType: "DEMO", simulation: true },
    { symbol: "AMC", price: 4.85, changePct: 8.1, volume: 22100000, volRatio: 3.1, sentiment: "bullish", note: "Vol 3.1x avg — meme momentum returning", timestamp: now(), sourceType: "DEMO", simulation: true },
    { symbol: "OPEN", price: 2.15, changePct: 9.6, volume: 18400000, volRatio: 3.4, sentiment: "bullish", note: "Vol 3.4x avg — housing beta play active", timestamp: now(), sourceType: "DEMO", simulation: true },
    { symbol: "BBAI", price: 1.82, changePct: 14.2, volume: 31200000, volRatio: 5.1, sentiment: "bullish", note: "Vol 5.1x avg — AI penny momentum", timestamp: now(), sourceType: "DEMO", simulation: true },
    { symbol: "BNGO", price: 1.24, changePct: 15.3, volume: 12300000, volRatio: 3.9, sentiment: "bullish", note: "Vol 3.9x avg — biotech catalyst watch", timestamp: now(), sourceType: "DEMO", simulation: true },
  ];
}

/** @deprecated Use scanPennyMoversDemo */
export function demoPennyMovers() {
  return scanPennyMoversDemo();
}

/** Live penny movers — empty until live scanner wired (fail closed in PRODUCTION). */
export function scanPennyMoversLive(): LiveFeedResult<PennyMoverRow> {
  return {
    items: [],
    status: "PENNY_FEED_UNAVAILABLE",
    sourceType: "NONE",
    updatedAt: now(),
    error: "LIVE_DATA_UNAVAILABLE",
  };
}

export function scanPennyMovers(dataMode: DataMode = getDataMode()): PennyMoverRow[] {
  if (demoFeedsAllowed(dataMode)) {
    return scanPennyMoversDemo();
  }
  return scanPennyMoversLive().items;
}

export function scanPennyMoversWithMeta(
  dataMode: DataMode = getDataMode()
): LiveFeedResult<PennyMoverRow> {
  if (demoFeedsAllowed(dataMode)) {
    return {
      items: scanPennyMoversDemo(),
      status: "OK",
      sourceType: "DEMO",
      provider: "demo",
      updatedAt: now(),
    };
  }
  return scanPennyMoversLive();
}

export function scanVolumeSpikes(dataMode: DataMode = getDataMode()) {
  return scanPennyMovers(dataMode).filter((m) => (m.volRatio ?? 0) >= 2);
}

export function scanWhaleAlertsDemo(): WhaleAlertRow[] {
  return [
    { asset: "BTC", amountUsd: 42000000, from: "bc1q…whale", to: "Coinbase", direction: "deposit", note: "Exchange inflow — $42M", timestamp: now(), sourceType: "DEMO", simulation: true },
    { asset: "ETH", amountUsd: 18500000, from: "0x7a…whale", to: "Binance", direction: "deposit", note: "Large transfer flagged", timestamp: now(), sourceType: "DEMO", simulation: true },
    { asset: "SOL", amountUsd: 9200000, from: "Binance", to: "0x9f…cold", direction: "withdrawal", note: "Exchange outflow", timestamp: now(), sourceType: "DEMO", simulation: true },
    { asset: "BTC", amountUsd: 67000000, from: "Kraken", to: "bc1q…custody", direction: "withdrawal", note: "Cold storage move", timestamp: now(), sourceType: "DEMO", simulation: true },
  ];
}

/** @deprecated Use scanWhaleAlertsDemo */
export function demoWhaleAlerts() {
  return scanWhaleAlertsDemo();
}

type CoinGeckoMarket = {
  symbol?: string;
  name?: string;
  current_price?: number;
  total_volume?: number;
  price_change_percentage_24h?: number;
};

async function fetchCoinGeckoWhaleLike(signal:AbortSignal,deadline:number) {
  const startedAt=Date.now(),budgetMs=Math.min(2200,Math.max(0,deadline-Date.now()));
  const result=await fetchProviderJson(
    "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=volume_desc&per_page=15&page=1&sparkline=false",
    {next:{revalidate:120}},budgetMs,signal);
  const valid=result.status==="ok"&&Array.isArray(result.data);
  await recordProviderResult("coingecko",valid?"ok":result.status==="timeout"?"timeout":"error",startedAt,
    valid?undefined:result.status==="ok"?"INVALID_RESPONSE":result.errorCode,{stage:result.stage,budgetMs,role:"primary",consumerBudgetMs:2800});
  if(!valid||result.status!=="ok")return [];
  const rows=result.data as CoinGeckoMarket[];
  return rows.filter(r=>r&&typeof r==="object"&&typeof r.total_volume==="number"&&Number.isFinite(r.total_volume)&&r.total_volume>=5_000_000).map(r=>{
    const amountUsd=Math.round(r.total_volume!),bullish=(r.price_change_percentage_24h??0)>=0;
    return {asset:String(r.symbol??"").toUpperCase(),amountUsd,from:"24h volume proxy",to:bullish?"spot bid (net)":"spot offer (net)",direction:bullish?"deposit":"withdrawal",
      note:`${r.name??r.symbol} · 24h vol $${(amountUsd/1_000_000).toFixed(1)}M (not a single whale tx)`,price:r.current_price,timestamp:now()};
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Whale / large-flow panel.
 * PRODUCTION: CoinGecko / CoinStats only — never synthetic demo on failure (WHALE_FEED_UNAVAILABLE).
 * DEMO/TEST/APP_REVIEW: may fall back to labeled demo rows.
 */
export async function fetchWhaleAlertsWithMeta(
  dataMode: DataMode = getDataMode()
): Promise<LiveFeedResult<WhaleAlertRow>> {
  const key = process.env.COINSTATS_API_KEY?.trim();
  const allowDemo = demoFeedsAllowed(dataMode);

  const tagDerived = (rows: WhaleAlertRow[]): WhaleAlertRow[] =>
    rows.map((r) => ({
      ...r,
      sourceType: (r.sourceType ?? "DERIVED") as WhaleAlertRow["sourceType"],
      simulation: false,
    }));

  const controller=new AbortController(),deadline=Date.now()+2800;
  const live = (async (): Promise<LiveFeedResult<WhaleAlertRow>> => {
    const gecko = await fetchCoinGeckoWhaleLike(controller.signal,deadline);
    if (gecko?.length && !controller.signal.aborted && Date.now()<deadline) {
      return {
        items: tagDerived(gecko as WhaleAlertRow[]),
        status: "OK",
        sourceType: "DERIVED",
        provider: "coingecko",
        updatedAt: now(),
      };
    }

    if (key && !controller.signal.aborted && Date.now()<deadline) {
      const startedAt = Date.now();
      try {
        const budgetMs=Math.min(2000,deadline-Date.now());
        const result=await fetchProviderJson("https://openapiv1.coinstats.app/coins?limit=12",{
          headers:{"X-API-KEY":key},next:{revalidate:120},
        },budgetMs,controller.signal);
        const raw=result.status==="ok"?result.data:null;
        const rows=Array.isArray(raw)?raw:raw&&typeof raw==="object"&&Array.isArray((raw as {result?:unknown}).result)?(raw as {result:unknown[]}).result:null;
        await recordProviderResult("coinstats",rows?"ok":result.status==="timeout"?"timeout":"error",startedAt,
          rows?undefined:result.status==="ok"?"INVALID_RESPONSE":result.errorCode,{stage:result.stage,budgetMs,role:"fallback",consumerBudgetMs:2800});
        if (rows && !controller.signal.aborted && Date.now()<deadline) {
          const items = rows.filter((r):r is Record<string,unknown>=>Boolean(r)&&typeof r==="object"&&!Array.isArray(r)).filter(r=>typeof r.volume==="number"&&Number.isFinite(r.volume)&&r.volume>0).slice(0, 12).map((r) => {
            const amountUsd = r.volume as number;
            const change = Number(r.priceChange1d ?? 0);
            const bullish = change >= 0;
            return {
              asset: String(r.symbol ?? r.coin ?? "—").toUpperCase(),
              amountUsd,
              from: "24h volume proxy",
              to: bullish ? "spot bid (net)" : "spot offer (net)",
              direction: bullish ? "deposit" : "withdrawal",
              note: `${String(r.name ?? r.symbol ?? "Market")} · 24h vol proxy (not a single whale tx)`,
              price: Number(r.price ?? 0) || undefined,
              timestamp: now(),
              sourceType: "DERIVED" as const,
              simulation: false,
            };
          });
          if (items.length) {
            return {
              items,
              status: "OK",
              sourceType: "DERIVED",
              provider: "coinstats",
              updatedAt: now(),
            };
          }
        }
      } catch {
        /* fall through */
      }
    }

    if (allowDemo) {
      return {
        items: scanWhaleAlertsDemo(),
        status: "OK",
        sourceType: "DEMO",
        provider: "demo",
        updatedAt: now(),
        error: "WHALE_FEED_UNAVAILABLE — showing labeled demo sample",
      };
    }

    return {
      items: [],
      status: "WHALE_FEED_UNAVAILABLE",
      sourceType: "NONE",
      updatedAt: now(),
      error: "WHALE_FEED_UNAVAILABLE",
    };
  })();

  let raced:LiveFeedResult<WhaleAlertRow>|null;
  try { raced=await withTimeout(live,2800); }
  finally { controller.abort(); }
  if (raced) return raced;

  if (allowDemo) {
    return {
      items: scanWhaleAlertsDemo(),
      status: "OK",
      sourceType: "DEMO",
      provider: "demo",
      updatedAt: now(),
      error: "WHALE_FEED_UNAVAILABLE — showing labeled demo sample",
    };
  }

  return {
    items: [],
    status: "WHALE_FEED_UNAVAILABLE",
    sourceType: "NONE",
    updatedAt: now(),
    error: "WHALE_FEED_UNAVAILABLE",
  };
}

export async function fetchWhaleAlerts(
  dataMode: DataMode = getDataMode()
): Promise<WhaleAlertRow[]> {
  const result = await fetchWhaleAlertsWithMeta(dataMode);
  return result.items;
}

export type FeedMeta = {
  source: "live" | "demo" | "unavailable";
  updatedAt: string;
  error?: string;
  /** Which odds / prediction vendor produced the board when source is live. */
  provider?: "sharp_api" | "the_odds_api" | "mixed" | "polymarket_gamma";
  /** Honest label when public/sharp panel is odds-derived, not ticket splits. */
  derivedNote?: string;
  /** Server slate cache TTL applied to this response (ms). */
  cacheTtlMs?: number;
};

export type LineMoveItem = {
  matchup: string;
  sport: string;
  /** Odds API sport_key when available (e.g. baseball_mlb). */
  sportKey?: string;
  commenceTime?: unknown;
  openingLine?: string;
  currentLine?: string;
  movement?: string;
  direction?: string;
  book?: unknown;
  line?: Record<string, number | undefined>;
  timestamp?: string;
};

export type SharpActionItem = {
  matchup: string;
  publicPct: number;
  moneyPct: number;
  sharpSide: string;
  signal: string;
  confidence: string;
};

/** Screener / activity-table row shape expected by BetMarketActivityPanel. */
export type MarketActivityItem = {
  id: string;
  timestamp: string;
  bettor: string;
  pick: string;
  stake: number | null;
  matchup: string;
  sport: string;
  sportKey?: string;
  sportLabel: string;
  odds: string;
  gameBetCount: number;
  note?: string;
};

export type MarketActivitySummary = {
  matchup: string;
  sport: string;
  sportLabel: string;
  betCount: number;
  totalStake: number | null;
  lastActivity: string;
  sharpSide?: string;
  publicPct?: number;
  signal?: string;
};

export type PredictionMarketItem = {
  outcomeReference?: BinaryMarketReference;
  sourceType?: "LIVE" | "DEMO";
  simulation?: boolean;
  market: string;
  platform: string;
  yes: number;
  no: number;
  volume24h: string;
  category: string;
  categoryLabel: string;
  slug?: string;
  timestamp?: string;
  endDate?: string;
};

export function demoLineMoves(): LineMoveItem[] {
  return [
    { matchup: "Chiefs @ Bills", sport: "NFL", commenceTime: "2026-09-07T20:20:00Z", openingLine: "KC -2.5", currentLine: "KC -4.5", movement: "-2.0", direction: "sharp_on_home", book: "Pinnacle", timestamp: now() },
    { matchup: "Lakers @ Celtics", sport: "NBA", commenceTime: "2026-06-28T00:30:00Z", openingLine: "BOS -6.5", currentLine: "BOS -4.0", movement: "+2.5", direction: "public_on_home", book: "DraftKings", timestamp: now() },
    { matchup: "Yankees @ Red Sox", sport: "MLB", commenceTime: "2026-06-27T23:10:00Z", openingLine: "NYY -1.5", currentLine: "NYY -2.5", movement: "-1.0", direction: "sharp_on_away", book: "FanDuel", timestamp: now() },
  ];
}

/**
 * Cap sports polled per uncached refresh. Each sport costs 1 quota unit (h2h × us).
 * Prefer the requested league, then the major-board list.
 * Skip `upcoming` as a first hop (it often returns NPB/KBO and still burns a credit).
 *
 * Cache policy (shared server slate):
 * - Default TTL 15 min, clamp 5–15 min via ODDS_BOARD_CACHE_TTL_SEC / POLYMARKET_CACHE_TTL_SEC
 * - One board key for All sports; sport filters reuse that slate when possible
 * - Never scrape FanDuel / DraftKings HTML — SharpAPI primary, The Odds API backup only
 */
const ALL_SPORTS_KEY = "all";
const SELECTED_SPORT_MIN_LINES = 4;

/** Major US + top soccer + MMA — ordered for Odds API fanout priority. */
const ODDS_SPORT_FALLBACKS = [
  "americanfootball_nfl",
  "basketball_nba",
  "baseball_mlb",
  "icehockey_nhl",
  "soccer_usa_mls",
  "mma_mixed_martial_arts",
  "basketball_wnba",
];

/**
 * Hard cap on Odds API calls per cache miss (quota protection).
 * Early-stop still applies once preferred coverage is met.
 */
const ODDS_MAX_SPORTS_PER_REFRESH = 4;

/** Slate cache window: 5–15 minutes (tunable). Default aggressive 15 min. */
const SLATE_CACHE_MIN_MS = 5 * 60 * 1000;
const SLATE_CACHE_MAX_MS = 15 * 60 * 1000;
const DEFAULT_SLATE_CACHE_MS = 15 * 60 * 1000;

function resolveSlateCacheTtlMs(envKey: string, fallbackMs = DEFAULT_SLATE_CACHE_MS): number {
  const raw = process.env[envKey]?.trim();
  if (!raw) return fallbackMs;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallbackMs;
  // Env accepts seconds (≤ 900) or raw milliseconds.
  const ms = n <= 900 ? n * 1000 : n;
  return Math.min(SLATE_CACHE_MAX_MS, Math.max(SLATE_CACHE_MIN_MS, Math.round(ms)));
}

/** Server-side TTL so LiveFeed / briefing / line-moves share one refresh. */
export const ODDS_CACHE_TTL_MS = resolveSlateCacheTtlMs("ODDS_BOARD_CACHE_TTL_SEC");
/** Gamma Predictions board — free public API; still cache hard to avoid per-user hammering. */
export const POLYMARKET_CACHE_TTL_MS = resolveSlateCacheTtlMs("POLYMARKET_CACHE_TTL_SEC");

/** Single shared Gamma slate key — callers slice to their limit (no per-limit cache stampede). */
const POLYMARKET_SLATE_KEY = "gamma:slate";
const POLYMARKET_SLATE_LIMIT = 40;

export function getSlateCacheConfig() {
  return {
    oddsBoardTtlMs: ODDS_CACHE_TTL_MS,
    polymarketTtlMs: POLYMARKET_CACHE_TTL_MS,
    oddsMaxSportsPerRefresh: ODDS_MAX_SPORTS_PER_REFRESH,
    majorSports: [...ODDS_SPORT_FALLBACKS],
    minTtlMs: SLATE_CACHE_MIN_MS,
    maxTtlMs: SLATE_CACHE_MAX_MS,
  };
}

/** Prefer these Odds API sport_keys when diversifying the line board. */
const PREFERRED_SPORT_KEYS = new Set([
  "baseball_mlb",
  "soccer_usa_mls",
  "basketball_nba",
  "basketball_wnba",
  "americanfootball_nfl",
  "icehockey_nhl",
  "mma_mixed_martial_arts",
]);

const LINE_MOVE_LIMIT = 12;
/** Max non-preferred (e.g. NPB) rows when we already have preferred coverage. */
const SECONDARY_SPORT_CAP = 2;
/** Stop fetching more sports once we have this many preferred games. */
const PREFERRED_COVERAGE_TARGET = 4;

export type OddsApiQuota = {
  remaining: number | null;
  used: number | null;
  lastUpdatedAt: string | null;
};

export type SharpApiQuota = {
  remaining: number | null;
  limit: number | null;
  reset: number | null;
  dataDelay: number | null;
  lastUpdatedAt: string | null;
};

let oddsApiQuota: OddsApiQuota = {
  remaining: null,
  used: null,
  lastUpdatedAt: null,
};

let sharpApiQuota: SharpApiQuota = {
  remaining: null,
  limit: null,
  reset: null,
  dataDelay: null,
  lastUpdatedAt: null,
};

export function getOddsApiQuota(): OddsApiQuota {
  return { ...oddsApiQuota };
}

export function getSharpApiQuota(): SharpApiQuota {
  return { ...sharpApiQuota };
}

function rememberOddsQuotaHeaders(res: Headers) {
  const remainingRaw = res.get("x-requests-remaining");
  const usedRaw = res.get("x-requests-used");
  const remaining = remainingRaw != null ? Number(remainingRaw) : null;
  const used = usedRaw != null ? Number(usedRaw) : null;
  if ((remaining != null && !Number.isNaN(remaining)) || (used != null && !Number.isNaN(used))) {
    oddsApiQuota = {
      remaining: remaining != null && !Number.isNaN(remaining) ? remaining : oddsApiQuota.remaining,
      used: used != null && !Number.isNaN(used) ? used : oddsApiQuota.used,
      lastUpdatedAt: now(),
    };
  }
}

function rememberSharpQuotaHeaders(res: Headers) {
  const remainingRaw = res.get("x-ratelimit-remaining");
  const limitRaw = res.get("x-ratelimit-limit");
  const resetRaw = res.get("x-ratelimit-reset");
  const delayRaw = res.get("x-data-delay");
  const remaining = remainingRaw != null ? Number(remainingRaw) : null;
  const limit = limitRaw != null ? Number(limitRaw) : null;
  const reset = resetRaw != null ? Number(resetRaw) : null;
  const dataDelay = delayRaw != null ? Number(delayRaw) : null;
  if (
    (remaining != null && !Number.isNaN(remaining)) ||
    (limit != null && !Number.isNaN(limit)) ||
    (reset != null && !Number.isNaN(reset)) ||
    (dataDelay != null && !Number.isNaN(dataDelay))
  ) {
    sharpApiQuota = {
      remaining: remaining != null && !Number.isNaN(remaining) ? remaining : sharpApiQuota.remaining,
      limit: limit != null && !Number.isNaN(limit) ? limit : sharpApiQuota.limit,
      reset: reset != null && !Number.isNaN(reset) ? reset : sharpApiQuota.reset,
      dataDelay: dataDelay != null && !Number.isNaN(dataDelay) ? dataDelay : sharpApiQuota.dataDelay,
      lastUpdatedAt: now(),
    };
  }
}

function sharpApiBaseUrl(): string {
  const raw = process.env.SHARP_API_BASE_URL?.trim() || "https://api.sharpapi.io/api/v1";
  return raw.replace(/\/+$/, "");
}

/** Map SharpAPI league slugs onto Odds-API-style keys for board diversification. */
function sharpLeagueToSportKey(league: string, sport: string): string {
  const l = league.trim().toLowerCase();
  const s = sport.trim().toLowerCase();
  const compactLeague = l.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (
    ["mls", "usa_mls", "soccer_usa_mls", "major_league_soccer"].includes(compactLeague) ||
    (s === "soccer" && (compactLeague.includes("mls") || compactLeague.includes("major_league_soccer")))
  ) {
    return "soccer_usa_mls";
  }
  const byLeague: Record<string, string> = {
    mlb: "baseball_mlb",
    nba: "basketball_nba",
    wnba: "basketball_wnba",
    ncaab: "basketball_ncaab",
    cbb: "basketball_ncaab",
    nfl: "americanfootball_nfl",
    ncaaf: "americanfootball_ncaaf",
    cfb: "americanfootball_ncaaf",
    nhl: "icehockey_nhl",
    mls: "soccer_usa_mls",
    ufc: "mma_mixed_martial_arts",
    mma: "mma_mixed_martial_arts",
    boxing: "boxing_boxing",
  };
  if (byLeague[l]) return byLeague[l];
  if (s === "soccer") return `soccer_${l || "other"}`;
  if (s) return `${s}_${l || "other"}`;
  return l || "other";
}

function formatSharpBook(id: string): string {
  const known: Record<string, string> = {
    draftkings: "DraftKings",
    fanduel: "FanDuel",
    betmgm: "BetMGM",
    caesars: "Caesars",
    pinnacle: "Pinnacle",
    betrivers: "BetRivers",
    bet365: "Bet365",
  };
  const key = id.trim().toLowerCase();
  if (known[key]) return known[key];
  if (!key) return "—";
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

type SharpOddsRow = {
  id?: string;
  sportsbook?: string;
  event_id?: string;
  sport?: string;
  league?: string;
  home_team?: string;
  away_team?: string;
  market_type?: string;
  selection?: string;
  selection_type?: string;
  odds_american?: number;
  line?: number | null;
  event_start_time?: string;
  is_main_line?: boolean;
  is_alternate_line?: boolean;
  is_live?: boolean;
};

function isMainMoneyMarket(marketType: string): boolean {
  const m = marketType.trim().toLowerCase();
  return (
    m === "moneyline" ||
    m === "moneyline_3-way" ||
    m === "point_spread" ||
    m === "run_line" ||
    m === "puck_line"
  );
}

function formatSharpSelectionLine(row: SharpOddsRow, home: string): string | undefined {
  const selection = String(row.selection ?? "").trim();
  const short =
    selection.split(" ").pop() ||
    (row.selection_type === "home" ? home.split(" ").pop() : selection) ||
    selection;
  if (!short) return undefined;
  if (row.line != null && Number.isFinite(Number(row.line))) {
    const pt = Number(row.line);
    return `${short} ${pt > 0 ? "+" : ""}${pt}`;
  }
  if (row.odds_american != null && Number.isFinite(Number(row.odds_american))) {
    const price = Number(row.odds_american);
    return `${short} ${price > 0 ? "+" : ""}${price}`;
  }
  return short;
}

function americanToImplied(american: number): number {
  if (!Number.isFinite(american)) return 0.5;
  if (american > 0) return 100 / (american + 100);
  const a = Math.abs(american);
  return a / (a + 100);
}

function formatAmericanOdds(american: number): string {
  if (!Number.isFinite(american)) return "—";
  return american > 0 ? `+${Math.round(american)}` : String(Math.round(american));
}

function extractAmericanFromPick(pick: string): string | null {
  const m = pick.match(/([+-]\d{2,4})\s*$/);
  return m ? m[1] : null;
}

function sportLabelFromLine(item: LineMoveItem): string {
  const raw = (item.sport || "").trim();
  if (raw && raw !== "—") return raw.length > 12 ? raw.slice(0, 11) + "…" : raw;
  const key = (item.sportKey || "").toLowerCase();
  if (key.includes("mlb") || key.includes("baseball")) return "MLB";
  if (key.includes("nba") || key.includes("basketball")) return "NBA";
  if (key.includes("nfl") || key.includes("football")) return "NFL";
  if (key.includes("nhl") || key.includes("hockey")) return "NHL";
  if (key.includes("soccer") || key.includes("mls")) return "Soccer";
  if (key.includes("mma") || key.includes("ufc")) return "MMA";
  return "Sport";
}

/** Map line-board rows into the screener columns (Who/Pick/Odds/…). */
export function mapLineMovesToMarketActivity(lines: LineMoveItem[]): MarketActivityItem[] {
  return lines.map((l, i) => {
    const lineEntries = Object.entries(l.line ?? {}).filter(
      ([, v]) => v != null && Number.isFinite(Number(v))
    ) as [string, number][];
    const pick = String(l.currentLine ?? l.openingLine ?? lineEntries[0]?.[0] ?? "—");
    const odds =
      extractAmericanFromPick(pick) ??
      (lineEntries[0] ? formatAmericanOdds(Number(lineEntries[0][1])) : "—");
    return {
      id: `${l.matchup}|${l.book ?? "book"}|${i}`,
      timestamp: l.timestamp ?? now(),
      bettor: String(l.book ?? "Market"),
      pick,
      stake: null,
      matchup: l.matchup,
      sport: l.sport,
      sportKey: l.sportKey,
      sportLabel: sportLabelFromLine(l),
      odds,
      gameBetCount: Math.max(lineEntries.length, 1),
      note: "Sportsbook quote from line board — not a ticket fill",
    };
  });
}

export function summarizeMarketActivity(
  items: MarketActivityItem[],
  sharp: SharpActionItem[] = []
): MarketActivitySummary[] {
  const sharpByMatchup = new Map(sharp.map((s) => [s.matchup.toLowerCase(), s]));
  const byMatchup = new Map<string, MarketActivityItem[]>();
  for (const item of items) {
    const key = item.matchup.toLowerCase();
    const list = byMatchup.get(key);
    if (list) list.push(item);
    else byMatchup.set(key, [item]);
  }
  return [...byMatchup.entries()].map(([, rows]) => {
    const head = rows[0]!;
    const sharpHit = sharpByMatchup.get(head.matchup.toLowerCase());
    const last = rows
      .map((r) => r.timestamp)
      .sort()
      .at(-1)!;
    return {
      matchup: head.matchup,
      sport: head.sport,
      sportLabel: head.sportLabel,
      betCount: rows.length,
      totalStake: null,
      lastActivity: last,
      sharpSide: sharpHit?.sharpSide,
      publicPct: sharpHit?.publicPct,
      signal: sharpHit?.signal,
    };
  });
}

const SHARP_BOOK_IDS = new Set([
  "pinnacle",
  "circa",
  "bookmaker",
  "betonlineag",
  "betonline",
  "bovada",
  "lowvig",
  "betfair_ex_eu",
]);

function isSharpBookId(id: string): boolean {
  return SHARP_BOOK_IDS.has(id.trim().toLowerCase());
}

/** Soft-vs-sharp (or soft consensus) heuristic — labeled derived, not ticket splits. */
export function deriveSharpActionFromSharpRows(rows: SharpOddsRow[]): SharpActionItem[] {
  type SidePrices = { soft: number[]; sharp: number[] };
  type Acc = {
    home: string;
    away: string;
    sides: Map<string, SidePrices>;
  };
  const byEvent = new Map<string, Acc>();

  for (const row of rows) {
    const market = String(row.market_type ?? "");
    if (!isMainMoneyMarket(market)) continue;
    if (row.is_alternate_line === true) continue;
    if (row.odds_american == null || !Number.isFinite(Number(row.odds_american))) continue;
    const eventId = String(row.event_id ?? row.id ?? "");
    if (!eventId) continue;
    const selection = String(row.selection ?? "").trim();
    if (!selection) continue;
    const bookId = String(row.sportsbook ?? "").toLowerCase();
    const american = Number(row.odds_american);
    let acc = byEvent.get(eventId);
    if (!acc) {
      acc = {
        home: String(row.home_team ?? "Home"),
        away: String(row.away_team ?? "Away"),
        sides: new Map(),
      };
      byEvent.set(eventId, acc);
    }
    let side = acc.sides.get(selection);
    if (!side) {
      side = { soft: [], sharp: [] };
      acc.sides.set(selection, side);
    }
    if (isSharpBookId(bookId)) side.sharp.push(american);
    else side.soft.push(american);
  }

  const items: SharpActionItem[] = [];
  for (const acc of byEvent.values()) {
    if (acc.sides.size < 2) continue;
    const sideStats = [...acc.sides.entries()].map(([name, prices]) => {
      const softAvg =
        prices.soft.length > 0
          ? prices.soft.reduce((s, n) => s + n, 0) / prices.soft.length
          : null;
      const sharpAvg =
        prices.sharp.length > 0
          ? prices.sharp.reduce((s, n) => s + n, 0) / prices.sharp.length
          : null;
      const softImp = softAvg != null ? americanToImplied(softAvg) : null;
      const sharpImp = sharpAvg != null ? americanToImplied(sharpAvg) : null;
      const consensusAm =
        softAvg != null ? softAvg : sharpAvg != null ? sharpAvg : null;
      const consensusImp = consensusAm != null ? americanToImplied(consensusAm) : 0.5;
      return { name, softImp, sharpImp, consensusImp, hasSharp: sharpAvg != null };
    });

    const totalCons = sideStats.reduce((s, x) => s + x.consensusImp, 0) || 1;
    const normalized = sideStats.map((s) => ({
      ...s,
      publicPct: (s.consensusImp / totalCons) * 100,
    }));
    normalized.sort((a, b) => b.publicPct - a.publicPct);
    const favorite = normalized[0]!;
    const dog = normalized[normalized.length - 1]!;

    const hasAnySharp = normalized.some((s) => s.hasSharp);
    let publicPct = Math.round(favorite.publicPct);
    let moneyPct = Math.round(100 - publicPct);
    let sharpSide = favorite.name;
    let signal = "derived_soft_consensus";
    let confidence: string = "low";

    if (hasAnySharp) {
      // Compare soft favorite vs sharp favorite (lower implied = better price for bettor).
      const softFav = [...normalized].sort(
        (a, b) => (b.softImp ?? b.consensusImp) - (a.softImp ?? a.consensusImp)
      )[0]!;
      const sharpFav = [...normalized]
        .filter((s) => s.sharpImp != null)
        .sort((a, b) => (a.sharpImp ?? 1) - (b.sharpImp ?? 1))[0];
      publicPct = Math.round(softFav.publicPct);
      if (sharpFav && sharpFav.name !== softFav.name) {
        sharpSide = sharpFav.name;
        moneyPct = Math.round(100 - publicPct);
        signal = "derived_soft_vs_sharp_diverge";
        confidence = "medium";
      } else {
        sharpSide = softFav.name;
        moneyPct = Math.round(Math.min(publicPct + 5, 95));
        signal = "derived_soft_vs_sharp_aligned";
        confidence = "medium";
      }
    } else if (publicPct >= 62) {
      // No true sharp book: fade heavy consensus favorite as derived lean.
      sharpSide = dog.name;
      moneyPct = Math.round(100 - publicPct);
      signal = "derived_fade_consensus_favorite";
      confidence = "low";
    }

    items.push({
      matchup: `${acc.away} @ ${acc.home}`,
      publicPct,
      moneyPct,
      sharpSide,
      signal,
      confidence,
    });
  }
  return items.slice(0, 12);
}

/** Fallback when only collapsed line maps exist (Odds API / single-book board). */
export function deriveSharpActionFromLineMoves(items: LineMoveItem[]): SharpActionItem[] {
  const out: SharpActionItem[] = [];
  for (const item of items) {
    const entries = Object.entries(item.line ?? {}).filter(
      ([, v]) => v != null && Number.isFinite(Number(v))
    ) as [string, number][];
    if (entries.length < 2) continue;
    const withImp = entries.map(([name, am]) => ({
      name,
      am: Number(am),
      imp: americanToImplied(Number(am)),
    }));
    const total = withImp.reduce((s, x) => s + x.imp, 0) || 1;
    const normalized = withImp
      .map((x) => ({ ...x, pct: (x.imp / total) * 100 }))
      .sort((a, b) => b.pct - a.pct);
    const favorite = normalized[0]!;
    const dog = normalized[normalized.length - 1]!;
    const publicPct = Math.round(favorite.pct);
    const moneyPct = Math.round(100 - publicPct);
    const fade = publicPct >= 62;
    out.push({
      matchup: item.matchup,
      publicPct,
      moneyPct,
      sharpSide: fade ? dog.name : favorite.name,
      signal: fade ? "derived_fade_consensus_favorite" : "derived_soft_consensus",
      confidence: "low",
    });
    if (out.length >= 12) break;
  }
  return out;
}

/** Collapse flat SharpAPI odds rows into one LineMoveItem per event. */
function mapSharpOddsRows(rows: SharpOddsRow[]): LineMoveItem[] {
  type Acc = {
    home: string;
    away: string;
    league: string;
    sport: string;
    commenceTime?: string;
    bookId: string;
    preferred: SharpOddsRow[];
    line: Record<string, number | undefined>;
  };
  const byEvent = new Map<string, Acc>();
  const bookRank = (id: string) => {
    const k = id.toLowerCase();
    if (k === "draftkings") return 0;
    if (k === "fanduel") return 1;
    if (k === "pinnacle") return 2;
    return 5;
  };

  for (const row of rows) {
    const market = String(row.market_type ?? "");
    if (!isMainMoneyMarket(market)) continue;
    if (row.is_alternate_line === true) continue;
    const eventId = String(row.event_id ?? row.id ?? "");
    if (!eventId) continue;
    const home = String(row.home_team ?? "Home");
    const away = String(row.away_team ?? "Away");
    const bookId = String(row.sportsbook ?? "");
    const existing = byEvent.get(eventId);
    if (!existing) {
      const line: Record<string, number | undefined> = {};
      if (row.selection && row.odds_american != null) {
        line[String(row.selection)] = Number(row.odds_american);
      }
      byEvent.set(eventId, {
        home,
        away,
        league: String(row.league ?? ""),
        sport: String(row.sport ?? ""),
        commenceTime: row.event_start_time,
        bookId,
        preferred: [row],
        line,
      });
      continue;
    }
    const preferNewBook = bookRank(bookId) < bookRank(existing.bookId);
    const sameBook = bookId.toLowerCase() === existing.bookId.toLowerCase();
    if (preferNewBook) {
      existing.bookId = bookId;
      existing.preferred = [row];
      existing.line = {};
      if (row.selection && row.odds_american != null) {
        existing.line[String(row.selection)] = Number(row.odds_american);
      }
    } else if (sameBook) {
      existing.preferred.push(row);
      if (row.selection && row.odds_american != null) {
        existing.line[String(row.selection)] = Number(row.odds_american);
      }
    }
  }

  const items: LineMoveItem[] = [];
  for (const acc of byEvent.values()) {
    const homeRow =
      acc.preferred.find((r) => r.selection_type === "home") ??
      acc.preferred.find((r) => String(r.selection ?? "").includes(acc.home)) ??
      acc.preferred[0];
    const currentLine = homeRow ? formatSharpSelectionLine(homeRow, acc.home) : undefined;
    const sportKey = sharpLeagueToSportKey(acc.league, acc.sport);
    items.push({
      matchup: `${acc.away} @ ${acc.home}`,
      sport: (acc.league || acc.sport || "—").toUpperCase(),
      sportKey,
      commenceTime: acc.commenceTime,
      openingLine: currentLine,
      currentLine,
      movement: "—",
      direction: "live",
      book: formatSharpBook(acc.bookId),
      line: acc.line,
      timestamp: now(),
    });
  }
  return items;
}

type SharpFetchResult =
  | { ok: true; items: LineMoveItem[]; derived: SharpActionItem[] }
  | { ok: false; status: number; message: string };

function formatSharpHttpError(status: number, bodyText: string): string {
  let detail = bodyText.trim();
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { message?: string; code?: string };
      message?: string;
    };
    if (parsed.error?.message) detail = parsed.error.message;
    else if (parsed.error?.code) detail = parsed.error.code;
    else if (parsed.message) detail = parsed.message;
  } catch {
    /* keep raw */
  }
  if (status === 401) {
    return `SharpAPI unauthorized (${detail || "HTTP 401"}) — check SHARP_API_KEY.`;
  }
  if (status === 403) {
    return `SharpAPI forbidden (${detail || "HTTP 403"}).`;
  }
  if (status === 429) {
    return `SharpAPI rate limited (${detail || "HTTP 429"}) — free tier is 12 req/min.`;
  }
  return `SharpAPI error HTTP ${status}${detail ? `: ${detail}` : ""}.`;
}

async function fetchSharpLineMoves(apiKey: string): Promise<SharpFetchResult> {
  const url = new URL(`${sharpApiBaseUrl()}/odds`);
  // One request for the board — free tier is request-rate limited (12/min), not credit-based.
  url.searchParams.set("market", "moneyline");
  url.searchParams.set("limit", "200");
  const startedAt = Date.now();
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { "X-API-Key": apiKey },
      cache: "no-store",
    });
  } catch (error) {
    await recordProviderResult("sharp_api", "error", startedAt, "NETWORK_ERROR");
    throw error;
  }
  await recordProviderResult(
    "sharp_api",
    res.ok ? "ok" : "error",
    startedAt,
    res.ok ? undefined : `HTTP_${res.status}`
  );
  rememberSharpQuotaHeaders(res.headers);
  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    return { ok: false, status: res.status, message: formatSharpHttpError(res.status, bodyText) };
  }
  const payload = (await res.json()) as { data?: SharpOddsRow[] } | SharpOddsRow[];
  const rows = Array.isArray(payload) ? payload : payload.data ?? [];
  return {
    ok: true,
    items: mapSharpOddsRows(rows),
    derived: deriveSharpActionFromSharpRows(rows),
  };
}

type TtlCacheEntry<T> = {
  expires: number;
  value: T;
  inflight?: Promise<T>;
};

const lineMovesCache = new Map<
  string,
  TtlCacheEntry<{ items: LineMoveItem[]; sharpDerived?: SharpActionItem[] } & FeedMeta>
>();
const predictionMarketsCache = new Map<
  string,
  TtlCacheEntry<{ items: PredictionMarketItem[] } & FeedMeta>
>();

async function withTtlCache<T>(
  cache: Map<string, TtlCacheEntry<T>>,
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const hit = cache.get(key);
  const nowMs = Date.now();
  if (hit && hit.expires > nowMs && hit.value) {
    return hit.value;
  }
  if (hit?.inflight) return hit.inflight;

  const inflight = loader()
    .then((value) => {
      cache.set(key, { expires: Date.now() + ttlMs, value });
      return value;
    })
    .catch((err) => {
      cache.delete(key);
      throw err;
    });

  cache.set(key, {
    expires: 0,
    value: hit?.value as T,
    inflight,
  });
  return inflight;
}

type OddsOutcome = { name: string; price?: number; point?: number };

function formatOddsLine(outcomes: OddsOutcome[], home: string): string | undefined {
  const homeOut = outcomes.find((o) => o.name === home);
  const primary = homeOut ?? outcomes[0];
  if (!primary) return undefined;
  const short = primary.name.split(" ").pop() ?? primary.name;
  if (primary.point != null) {
    return `${short} ${primary.point > 0 ? "+" : ""}${primary.point}`;
  }
  if (primary.price != null) {
    const price = primary.price > 0 ? `+${primary.price}` : String(primary.price);
    return `${short} ${price}`;
  }
  return short;
}

function sportKeyPriority(sportKey: string): number {
  const key = sportKey.trim().toLowerCase();
  if (!key) return 2;
  if (PREFERRED_SPORT_KEYS.has(key)) return 0;
  // Other soccer stays secondary; MLS is the only soccer league promoted by default.
  return 2;
}

function isPreferredLine(item: LineMoveItem): boolean {
  return sportKeyPriority(item.sportKey ?? "") === 0;
}

function mapOddsGames(games: Array<Record<string, unknown>>): LineMoveItem[] {
  return games.map((game) => {
    const home = String(game.home_team ?? "Home");
    const away = String(game.away_team ?? "Away");
    const bookmakers = (game.bookmakers as Array<Record<string, unknown>>) ?? [];
    const preferredBook = bookmakers[0];
    const markets = (preferredBook?.markets as Array<Record<string, unknown>>) ?? [];
    const preferred =
      markets.find((m) => m.key === "spreads") ??
      markets.find((m) => m.key === "h2h") ??
      markets[0] ??
      {};
    const outcomes = (preferred.outcomes as OddsOutcome[]) ?? [];
    const currentLine = formatOddsLine(outcomes, home);
    const sportKey = String(game.sport_key ?? "");

    // Average American prices across books for consensus line map (derived sharp money).
    const priceBuckets = new Map<string, number[]>();
    for (const bm of bookmakers) {
      const mkts = (bm.markets as Array<Record<string, unknown>>) ?? [];
      const h2h = mkts.find((m) => m.key === "h2h") ?? mkts[0];
      const outs = ((h2h?.outcomes as OddsOutcome[]) ?? []);
      for (const o of outs) {
        if (o.price == null || !Number.isFinite(o.price)) continue;
        const list = priceBuckets.get(o.name) ?? [];
        list.push(o.price);
        priceBuckets.set(o.name, list);
      }
    }
    const consensusLine =
      priceBuckets.size > 0
        ? Object.fromEntries(
            [...priceBuckets.entries()].map(([name, prices]) => [
              name,
              prices.reduce((s, n) => s + n, 0) / prices.length,
            ])
          )
        : Object.fromEntries(outcomes.map((o) => [o.name, o.price]));

    return {
      matchup: `${away} @ ${home}`,
      sport: String(game.sport_title ?? "—"),
      sportKey,
      commenceTime: game.commence_time,
      openingLine: currentLine,
      currentLine,
      movement: "—",
      direction: "live",
      book: preferredBook?.title,
      line: consensusLine,
      timestamp: now(),
    };
  });
}

function mergeLineMoves(existing: LineMoveItem[], incoming: LineMoveItem[]): LineMoveItem[] {
  const seen = new Set(existing.map((i) => i.matchup.toLowerCase()));
  const merged = [...existing];
  for (const item of incoming) {
    const key = item.matchup.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

/** Prefer US majors; interleave sports; allow a small NPB/etc. tail when preferred coverage exists. */
function diversifyLineMoves(items: LineMoveItem[]): LineMoveItem[] {
  const preferred = items
    .filter(isPreferredLine)
    .sort((a, b) => sportKeyPriority(a.sportKey ?? "") - sportKeyPriority(b.sportKey ?? ""));
  const secondary = items.filter((i) => !isPreferredLine(i));

  if (preferred.length === 0) {
    // Nothing preferred live — still show whatever is available (e.g. NPB-only window).
    return secondary.slice(0, LINE_MOVE_LIMIT);
  }

  // Round-robin by sport so MLB/MLS/WNBA aren't buried under one summer board.
  const bySport = new Map<string, LineMoveItem[]>();
  for (const item of preferred) {
    const k = (item.sportKey || item.sport || "other").toLowerCase();
    const list = bySport.get(k);
    if (list) list.push(item);
    else bySport.set(k, [item]);
  }
  const interleaved: LineMoveItem[] = [];
  let progressed = true;
  while (progressed && interleaved.length < LINE_MOVE_LIMIT) {
    progressed = false;
    for (const list of bySport.values()) {
      if (!list.length || interleaved.length >= LINE_MOVE_LIMIT) continue;
      interleaved.push(list.shift()!);
      progressed = true;
    }
  }

  const secondaryCap = interleaved.length >= 3 ? SECONDARY_SPORT_CAP : Math.min(4, SECONDARY_SPORT_CAP + 2);
  return [...interleaved, ...secondary.slice(0, secondaryCap)].slice(0, LINE_MOVE_LIMIT);
}

function preferredCoverageCount(items: LineMoveItem[]): number {
  return items.filter(isPreferredLine).length;
}

function preferredSportVariety(items: LineMoveItem[]): number {
  return new Set(
    items.filter(isPreferredLine).map((i) => (i.sportKey || i.sport || "").toLowerCase()).filter(Boolean)
  ).size;
}

type OddsSportResult =
  | { ok: true; items: LineMoveItem[] }
  | { ok: false; status: number; message: string; fatal: boolean };

function formatOddsHttpError(status: number, bodyText: string): string {
  let detail = bodyText.trim();
  try {
    const parsed = JSON.parse(bodyText) as { message?: string; error_code?: string };
    if (parsed.message) detail = parsed.message;
    else if (parsed.error_code) detail = parsed.error_code;
  } catch {
    /* keep raw body */
  }
  if (status === 401) {
    return `The Odds API unauthorized (${detail || "HTTP 401"}) — check API key or usage credits.`;
  }
  if (status === 403) {
    return `The Odds API forbidden (${detail || "HTTP 403"}).`;
  }
  if (status === 429) {
    return `The Odds API rate limited (${detail || "HTTP 429"}) — try again shortly.`;
  }
  return `The Odds API error HTTP ${status}${detail ? `: ${detail}` : ""}.`;
}

async function fetchOddsForSport(sport: string, key: string): Promise<OddsSportResult> {
  const url = new URL(`https://api.the-odds-api.com/v4/sports/${sport}/odds`);
  url.searchParams.set("apiKey", key);
  url.searchParams.set("regions", "us");
  // Single market = 1 quota unit per call; spreads+h2h was burning 2× per sport in the fallback loop.
  url.searchParams.set("markets", "h2h");
  url.searchParams.set("oddsFormat", "american");
  const startedAt = Date.now();
  let res: Response;
  try {
    res = await fetch(url.toString(), { cache: "no-store" });
  } catch (error) {
    await recordProviderResult("the_odds_api", "error", startedAt, "NETWORK_ERROR", { sport });
    throw error;
  }
  await recordProviderResult(
    "the_odds_api",
    res.ok ? "ok" : "error",
    startedAt,
    res.ok ? undefined : `HTTP_${res.status}`,
    { sport }
  );
  rememberOddsQuotaHeaders(res.headers);
  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    const fatal = res.status === 401 || res.status === 403 || res.status === 429;
    return {
      ok: false,
      status: res.status,
      message: formatOddsHttpError(res.status, bodyText),
      fatal,
    };
  }
  const games = (await res.json()) as Array<Record<string, unknown>>;
  return { ok: true, items: mapOddsGames(Array.isArray(games) ? games : []) };
}

export async function fetchLineMoves(sport = ALL_SPORTS_KEY): Promise<LineMoveItem[]> {
  const result = await fetchLineMovesWithMeta(sport);
  return result.items;
}

function normalizeSportFilter(sport = ALL_SPORTS_KEY): string {
  const raw = sport.trim().toLowerCase();
  if (!raw || raw === "all" || raw === "upcoming" || raw === "default") return ALL_SPORTS_KEY;
  const aliases: Record<string, string> = {
    baseball: "baseball_mlb",
    mlb: "baseball_mlb",
    basketball: "basketball_nba",
    nba: "basketball_nba",
    wnba: "basketball_wnba",
    football: "americanfootball_nfl",
    nfl: "americanfootball_nfl",
    hockey: "icehockey_nhl",
    nhl: "icehockey_nhl",
    soccer: "soccer_usa_mls",
    mls: "soccer_usa_mls",
    mma: "mma_mixed_martial_arts",
    ufc: "mma_mixed_martial_arts",
    tennis: "tennis_atp",
  };
  return aliases[raw] ?? raw;
}

function oddsSportsForRequest(sport: string, requestedOnly = false): string[] {
  const requested = normalizeSportFilter(sport);
  if (requested === ALL_SPORTS_KEY) {
    return ODDS_SPORT_FALLBACKS.slice(0, ODDS_MAX_SPORTS_PER_REFRESH);
  }
  if (requestedOnly) return [requested];
  return [requested, ...ODDS_SPORT_FALLBACKS.filter((s) => s !== requested)].slice(
    0,
    ODDS_MAX_SPORTS_PER_REFRESH
  );
}

async function fetchLineMovesFromOddsApi(
  sport: string,
  key: string,
  updatedAt: string,
  sharpNote?: string,
  requestedOnly = false
): Promise<{ items: LineMoveItem[] } & FeedMeta> {
  // Requested sport first, or the full major-board list for the default All view.
  const sports = oddsSportsForRequest(sport, requestedOnly);
  const requestedAll = normalizeSportFilter(sport) === ALL_SPORTS_KEY;
  const seen = new Set<string>();
  const emptySports: string[] = [];
  const softErrors: string[] = [];
  let collected: LineMoveItem[] = [];
  const withSharpNote = (error?: string) => {
    const parts = [sharpNote, error].filter(Boolean);
    return parts.length ? parts.join(" ") : undefined;
  };

  try {
    for (const s of sports) {
      if (seen.has(s)) continue;
      seen.add(s);
      try {
        const result = await fetchOddsForSport(s, key);
        if (result.ok) {
          if (result.items.length) {
            collected = mergeLineMoves(collected, result.items);
            const diversified = diversifyLineMoves(collected);
            const preferredCount = preferredCoverageCount(diversified);
            const variety = preferredSportVariety(diversified);
            // Stop early once we have usable preferred coverage (quota-first).
            const enoughPreferred =
              preferredCount >= PREFERRED_COVERAGE_TARGET && variety >= (requestedAll ? 2 : 1);
            const enoughMixed =
              diversified.length >= 6 && preferredCount >= 2 && (!requestedAll || variety >= 2);
            if (enoughPreferred || enoughMixed) {
              return {
                items: diversified,
                source: "live",
                updatedAt,
                provider: "the_odds_api",
                error: withSharpNote(),
              };
            }
            continue;
          }
          emptySports.push(s);
          continue;
        }
        softErrors.push(`${s}: ${result.message}`);
        // Auth / quota / rate-limit: stop immediately — further calls waste credits and still fail.
        if (result.fatal) {
          if (collected.length) {
            return {
              items: diversifyLineMoves(collected),
              source: "live",
              updatedAt,
              provider: "the_odds_api",
              error: withSharpNote(result.message),
            };
          }
          return {
            items: demoFeedsAllowed() ? demoLineMoves() : [],
            source: "demo",
            updatedAt,
            error: withSharpNote(result.message),
          };
        }
      } catch (err) {
        softErrors.push(`${s}: ${err instanceof Error ? err.message : "failed"}`);
      }
    }
    if (collected.length) {
      return {
        items: diversifyLineMoves(collected),
        source: "live",
        updatedAt,
        provider: "the_odds_api",
        error: withSharpNote(),
      };
    }
    return {
      items: demoFeedsAllowed() ? demoLineMoves() : [],
      source: "demo",
      updatedAt,
      error: withSharpNote(
        softErrors[0] ||
          (emptySports.length
            ? `No live games from The Odds API (${emptySports.slice(0, 4).join(", ")}${emptySports.length > 4 ? "…" : ""}) — showing sample lines.`
            : "No live games from The Odds API — showing sample lines.")
      ),
    };
  } catch (err) {
    return {
      items: demoFeedsAllowed() ? demoLineMoves() : [],
      source: "demo",
      updatedAt,
      error: withSharpNote(
        err instanceof Error ? err.message : "Odds feed unavailable — showing sample lines."
      ),
    };
  }
}

async function fetchLineMovesUncached(
  sport: string
): Promise<{ items: LineMoveItem[]; sharpDerived?: SharpActionItem[] } & FeedMeta> {
  const updatedAt = now();
  const sharpKey = process.env.SHARP_API_KEY?.trim();
  const oddsKey = process.env.THE_ODDS_API_KEY?.trim();
  let sharpNote: string | undefined;

  // Primary: SharpAPI (request-rate limited; one board call).
  if (sharpKey) {
    try {
      const sharp = await fetchSharpLineMoves(sharpKey);
      if (sharp.ok && sharp.items.length) {
        return {
          items: diversifyLineMoves(sharp.items),
          sharpDerived: sharp.derived,
          source: "live",
          updatedAt,
          provider: "sharp_api",
        };
      }
      if (sharp.ok) {
        sharpNote = "SharpAPI returned no lines — falling back to The Odds API.";
      } else {
        sharpNote = `${sharp.message} Falling back to The Odds API.`;
      }
    } catch (err) {
      sharpNote = `SharpAPI unavailable (${err instanceof Error ? err.message : "error"}) — falling back to The Odds API.`;
    }
  }

  // Backup: The Odds API (cached + capped major-board fanout).
  if (oddsKey) {
    return fetchLineMovesFromOddsApi(sport, oddsKey, updatedAt, sharpNote);
  }

  if (sharpKey && sharpNote) {
    return {
      items: demoFeedsAllowed() ? demoLineMoves() : [],
      source: "demo",
      updatedAt,
      error: `${sharpNote} THE_ODDS_API_KEY not configured — showing sample lines.`,
    };
  }

  return {
    items: demoFeedsAllowed() ? demoLineMoves() : [],
    source: "demo",
    updatedAt,
    error:
      "SHARP_API_KEY and THE_ODDS_API_KEY not configured — showing sample lines.",
  };
}

/**
 * Shared board cache across callers (live-feed, briefing, line-moves)
 * previously each triggered a multi-sport stampede. One 10-minute board is enough.
 * Responses are filtered by the requested sport so NFL/NBA tabs don't show MLB.
 */
function matchesRequestedSport(item: LineMoveItem, sport: string): boolean {
  const requested = sport.trim().toLowerCase();
  if (!requested || requested === "upcoming" || requested === "all") return true;
  const key = (item.sportKey || "").toLowerCase();
  const label = (item.sport || "").toLowerCase();
  if (key === requested) return true;
  if (key.startsWith(`${requested}_`) || requested.startsWith(`${key}_`)) return true;

  // Family matches: americanfootball_nfl ↔ americanfootball_ncaaf when asked for americanfootball_*
  const family = requested.split("_")[0];
  if (family && key.startsWith(`${family}_`)) {
    // Exact league preference when the request includes a league suffix.
    if (requested.includes("_") && key !== requested) {
      // Still allow family if exact miss — e.g. nfl request with only ncaaf live.
      const reqLeague = requested.split("_").slice(1).join("_");
      const keyLeague = key.split("_").slice(1).join("_");
      if (reqLeague && keyLeague && reqLeague !== keyLeague) {
        // Prefer exact; caller decides whether to accept family-only boards.
        return false;
      }
    } else if (!requested.includes("_")) {
      return true;
    }
  }

  // Label shortcuts from UI / SharpAPI (MLB, NFL, NBA, …)
  const aliases: Record<string, string[]> = {
    baseball_mlb: ["mlb", "baseball"],
    basketball_nba: ["nba", "basketball"],
    basketball_wnba: ["wnba"],
    basketball_ncaab: ["ncaab", "cbb"],
    americanfootball_nfl: ["nfl", "football"],
    americanfootball_ncaaf: ["ncaaf", "cfb"],
    icehockey_nhl: ["nhl", "hockey"],
    soccer_usa_mls: ["mls", "soccer"],
    mma_mixed_martial_arts: ["mma", "ufc"],
  };
  const aliasList = aliases[requested] ?? [];
  if (aliasList.some((a) => label === a || key.includes(a))) return true;
  if (label && (requested.endsWith(`_${label}`) || requested === label)) return true;
  return false;
}

function filterBoardBySport(items: LineMoveItem[], sport: string): LineMoveItem[] {
  // Explicit leagues must stay exact: college football is not an NFL match,
  // and WNBA/NCAAB rows must not suppress the NBA fallback. Broad family
  // requests are already handled by matchesRequestedSport. The caller labels
  // any final mixed-board fallback instead of silently treating it as exact.
  return items.filter((i) => matchesRequestedSport(i, sport));
}

export async function fetchLineMovesWithMeta(
  sport = ALL_SPORTS_KEY
): Promise<{ items: LineMoveItem[]; sharpDerived?: SharpActionItem[] } & FeedMeta> {
  const requestedSport = normalizeSportFilter(sport);
  const board = await withTtlCache(lineMovesCache, "board", ODDS_CACHE_TTL_MS, () =>
    fetchLineMovesUncached(ALL_SPORTS_KEY)
  );
  const withCacheMeta = <T extends FeedMeta>(meta: T): T => ({
    ...meta,
    error: meta.error && !demoFeedsAllowed()
      ? meta.error.replace(/showing sample lines\./gi, "live lines unavailable.") : meta.error,
    cacheTtlMs: ODDS_CACHE_TTL_MS,
  });

  if (requestedSport === ALL_SPORTS_KEY) {
    return withCacheMeta({
      ...board,
      items: diversifyLineMoves(board.items),
    });
  }

  const filtered = filterBoardBySport(board.items, requestedSport);
  const oddsKey = process.env.THE_ODDS_API_KEY?.trim();

  // Selected sport is present but thin — top up that exact sport from Odds API.
  if (oddsKey && filtered.length < SELECTED_SPORT_MIN_LINES) {
    const sportKey = `sport:${requestedSport}`;
    const sportBoard = await withTtlCache(lineMovesCache, sportKey, ODDS_CACHE_TTL_MS, () =>
      fetchLineMovesFromOddsApi(
        requestedSport,
        oddsKey,
        now(),
        filtered.length
          ? board.error ?? "Selected sport was thin on Sharp board — querying The Odds API."
          : board.error ?? "Requested sport not on Sharp board — querying The Odds API.",
        true
      )
    );
    const liveOdds = sportBoard.source === "live" ? filterBoardBySport(sportBoard.items, requestedSport) : [];
    // A successful fallback must never promote sample primary rows to live.
    const primaryRows = board.source === "live" ? filtered : [];
    const primarySet = new Set(primaryRows);
    const merged = diversifyLineMoves(mergeLineMoves(primaryRows, liveOdds));
    if (merged.length) {
      const hasPrimary = merged.some(row => primarySet.has(row));
      const hasFallback = merged.some(row => !primarySet.has(row));
      const provider = hasPrimary && hasFallback && board.provider !== sportBoard.provider
        ? "mixed" as const : hasFallback ? sportBoard.provider : board.provider;
      // Preserve the oldest contributing retrieval time on genuinely mixed boards.
      const updatedAt = !hasPrimary || (hasFallback && Date.parse(sportBoard.updatedAt) < Date.parse(board.updatedAt))
        ? sportBoard.updatedAt : board.updatedAt;
      return withCacheMeta({
        ...board,
        source: "live",
        provider,
        updatedAt,
        items: merged,
        error: sportBoard.error ?? board.error,
        sharpDerived: board.sharpDerived?.filter((s) =>
          merged.some((f) => f.matchup.toLowerCase() === s.matchup.toLowerCase())
        ),
      });
    }
    if (!filtered.length && sportBoard.items.length) return withCacheMeta(sportBoard);
  }

  if (filtered.length > 0) {
    return withCacheMeta({
      ...board,
      items: diversifyLineMoves(filtered),
      sharpDerived: board.sharpDerived?.filter((s) =>
        filtered.some((f) => f.matchup.toLowerCase() === s.matchup.toLowerCase())
      ),
    });
  }

  // Last resort: return diversified mixed board with a clear note (better than empty).
  return withCacheMeta({
    ...board,
    items: diversifyLineMoves(board.items),
    error: board.error ?? (board.items.length
      ? `No live ${requestedSport} lines right now — showing mixed board.`
      : `Live ${requestedSport} lines unavailable.`),
  });
}

/** Legacy demo rows — kept for reference/tests only; never served to the Bets UI. */
export function demoSharpAction(): SharpActionItem[] {
  return [
    { matchup: "Chiefs @ Bills", publicPct: 78, moneyPct: 32, sharpSide: "Bills +4.5", signal: "reverse_line_move", confidence: "high" },
    { matchup: "Lakers @ Celtics", publicPct: 65, moneyPct: 71, sharpSide: "Celtics -4", signal: "aligned_sharp", confidence: "medium" },
    { matchup: "Dodgers @ Padres", publicPct: 82, moneyPct: 45, sharpSide: "Padres +1.5", signal: "fade_public", confidence: "high" },
  ];
}

export const SHARP_MONEY_UNAVAILABLE_MESSAGE =
  "Sharp money model unavailable — public vs sharp ticket splits need a dedicated consensus feed (or live odds via SHARP_API_KEY / THE_ODDS_API_KEY).";

export const SHARP_MONEY_DERIVED_NOTE =
  "Derived from moneyline consensus (soft books vs sharp books when available) — not true public/sharp ticket splits.";

export async function fetchSharpActionWithMeta(
  sport = ALL_SPORTS_KEY
): Promise<{ items: SharpActionItem[] } & FeedMeta> {
  const board = await fetchLineMovesWithMeta(sport);
  const fromSharpRows = board.sharpDerived?.length ? board.sharpDerived : [];
  const items =
    fromSharpRows.length > 0
      ? fromSharpRows
      : board.source === "live"
        ? deriveSharpActionFromLineMoves(board.items)
        : [];

  if (!items.length) {
    return {
      items: [],
      source: "demo",
      updatedAt: board.updatedAt ?? now(),
      error: board.error
        ? `${SHARP_MONEY_UNAVAILABLE_MESSAGE} (${board.error})`
        : SHARP_MONEY_UNAVAILABLE_MESSAGE,
    };
  }

  return {
    items,
    source: "live",
    updatedAt: board.updatedAt ?? now(),
    provider: fromSharpRows.length ? "sharp_api" : board.provider,
    derivedNote: SHARP_MONEY_DERIVED_NOTE,
  };
}

export async function fetchSharpAction(): Promise<SharpActionItem[]> {
  const result = await fetchSharpActionWithMeta();
  return result.items;
}

export function demoPredictionMarkets(): PredictionMarketItem[] {
  return [
    { market: "Fed rate cut in July 2026", platform: "Polymarket", yes: 0.62, no: 0.38, volume24h: "$2.1M", category: "economy", categoryLabel: "Economy & Fed", timestamp: now() },
    { market: "Ceasefire in Ukraine before Dec 2026?", platform: "Polymarket", yes: 0.34, no: 0.66, volume24h: "$890K", category: "geopolitics", categoryLabel: "Geopolitics & War", timestamp: now() },
    { market: "Taylor Swift announces engagement in 2026?", platform: "Polymarket", yes: 0.41, no: 0.59, volume24h: "$420K", category: "entertainment", categoryLabel: "Celebrity & Culture", timestamp: now() },
  ];
}

function categorizePolymarketTags(
  tags: Array<{ label?: string; slug?: string }> | undefined,
  title = ""
): {
  category: string;
  categoryLabel: string;
} {
  const blob = `${title} ${(tags ?? [])
    .map((t) => `${t.label ?? ""} ${t.slug ?? ""}`.toLowerCase())
    .join(" ")}`.toLowerCase();
  if (/war|geopolit|ukraine|israel|gaza|military|ceasefire/.test(blob)) {
    return { category: "geopolitics", categoryLabel: "Geopolitics & War" };
  }
  if (/politic|election|president|senate|trump|biden|macron|parliament/.test(blob)) {
    return { category: "politics", categoryLabel: "Politics & Elections" };
  }
  // Sports before entertainment — "sports|nba|nfl" used to mis-label as celebrity.
  if (/\bsports?\b|nba|nfl|mlb|nhl|soccer|football|tennis|ufc|mma|cricket|olympics/.test(blob)) {
    return { category: "sports", categoryLabel: "Sports & Predictions" };
  }
  if (/celebrity|culture|music|movie|tv|awards|oscar|grammy/.test(blob)) {
    return { category: "entertainment", categoryLabel: "Celebrity & Culture" };
  }
  if (/crypto|bitcoin|ethereum|btc|eth|solana|ipo|token/.test(blob)) {
    return { category: "crypto", categoryLabel: "Crypto Events" };
  }
  if (/fed|economy|rate|inflation|gdp|jobs|finance|business/.test(blob)) {
    return { category: "economy", categoryLabel: "Economy & Fed" };
  }
  if (/science|tech|ai|space|nasa/.test(blob)) {
    return { category: "science", categoryLabel: "Science & Tech" };
  }
  return { category: "politics", categoryLabel: "Politics & Elections" };
}

function isOpenChildMarket(m: Record<string, unknown>): boolean {
  return isOpenPrediction(m);
}

function pickOpenMarket(markets: Array<Record<string, unknown>>): Record<string, unknown> | null {
  const open = markets.filter(m=>isOpenChildMarket(m)&&binaryQuote(m)!==null);
  if (!open.length) return null;
  open.sort((a, b) => Number(b.volume24hr ?? 0) - Number(a.volume24hr ?? 0));
  return open[0] ?? null;
}

function formatUsdVolume(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${Math.round(n)}`;
}

export async function fetchPredictionMarkets(limit = 20): Promise<PredictionMarketItem[]> {
  const result = await fetchPredictionMarketsWithMeta(limit);
  return result.items;
}

async function fetchPredictionMarketsUncached(
  limit: number
): Promise<{ items: PredictionMarketItem[] } & FeedMeta> {
  const updatedAt = now();
  const allowDemo = demoFeedsAllowed();
  const unavailable = (reason: string): { items: PredictionMarketItem[] } & FeedMeta => ({
    items: allowDemo ? demoPredictionMarkets().slice(0,limit).map(row=>({...row,sourceType:"DEMO" as const,simulation:true})) : [],
    source: allowDemo ? "demo" : "unavailable", updatedAt, cacheTtlMs: POLYMARKET_CACHE_TTL_MS,
    error: allowDemo ? `${reason} — showing explicitly illustrative sample markets.` : `${reason}. Prediction market data is unavailable.`,
  });
  const startedAt = Date.now();
  try {
    const url = new URL("https://gamma-api.polymarket.com/events");
    url.searchParams.set("active", "true");
    url.searchParams.set("closed", "false");
    /* Over-fetch enough for a full top-volume slate; keep capped — Gamma payloads are large. */
    url.searchParams.set("limit", String(Math.min(Math.max(limit, 12), 24)));
    /* Gamma rejects volume_24hr (HTTP 422); field name is volume24hr. */
    url.searchParams.set("order", "volume24hr");
    url.searchParams.set("ascending", "false");
    // Free public Gamma API — no Odds API key and no THE_ODDS_API_KEY / Bitquery usage.
    // no-store: Next data cache rejects >2MB and stalls the serverless function.
    const res = await fetch(url.toString(), {
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });
    await recordProviderResult(
      "polymarket_gamma",
      res.ok ? "ok" : "error",
      startedAt,
      res.ok ? undefined : `HTTP_${res.status}`
    );
    if (!res.ok) {
      return unavailable(`Polymarket Gamma HTTP ${res.status}`);
    }
    const events = (await res.json()) as Array<Record<string, unknown>>;
    const items: PredictionMarketItem[] = [];
    for (const ev of events) {
      if (!ev || typeof ev !== "object" || Array.isArray(ev)) continue;
      if (!isOpenPrediction(ev)) continue;
      const markets = Array.isArray(ev.markets) ? ev.markets.filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === "object" && !Array.isArray(m)) : [];
      const m = pickOpenMarket(markets);
      if (!m) continue;
      const quote = binaryQuote(m);
      if (!quote) continue;
      const yes = quote.yes;
      const receivedAt = now();
      const vol = Number(m.volume24hr ?? ev.volume24hr ?? 0);
      const question = String(m.question ?? ev.title ?? "—");
      const cats = categorizePolymarketTags(
        ev.tags as Array<{ label?: string; slug?: string }>,
        question
      );
      items.push({
        market: question,
        platform: "Polymarket",
        yes,
        no: quote.no,
        outcomeReference: captureBinaryReference(ev,m,receivedAt) ?? undefined,
        sourceType: "LIVE", simulation: false,
        volume24h: formatUsdVolume(vol),
        category: cats.category,
        categoryLabel: cats.categoryLabel,
        slug: String(m.slug ?? ev.slug ?? ""),
        timestamp: receivedAt,
        endDate: typeof m.endDate === "string" ? m.endDate : typeof ev.endDate === "string" ? ev.endDate : undefined,
      });
      if (items.length >= limit) break;
    }
    if (!items.length) {
      return unavailable("No open unambiguous binary markets in feed");
    }
    return {
      items,
      source: "live",
      updatedAt,
      provider: "polymarket_gamma",
      cacheTtlMs: POLYMARKET_CACHE_TTL_MS,
    };
  } catch (err) {
    await recordProviderResult(
      "polymarket_gamma",
      err instanceof DOMException && err.name === "TimeoutError" ? "timeout" : "error",
      startedAt,
      err instanceof DOMException && err.name === "TimeoutError" ? "TIMEOUT" : "NETWORK_ERROR"
    );
    return unavailable("Polymarket request failed");
  }
}

/**
 * Gamma-first Predictions board — never calls SharpAPI, The Odds API, or Bitquery.
 * One shared slate cache (~15 min, tunable) — callers slice to their limit.
 */
export async function fetchPredictionMarketsWithMeta(
  limit = 20
): Promise<{ items: PredictionMarketItem[] } & FeedMeta> {
  const slate = await withTtlCache(
    predictionMarketsCache,
    `${POLYMARKET_SLATE_KEY}:${getDataMode()}`,
    POLYMARKET_CACHE_TTL_MS,
    () => fetchPredictionMarketsUncached(POLYMARKET_SLATE_LIMIT)
  );
  return {
    ...slate,
    items: slate.items.slice(0, Math.max(1, limit)),
    cacheTtlMs: POLYMARKET_CACHE_TTL_MS,
  };
}

export function demoCongressTrades() {
  const d = (daysAgo: number) => {
    const x = new Date();
    x.setUTCDate(x.getUTCDate() - daysAgo);
    return x.toISOString().slice(0, 10);
  };
  return [
    { politician: "Sen. Smith", symbol: "NVDA", transaction: "Purchase", amount: "$15,001 - $50,000", filedAt: d(3), date: d(5) },
    { politician: "Rep. Jones", symbol: "MSFT", transaction: "Sale", amount: "$1,001 - $15,000", filedAt: d(5), date: d(8) },
    { politician: "Sen. Warren", symbol: "AAPL", transaction: "Purchase", amount: "$50,001 - $100,000", filedAt: d(8), date: d(12) },
  ];
}

export async function fetchCongressTrades(limit = 10, dataMode:DataMode=getDataMode()) {
  if(!demoFeedsAllowed(dataMode))return [];
  return demoCongressTrades().slice(0, limit).map(row=>({...row,sourceType:"DEMO",simulation:true}));
}

export const PREDICTION_CATEGORIES = [
  { id: "geopolitics", label: "Geopolitics & War" },
  { id: "politics", label: "Politics & Elections" },
  { id: "entertainment", label: "Celebrity & Culture" },
  { id: "economy", label: "Economy & Fed" },
  { id: "science", label: "Science & Tech" },
  { id: "crypto", label: "Crypto Events" },
  { id: "sports", label: "Sports & Predictions" },
];

/* Keep Finnhub fan-out small — 10 parallel calls made activity panels feel stuck. */
const STOCK_SCAN_SYMBOLS = ["NVDA", "TSLA", "AAPL", "MSFT", "AMD"];

type InsiderRow = {
  name?: string;
  share?: number;
  change?: number;
  filingDate?: string;
  transactionDate?: string;
  transactionCode?: string;
  transactionPrice?: number;
};

async function fetchFinnhubInsider(symbol: string, apiKey: string) {
  const startedAt = Date.now();
  let res: Response | null;
  try {
    res = await withTimeout(
      fetch(
        `https://finnhub.io/api/v1/stock/insider-transactions?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(apiKey)}`,
        { next: { revalidate: 300 } }
      ),
      3000
    );
  } catch (error) {
    await recordProviderResult("finnhub", "error", startedAt, "NETWORK_ERROR", { symbol });
    throw error;
  }
  await recordProviderResult(
    "finnhub",
    res?.ok ? "ok" : res ? "error" : "timeout",
    startedAt,
    res?.ok ? undefined : res ? `HTTP_${res.status}` : "TIMEOUT",
    { symbol }
  );
  if (!res?.ok) return [];
  const data = (await res.json()) as { data?: InsiderRow[] };
  return data.data ?? [];
}

function mapOptionsToActivity(
  options: ReturnType<typeof scanUnusualOptions>,
  startId = 0
) {
  return options.map((o, i) => {
    const shares = Number(o.volume ?? 0);
    const price = Math.max(0.01, Math.round(Number(o.premium ?? 0) / Math.max(shares, 1)));
    const amountUsd = Number(o.premium ?? shares * price);
    const side = o.type === "put" || o.sentiment === "bearish" ? "sell" : "buy";
    return {
      id: `opt-${startId + i}`,
      symbol: o.symbol,
      actor: "Options block desk",
      actorType: "institutional",
      side,
      shares,
      amountUsd,
      price,
      timestamp: o.timestamp ?? now(),
      note: o.note ?? `${o.type?.toUpperCase()} flow · Vol/OI ${o.volOiRatio ?? "—"}x`,
    };
  });
}

function mapInsiderToActivity(rows: InsiderRow[], symbol: string, startId = 0) {
  return insiderActivity(rows,symbol,startId);
}

export async function fetchStockActivity(dataMode: DataMode = getDataMode()) {
  const finnhubKey = process.env.FINNHUB_API_KEY?.trim();
  /* G1: never seed PRODUCTION with demo options. Demo modes may include labeled samples. */
  const optionsRows = demoFeedsAllowed(dataMode)
    ? scanUnusualOptionsDemo()
    : scanUnusualOptionsLive().items;
  const items: Array<ReturnType<typeof mapOptionsToActivity>[number]|ReturnType<typeof mapInsiderToActivity>[number]> = [
    ...mapOptionsToActivity(optionsRows),
  ];

  if (finnhubKey) {
    const batches = await withTimeout(
      Promise.all(STOCK_SCAN_SYMBOLS.map((sym) => fetchFinnhubInsider(sym, finnhubKey))),
      3200
    );
    batches?.forEach((rows, idx) => {
      if (rows.length) {
        items.push(...mapInsiderToActivity(rows, STOCK_SCAN_SYMBOLS[idx]!, items.length));
      }
    });
  }

  return items
    .sort((a, b) => (Date.parse(b.timestamp)||0) - (Date.parse(a.timestamp)||0))
    .slice(0, 40);
}

function mapPennyMoverToActivity(
  movers: ReturnType<typeof scanPennyMovers>,
  startId = 0
) {
  return movers.map((m, i) => {
    const shares = Math.round(Number(m.volume ?? 0));
    const amountUsd = Math.round(shares * Number(m.price ?? 0));
    const side = m.sentiment === "bearish" ? "sell" : "buy";
    const actor =
      (m.volRatio ?? 0) >= 4
        ? "Aggressive retail flow"
        : (m.volRatio ?? 0) >= 2.5
          ? "Momentum desk"
          : "Microcap scanner";
    return {
      id: `penny-${startId + i}`,
      symbol: m.symbol,
      actor,
      actorType: "flow",
      side,
      shares,
      amountUsd,
      price: m.price,
      timestamp: m.timestamp ?? now(),
      note: m.note ?? `Vol ${m.volRatio ?? "—"}x avg · ${m.changePct ?? 0}%`,
    };
  });
}

export async function fetchPennyActivity() {
  return mapPennyMoverToActivity(scanPennyMovers());
}

export async function fetchCryptoActivity() {
  const whales = await fetchWhaleAlerts();
  return whales.slice(0, 40).map((w, i) => {
    const amountUsd = Number(w.amountUsd ?? 0);
    const price = Number((w as { price?: number }).price ?? 0) || undefined;
    const amountCrypto = price && price > 0 ? amountUsd / price : amountUsd / 50_000;
    const side = String(w.direction ?? "").includes("withdraw") ? "sell" : "buy";
    return {
      id: `whale-${i}`,
      symbol: String(w.asset ?? "—").toUpperCase(),
      side,
      price,
      amountUsd,
      amountCrypto,
      from: String(w.from ?? "unknown wallet"),
      to: String(w.to ?? "exchange"),
      venue: String(w.to ?? "exchange").includes("Binance")
        ? "Binance"
        : String(w.to ?? "").includes("Coinbase")
          ? "Coinbase"
          : "On-chain / CEX",
      timestamp: w.timestamp ?? now(),
      note: String(w.note ?? w.direction ?? "Whale flow"),
    };
  });
}
