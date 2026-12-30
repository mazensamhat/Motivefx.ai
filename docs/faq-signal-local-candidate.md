# Local-only FAQ consistency candidate

The shared Motive Signal answer now describes agreement among available research factors and explicitly separates that score from confidence, outcome probability and buy/sell recommendations. Homepage accordion, FAQ hub/permalink and FAQ JSON-LD consume the same shared answer. The methodology already distinguishes confluence from model confidence and calibrated probability.

Four local tests verify the shared answer/permalink, compiled React homepage and full FAQ accordion rendering, actual JSON-LD generation/rendering and methodology wording. Other FAQ answers, model weights, evidence confidence, pricing, providers, terminal gating and user data are unchanged.

Separately flagged: `apps/site/src/components/marketing/hero.tsx` says “Evidence with every view.” That universal wording may imply complete upstream lineage even where only recorded model evidence exists. Keep it under review for precise qualification; this narrow candidate does not change the hero or claim that all provenance gaps are resolved.

No push, paid CI, production deployment or public release for this candidate. Rendered component validation is local; complete served-page/browser acceptance is not claimed here.
