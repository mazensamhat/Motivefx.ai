export type TabId = "home" | "stocks" | "crypto" | "betting" | "penny" | "predictions";

export interface LiveEvent {
  type: "stock" | "crypto" | "betting" | "penny" | "predictions";
  severity: "high" | "medium" | "low";
  message: string;
  timestamp?: string;
}

export interface UnusualOption {
  symbol: string;
  type: string;
  strike?: number;
  expiry?: string;
  volume?: number;
  openInterest?: number;
  premium?: number;
  sentiment: string;
  note?: string;
}

export interface CongressTrade {
  politician: string;
  symbol: string;
  transaction: string;
  amount: string;
  filedAt?: string;
}

export interface WhaleAlert {
  timestamp?: string;
  sourceType?: string;
  asset: string;
  amountUsd: number;
  from: string;
  to: string;
  direction: string;
  note?: string;
}

export interface PredictionMarket {
  market: string;
  platform: string;
  yes: number;
  no: number;
  volume24h: string;
  category?: string;
  categoryLabel?: string;
  slug?: string;
  timestamp?: string;
}

export interface FeedStatus {
  finnhub: boolean;
  coinstats: boolean;
  sharp_api?: boolean;
  the_odds_api: boolean;
  polymarket?: boolean;
  stripe: boolean;
}

export interface OddsQuotaStatus {
  remaining: number | null;
  used: number | null;
  configured?: boolean;
}

export interface SharpQuotaStatus {
  remaining: number | null;
  limit?: number | null;
  reset?: number | null;
  dataDelay?: number | null;
  configured?: boolean;
}

export interface HealthPayload {
  feeds?: FeedStatus & Record<string, boolean>;
  quota?: {
    sharp_api?: SharpQuotaStatus;
    the_odds_api?: OddsQuotaStatus;
  };
}

export interface LineMove {
  matchup: string;
  sport: string;
  openingLine?: string;
  currentLine?: string;
  movement?: string;
  direction?: string;
  book?: string;
  commenceTime?: string;
  timestamp?: string;
}

export interface SharpAction {
  matchup: string;
  publicPct: number;
  moneyPct: number;
  sharpSide: string;
  signal: string;
  confidence: string;
}

export interface PennyMover {
  symbol: string;
  price: number;
  changePct: number;
  volume: number;
  volRatio: number;
  sentiment: string;
  note?: string;
  timestamp?: string;
}

export interface StockActivity {
  id: string;
  symbol: string;
  actor: string;
  actorType: string;
  side: string;
  shares: number;
  amountUsd: number;
  price?: number;
  timestamp: string;
  note?: string;
}

export interface CryptoActivity {
  id: string;
  symbol: string;
  side: string;
  amountUsd: number;
  amountCrypto: number;
  from: string;
  to: string;
  venue: string;
  timestamp: string;
  note?: string;
}

export interface BetActivity {
  id: number;
  user_id: string;
  matchup: string;
  pick: string;
  odds: string;
  stake: number;
  status: string;
  created_at: string;
}

export interface Recommendation {
  symbol?: string;
  matchup?: string;
  action: string;
  confidence: number | null;
  headline: string;
  reasoning: string;
  signals: string[];
  /** Detailed score breakdown for Why? — preferred over raw signal tags. */
  reasons?: string[];
  riskLevel?: "low" | "medium" | "high" | "extreme";
}

export interface HomeOpportunity {
  scoreStatus?: "UNAVAILABLE";
  scoreReason?: string;
  priorityReasons?: string[];
  dataQuality?: {provider:string;observedAt:string|null;freshness:"fresh"|"stale"|"unknown";kind:"observed"|"derived";independentSources:number;confidence:number};
  rankingScore?: number;
  relevance?: string;
  conflictingEvidence?: string[];
  invalidatedBy?: string;
  id: string;
  module: string;
  symbol: string;
  title: string;
  /** Stance key from desk model (e.g. would_hold, sell). */
  stance?: string;
  confidence: number | null;
  expectedMove: string;
  riskLevel: string;
  stars: number | null;
  signals: string[];
  reasons: string[];
  /** Phase 2 Probability Engine */
  probability?: number;
  modelConfidence?: number;
  direction?: "up" | "down" | "neutral";
  beneficiaries?: string[];
  genomeThemes?: string[];
  deltaVsPrior?: number;
}

export interface SignalGraphNode {
  id: string;
  label: string;
  kind: string;
}

export interface SignalGraphEdge {
  from: string;
  to: string;
  relation: string;
  weight: number;
}

export interface SignalGraphPayload {
  nodes: SignalGraphNode[];
  edges: SignalGraphEdge[];
  activeNodeId: string;
  generatedAt: string;
}

export interface ProbabilityView {
  id: string;
  theme: string;
  direction: "up" | "down" | "neutral";
  probability: number;
  confidence: number;
  timing?: string;
  beneficiaries: string[];
  supportingFactors: string[];
  alternatives: string[];
  analogues?: string[];
  relatedSymbols: string[];
  module?: string;
  deltaVsPrior?: number;
  calibrationNote?: string;
}

export interface ConsensusBreak {
  id: string;
  claim: string;
  breakReason: string;
  divergenceScore: number;
  relatedSymbols: string[];
  module?: string;
  priorScore?: number;
  deltaVsPrior?: number;
  resolvedHint?: string;
}

export interface FutureScenarioBranch {
  id: string;
  label: string;
  probability: number | null;
  effects: string[];
  invalidators?: string[];
}

export interface FutureScenarios {
  seedEvent: string;
  horizon: string;
  branches: FutureScenarioBranch[];
  disclaimer: string;
  generatedAt: string;
  pathCount?: number;
  ensembleNote?: string;
}

export interface MarketGenome {
  symbol: string;
  module: string;
  traits: Array<{ key: string; value: string | number; source?: string }>;
  relatedThemes: string[];
  relatedNodes: string[];
  provider?: string;
  observedAt?: string | null;
  coverageNote?: string;
  updatedAt: string;
}

export interface HomeBriefing {
  researchMissions?: import("../../packages/shared/src/research-missions").ResearchMission[];
  researchMissionsStatus?: "available"|"unavailable"|"anonymous";
  marketData?: {collectedAt:string;ageSeconds:number;coverage:Array<{module:string;available:boolean}>;qualityNote:string};
  greeting: string;
  greetingName?: string | null;
  briefingPeriod?: "morning" | "afternoon" | "evening";
  briefingKicker?: string;
  tagline: string;
  motivfxScore: number;
  stars: number;
  marketConfidence: string;
  opportunityCount: number;
  highRiskAlerts: number;
  portfolioDelta?: number | null;
  biggestRisk: string;
  biggestOpportunity: string;
  topAiTip: string;
  moduleSummaries: Array<{ module: string; label: string; count: number | null; tab: string; newSignals?: number | null }>;
  opportunities: HomeOpportunity[];
  personalized?: HomePersonalized;
  sentiment: { reddit: string; x: string; news: string };
  breakingNewsCount: number;
  generatedAt: string;
  scenarioDisclaimer?: string;
  compareLens?: CompareLensItem[];
  audioBriefingScript?: string;
  moduleStories?: Record<string, string>;
  alertUnreadCount?: number;
  /** True when API returned a warmup/fallback payload. */
  degraded?: boolean;
  /** Phase 2 engines */
  signalGraph?: SignalGraphPayload;
  probabilityViews?: ProbabilityView[];
  consensusBreaks?: ConsensusBreak[];
  futureScenarios?: FutureScenarios;
  marketGenomes?: MarketGenome[];
  /** Phase 3 predictive */
  consensusHistory?: Array<{ at: string; avgDivergence: number; topId: string; topScore: number }>;
  themeSuggestions?: Array<{
    id: string;
    theme: string;
    probability: number;
    confidence: number;
    reason: string;
    beneficiaries: string[];
  }>;
  themeWatchlist?: Array<{
    id: string;
    theme: string;
    source: "user" | "suggested";
    probability?: number;
    confidence?: number;
    deltaVsPrior?: number;
    addedAt: string;
  }>;
  alertRules?: Array<{
    id: string;
    kind: "probability_above" | "divergence_above" | "genome_risk";
    threshold: number;
    themeId?: string;
    enabled: boolean;
    label?: string;
  }>;
  watchAgents?: Array<{
    id: string;
    label: string;
    metric: "motive_signal" | "signal_change" | "evidence_confidence" | "divergence";
    operator: "above" | "below" | "changes_by";
    threshold: number;
    targetType: "any" | "symbol" | "theme" | "module";
    target?: string;
    windowHours: number;
    enabled: boolean;
    createdAt: string;
    delivery: "intel_alert";
  }>;
}

export interface IntelAlert {
  id: string;
  module?: string | null;
  symbol?: string | null;
  title: string;
  body?: string | null;
  confidence?: number | null;
  seen: boolean;
  createdAt: string;
}

export interface HomePersonalized {
  savedDataStatus?: "available" | "anonymous" | "unavailable";
  holdingsCount: number | null;
  watchlistCount: number | null;
  radarSignalCount: number | null;
  coverageLine?: string | null;
  intelNote?: string;
  simRecord?: string | null;
  radarHits?: Array<{ id: string; symbol: string; title: string; module: string; confidence: number }>;
}

export interface WatchlistItem {
  module: string;
  symbol: string;
  createdAt: string;
}

export interface CompareLensItem {
  id: string;
  symbol: string;
  module: string;
  title: string;
  currentConfidence: number;
  priorConfidence: number;
  deltaLabel: string;
  context: string;
}

export interface IntelJournalEntry {
  id: number;
  module?: string | null;
  symbol?: string | null;
  signalTitle?: string | null;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeepScan {
  title: string;
  subject: string;
  headline: string;
  body: string;
  conclusion: string;
  verdict: "bullish" | "bearish" | "neutral";
  confidence: number;
  action: string;
}

export interface AdvisorResult {
  summary: string;
  recommendations: Recommendation[];
  picks?: Recommendation[];
  ai_narrative?: string;
  deep_scans?: DeepScan[];
  portfolio_value?: number;
  news?: NewsItem[];
}

export interface NewsItem {
  id: string;
  headline: string;
  summary: string;
  source: string;
  category: string;
  impact: string;
  tags?: string[];
  timestamp: string;
  relevanceScore: number;
  relevanceReason: string;
  affectsYou: boolean;
}
