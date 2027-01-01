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
