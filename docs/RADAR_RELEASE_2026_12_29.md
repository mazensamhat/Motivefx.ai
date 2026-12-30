# Radar history release and confidence follow-up

## Released #208

User authorized merging and deploying #208 after its checks passed. Checked head `cc7e6a81139c6c12db698402777cc046e58d7ea5` merged as main `40ab0506a377ea9f369c3eddee98963b68781d9d`.

The existing Vercel project `motivefx-ai-site` deployed that commit as `dpl_47KD1xoSV9caQXg9Pz6FBqeXh9eQ`, READY, with both `motivefxai.com` and `www.motivefxai.com` assigned. The signed-in `/terminal/#opportunity-radar` entry point opened correctly. Actual live cards displayed supplied zero changes as Score unchanged and missing comparisons as Change unavailable. No synthetic history polylines remained. List view showed seven rows with the same change/risk labels. No account, research or agent settings were edited.

## Pending confidence follow-up

Radar previously substituted its signal strength for missing confidence, presented the result as a percentage, and included those substituted values in Highest Confidence. The legacy detail builder could repeat the same fallback through its generic attention badge.

The separate follow-up accepts only finite, in-range confidence values from the supplied source-quality or model-confidence fields. Source-quality confidence takes precedence when present; a malformed non-null source-quality value remains unavailable. Explicit zero is retained. Signal strength never fills the missing value. Theme cards validate their supplied confidence separately.

Cards and the highest-reported summary use /100 and show Unavailable when appropriate. Detail context preserves the reported value and explains that it is not a forecast probability. Theme/Radar detail builders no longer expose that assessment through the generic desk-attention badge or fall back to the attention score. Underlying model/source values and saved data are not changed. These reported assessments do not establish independent verification or calibrated probability.

Validation: web TypeScript and production bundle passed; 91 focused Radar, Home, priority, evidence, mission, saved-research and Home-action regressions passed together. Five confidence browser scenarios cover all four themes at 320/390/768/1440px plus an all-missing case. Four existing Radar change/history browser scenarios also pass.

The confidence follow-up is not deployed. Its acceptance uses isolated compiled fixtures; live confidence acceptance must follow a separate reviewed deployment. No new dependencies, providers, paid services, billing, subscriptions, entitlements, migrations, notification tests or device tests were added or changed.
