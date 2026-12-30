import type { FutureSimResult, ScenarioBranch } from "./types";

const DISCLAIMER = "Educational, unweighted hypotheses only. Source links require verification; these are not forecasts, probabilities, price targets, or financial advice.";
const HORIZON_PRESETS = ["7 days", "30 days", "30–90 days", "6–12 months"] as const;
const text = (value: unknown, limit: number) => typeof value === "string" ? value.trim().slice(0, limit) : "";

/** Deterministic planning templates. No model sampling or likelihood estimation. */
export function simulateFuture(opts: {
  seedEvent?: string;
  horizon?: string;
  connectedEffects?: string[];
  topSymbols?: string[];
  // Legacy request fields remain accepted, but cannot establish weights or paths.
  baseProbability?: number;
  pathCount?: number;
  aggressiveness?: "conservative" | "base" | "aggressive";
}): FutureSimResult {
  const symbol = Array.isArray(opts.topSymbols) ? text(opts.topSymbols[0], 200) : "";
  const seed = text(opts.seedEvent, 600) || (symbol ? `What would change the evidence for ${symbol}?` : "What would change the available market evidence?");
  const horizon = text(opts.horizon, 80) || "30–90 days";
  const effects = Array.isArray(opts.connectedEffects) ? opts.connectedEffects.map(value => text(value, 120)).filter(Boolean).slice(0, 5) : [];
  const reference = effects.length
    ? `Reference topics to investigate: ${effects.join(", ")}. Graph links alone do not establish exposure or causation.`
    : "Identify direct exposures from source observations; no affected sectors are established by this template.";
  const branches: ScenarioBranch[] = [
    {
      id: "base", label: "Gradual development", probability: null,
      effects: [
        `If the seed develops gradually over ${horizon}, compare dated observations for a sequence of changes.`,
        reference,
        symbol ? `Review the source evidence for ${symbol}; no automatic monitoring rule is created.` : "Keep the seed and its source observations together for review.",
      ],
      invalidators: ["Sources do not substantiate the seed event.", "Observed changes do not support the proposed exposure link."],
    },
    {
      id: "accelerate", label: "Acceleration", probability: null,
      effects: [
        `If the seed intensifies within ${horizon}, look for independent evidence of faster transmission.`,
        reference,
        "Check the timing of observations before attributing changes to the same cause.",
      ],
      invalidators: ["Independent observations do not confirm acceleration.", "A different cause better explains the observed change."],
    },
    {
      id: "fade", label: "Fade or reversal", probability: null,
      effects: [
        `If support for the seed fades over ${horizon}, reassess the hypothesis against newer sources.`,
        "Separate missing updates from evidence that the underlying event has reversed.",
        "Record what would restore or invalidate the hypothesis; this planner does not change watches or alerts.",
      ],
      invalidators: ["Fresh independent observations continue to support the seed.", "The apparent reversal is explained by stale or incomplete coverage."],
    },
  ];
  return {
    seedEvent: seed, horizon, branches, disclaimer: DISCLAIMER,
    generatedAt: new Date().toISOString(),
    ensembleNote: "Three unweighted hypothesis templates. No probabilities or simulated paths are estimated.",
  };
}
export const SIM_HORIZON_PRESETS = [...HORIZON_PRESETS];
