# Today release and Radar follow-up

## Released #203 and #204

User authorized merging both PRs after checks passed. #203 merged checked head `8fab647c2f393ad79ed895be6348aa75a49b9613` into main as `f7336fa1ff17de6954719ad20333839fa2168dad`. After its remaining layout check passed, #204 was retargeted from the merged #203 branch to main and merged checked head `23b6b3107302fa97109e05803ce582d17082098f` as `806bbff99f0df9b270b53187105359d008375957`.

Existing Vercel project `motivefx-ai-site` deployed final main as `dpl_D1f6iJK2jzXAGvkpLxGNn56vppXh`. State: READY. Both `motivefxai.com` and `www.motivefxai.com` are assigned to this deployment.

Signed-in Chrome acceptance showed the new source/limitation guidance in Today and retained all 16 tracked positions. A transient account-session verification failure recovered through the existing Retry account control; Sign out returned and the authenticated Today view remained available. No saved records, positions or account settings were changed. Exact one-letter/normalized symbol matching is covered by controlled regressions; the owner's holdings were not edited to manufacture acceptance cases.

## Radar follow-up (not deployed)

The existing Radar mappers synthesized seven-point chart series from the current score, with a sinusoidal wobble. They also inferred a delta from direction when none was supplied and could call a score weakening or high risk solely because it was low.

The separate follow-up removes generated chart series and their renderer. Missing, non-finite or impossible point changes remain unknown. Supplied zero and small signed changes remain distinct. Rising/falling labels depend on the supplied comparison, while high risk requires an explicit reported risk flag. The lower-score legend says Lower signal; it does not imply temporal movement. Detail views omit an unavailable delta.

The UI now describes missing historical coverage directly. A supplied scalar delta is not proof of independently verified history; this change does not establish historical source coverage or calibration. No new history provider or data collection is introduced.

Validation: web TypeScript and production bundle pass; five Radar mapper regressions and the existing Home, priority, mission, evidence and saved-research tests pass together (45 total). Compiled Radar browser checks at 320/390/768/1440px cover all four themes, unknown versus zero, signed changes, explicit risk, absence of chart polylines and card/list parity.

The old open #111 adds marketing-page copy tests and does not repair these live Radar mappers. Its source and tests remain intact. The follow-up uses the existing data and dependencies. No notification/device tests, provider additions, billing, subscription, entitlement or store changes are included.
