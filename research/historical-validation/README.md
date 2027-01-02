# Historical validation tools

These standard-library Python tools are an **offline research workspace**, not a production scoring model or a way to backfill original historical Motive Signals. They never write to the application database or contact authenticated or paid APIs. Run only explicitly; there is no scheduled collection.

Before collecting, freeze `experiment-plan.json` with candidate rules, universe, target, horizon, validation/test periods and selection rule. The collector records its SHA-256 and the checksum and URL of each response. The evaluator refuses a changed plan or changed source bytes. It selects a candidate using validation data only and examines the test period afterward. Once a test is inspected it cannot become an untouched test for later tuning.

## Run

From the repository root:

```
python -m unittest discover -s research/historical-validation -p test_research.py
python research/historical-validation/download_history.py
python research/historical-validation/research.py
```

The collector makes a finite set of public requests, at most one per second, caps response size, uses 15-second timeouts, caches responses, and preserves request failures as missing history. There are no account credentials or paid API keys. No package installation is needed.

Features use completed daily bars only. Continuous-history requirements reject gaps instead of filling them. Sampling occurs on a common 30-day calendar grid for a 30-day target. Train/validation labels must finish strictly before the next split. Stablecoins are reported separately. Results include per-asset and macro accuracy, all fixed-direction baselines, and a paired decision-date bootstrap that preserves contemporaneous asset dependence. Residual regime dependence and survivorship bias remain. These are research diagnostics, not an accuracy guarantee or executable-price backtest.

The price-only candidate cannot reconstruct the historical desk, narrative, source-quality or risk factors of the production engine. It does not change proprietary weights. A candidate that fails the baseline comparison must not be promoted. Even a passing experiment requires source rights, genuine as-of evidence and new prospective/shadow validation before customer use.

## Source restrictions

[Coinbase public candle documentation](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles) describes missing bars and bounded requests. [Coinbase market-data terms](https://www.coinbase.com/legal/market_data) permit organizational research but restrict outside distribution and customer-facing derived works. Keep downloaded data, derived results and any source-dependent model internal. They are ignored by Git. Do not connect this collector to the customer terminal or publish its results as licensed customer data.

`download_ecb.py` separately imports three official daily reference-rate series for EUR/USD, EUR/GBP and EUR/JPY, retaining source keys, units, dates, checksums and missing/nonfinal exclusions. [ECB reuse conditions](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html) require attribution, accurate reproduction, disclosure of modifications and notice that the data is available free. Reference rates are not executable quotes. Original publication latency and unrevised historical vintages are not established. Do not claim strict historical as-of reconstruction from a reference date alone.

On Windows, if Python cannot verify the ECB issuer chain, use the system TLS trust store through PowerShell to download each exact manifest URL to `ecb-history/{USD,GBP,JPY}-per-EUR.csv`, then rerun the parser. Keep certificate verification enabled. Do not substitute a stale static export or accept missing values as zero. No ECB data or new prices are inserted into production automatically.

Device and notification tests are outside this work.

## Reliable labels and a genuinely future test

`build_labels.py --source <existing-audit> --output <private-output> --fetch-secondary` creates separate reference-return labels and checks exact USD crypto pairs against Kraken's free public daily candles. It never rewrites SignalOutcome or settles an ambiguous sports/event claim. Primary-only, corroborated and disputed labels remain distinct. Both venue endpoints must agree within 2% and produce the same +/-1% return class for corroboration. Daily labels overlap; row counts are not independent sample counts. ECB reference labels retain their date-only availability limitation and remain separate from crypto and original model claims.

`train_forward.py` uses already-installed NumPy/scikit-learn locally, with no package installation or third-party model. It fits scaling only on each purged training prefix, compares bounded linear and shallow forest hypotheses on chronological development folds, and exports a JSON-only model. All history through 2026 is consumed development data; a development result is never a fresh-test accuracy result. Training artifacts are private source-derived research and must remain outside Git/customer distribution. Pure standard-library inference is checked against the installed trainer.

The registered protocol is in `forward_protocol.json`: decision collection January 3–April 2, 2027 UTC, 30-day targets, metrics withheld until May 4. Stablecoin controls are separate. The model remains a hypothesis, including when it fails development baselines. There is no live-score promotion path.

Operator entry points:

```
python freeze_forward.py --model <private-model.json> --root <new-private-run>
python <new-private-run>/forward.py --root <new-private-run> --status
python <new-private-run>/forward.py --root <new-private-run> --probe
python <new-private-run>/forward.py --root <new-private-run>
python <new-private-run>/forward.py --root <new-private-run> --report
```

Freeze only after testing, before the decision window opens. A run is never overwritten. Frozen model, protocol and inference-source hashes must match on every invocation. Forecasts and source bundles are published atomically without replacement; labels are separate, checksummed records. Only actually observed same-UTC-date inputs can produce a forecast. A missed forecast date cannot be reconstructed later and called fresh. Incomplete candles never become complete merely because a cached response aged. The collector uses at most two bounded batches per day and records errors/missing data explicitly; it has no credentials or application database access.

The optional `register_forward.ps1` installs a named, limited **current-user** Windows task using an existing `pythonw.exe`. It checks eligibility hourly, does not wake the machine, stores no password and does not alter machine execution policy. Before the test starts it makes no data requests. The host must be running and the user logged in; missed days stay missing. Existing tasks are not overwritten by this installer. Status and Task Scheduler's result must be checked after installation. No always-on cloud availability is implied or purchased.

`--probe` checks one real primary/secondary source pair without creating a forecast. `--report` does not read test labels before the release date. This is workflow separation, not encrypted storage or a security boundary against the machine owner. Do not inspect withheld labels to tune this candidate. Any later candidate needs a separately frozen, future experiment.

Final diagnostics show capture/label coverage, missing and disputed labels, all-primary and corroborated-only accuracy, per-asset and balanced-class accuracy, all fixed-direction baselines and the frozen training-majority baseline. They do not count abstention/missing data as correct. A 90-day period has too few independent 30-day blocks for a reliable independent confidence interval; calibrated probability and production readiness remain false.
