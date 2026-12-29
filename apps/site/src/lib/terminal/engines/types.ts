/** Shared Phase 2/3 intelligence engine types — monitor-only, not advice. */

export type GraphNodeKind = "macro" | "sector" | "asset" | "theme";

export interface GraphNode {
  id: string;
  label: string;
  kind: GraphNodeKind;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: string;
  weight: number;
  evidenceIds?: string[];
}

export interface SignalGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  activeNodeId: string;
  generatedAt: string;
}

export type Direction = "up" | "down" | "neutral";

export interface ProbabilityFactor {
  key: string;
  label: string;
  score: number;
  weight: number;
}

export interface ProbabilityView {
  id: string;
  theme: string;
  direction: Direction;
  /** Legacy field name retained for API compatibility. This is a Motive Signal score, not a calibrated probability. */
  probability: number;
  /** Explicit Motive Signal score (0–100). Prefer this in new UI/API code. */
  motiveSignal?: number;
  /** Evidence/model quality (0–100), not outcome likelihood. */
  confidence: number;
  /** Calibrated outcome probability only when backed by sufficient resolved outcomes. */
  forecastProbability?: number;
  /** Why forecastProbability is absent or how it was calibrated. */
  forecastStatus?: "UNAVAILABLE" | "INSUFFICIENT_OUTCOMES" | "CALIBRATED";
  timing?: string;
  beneficiaries: string[];
  supportingFactors: string[];
  alternatives: string[];
  analogues?: string[];
  relatedSymbols: string[];
  module?: string;
  /** Phase 3 multi-factor breakdown */
  factors?: ProbabilityFactor[];
  calibrationNote?: string;
  priorProbability?: number;
  deltaVsPrior?: number;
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

export interface ConsensusHistoryPoint {
  at: string;
  avgDivergence: number;
  topId: string;
  topScore: number;
}

export interface ScenarioBranch {
  id: string;
  label: string;
  probability: number | null;
  effects: string[];
  invalidators?: string[];
}

export interface FutureSimResult {
  seedEvent: string;
  horizon: string;
  branches: ScenarioBranch[];
  disclaimer: string;
  generatedAt: string;
  pathCount?: number;
  ensembleNote?: string;
}

export interface GenomeTrait {
  key: string;
  value: string | number;
  source?: string;
}

export interface MarketGenome {
  symbol: string;
  module: string;
  traits: GenomeTrait[];
  relatedThemes: string[];
  relatedNodes: string[];
  provider?: string;
  observedAt?: string | null;
  coverageNote?: string;
  updatedAt: string;
}

export type AlertRuleKind = "probability_above" | "divergence_above" | "genome_risk";

export interface SignalAlertRule {
  id: string;
  kind: AlertRuleKind;
  threshold: number;
  themeId?: string;
  enabled: boolean;
  label?: string;
}

export type WatchAgentMetric = "motive_signal" | "signal_change" | "evidence_confidence" | "divergence";
export type WatchAgentOperator = "above" | "below" | "changes_by";
export type WatchAgentTargetType = "any" | "symbol" | "theme" | "module";

export interface WatchAgentRule {
  id: string;
  label: string;
  metric: WatchAgentMetric;
  operator: WatchAgentOperator;
  threshold: number;
  targetType: WatchAgentTargetType;
  target?: string;
  windowHours: number;
  enabled: boolean;
  createdAt: string;
  delivery: "intel_alert";
}

export interface ThemeWatchItem {
  id: string;
  theme: string;
  source: "user" | "suggested";
  probability?: number;
  addedAt: string;
}

export interface PortfolioBook {
  id: string;
  name: string;
  holdings: Array<{
    symbol: string;
    shares?: number;
    amount?: number;
    avg_cost?: number;
  }>;
  updatedAt: string;
}

export interface ModulePortfolioBooks {
  activeId: string;
  books: PortfolioBook[];
}

export type PortfolioBooksState = Partial<
  Record<"trades" | "crypto" | "penny", ModulePortfolioBooks>
>;

export interface IntelPrefs {
  researchMissions?: import("../../../../../../packages/shared/src/research-missions").ResearchMission[];
  themeWatchlist: ThemeWatchItem[];
  alertRules: SignalAlertRule[];
  /** User-authored multi-condition monitoring rules. */
  watchAgents?: WatchAgentRule[];
  /** Ultra+ named ledgers per market module (synced with active UserPortfolio). */
  portfolioBooks?: PortfolioBooksState;
}

export interface ThemeSuggestion {
  id: string;
  theme: string;
  probability: number;
  confidence: number;
  reason: string;
  beneficiaries: string[];
}

export interface Phase2IntelBundle {
  signalGraph: SignalGraph;
  probabilityViews: ProbabilityView[];
  consensusBreaks: ConsensusBreak[];
  consensusHistory?: ConsensusHistoryPoint[];
  futureScenarios: FutureSimResult;
  marketGenomes: MarketGenome[];
  themeSuggestions?: ThemeSuggestion[];
}
