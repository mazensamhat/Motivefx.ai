import type { ConsensusBreak, ConsensusHistoryPoint } from "./types";

type FeedOpp = {
  id?: string;
  module?: string;
  symbol?: string;
  title?: string;
  confidence?: number;
  signals?: string[];
  reasons?: string[];
  riskLevel?: string;
};

type Sentiment = { reddit?: string; x?: string; news?: string };

/** The current inputs contain desk scores and aggregate sentiment labels, but no
 * sourced narrative observations or comparable independent measurements.
 * They cannot establish a consensus break, or a historical divergence score. */
export function detectConsensusBreaks(
  _opportunities: FeedOpp[],
  _sentiment: Sentiment,
  _marketConfidenceLabel: string
): ConsensusBreak[] {
  return [];
}

/** No verified comparison series is collected by the current input contract. */
export function getConsensusHistory(): ConsensusHistoryPoint[] {
  return [];
}
