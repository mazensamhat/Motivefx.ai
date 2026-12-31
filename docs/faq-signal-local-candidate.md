# FAQ consistency correction

The shared Motive Signal answer now describes agreement among available research factors and explicitly separates that score from confidence, outcome probability and buy/sell recommendations. Homepage accordion, FAQ hub/permalink and FAQ JSON-LD consume the same shared answer. The methodology already distinguishes confluence from model confidence and calibrated probability.

Four local tests verify the shared answer/permalink, compiled React homepage and full FAQ accordion rendering, actual JSON-LD generation/rendering and methodology wording. Other FAQ answers, model weights, evidence confidence, pricing, providers, terminal gating and user data are unchanged.

Separately flagged: `apps/site/src/components/marketing/hero.tsx` says “Evidence with every view.” That universal wording may imply complete upstream lineage even where only recorded model evidence exists. Keep it under review for precise qualification; this narrow candidate does not change the hero or claim that all provenance gaps are resolved.

Originally prepared and verified locally; subsequently authorized for merge and deployment by Mazen. The regression suite runs in the existing marketing-validation job, with no new workflow/job or paid resources. Production release/acceptance is recorded separately after it is observed.

Served-page verification used the actual local Next homepage at `http://127.0.0.1:3041/`: HTTP200, corrected shared answer present and obsolete confidence-score wording absent. In Chrome's separate local-origin view, opening the homepage Motive Signal FAQ displayed the exact corrected answer; its rendered FAQ JSON-LD matched. Navigation to `/faq` and opening the same question also displayed that answer. The local page did not use production credentials or customer data. The server was stopped after checks. Four local regression tests passed.
