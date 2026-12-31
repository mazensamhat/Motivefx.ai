import { useEffect, useState } from "react";
import { Activity, Landmark, Check, Plus } from "lucide-react";
import { useApi } from "../hooks/useApi";
import { useAutoAnalyze } from "../hooks/useAutoAnalyze";
import { useModules } from "../hooks/useModules";
import { FeatureGate } from "./FeatureGate";
import type { CongressTrade, UnusualOption } from "../types";
import { AiAdvisor } from "./AiAdvisor";
import { DeepScanModal } from "./DeepScanModal";
import { ModuleIntelStrip } from "./ModuleIntelStrip";
import { PortfolioOverview } from "./PortfolioOverview";
import { calcWinRate } from "../utils/winRate";
import { PortfolioPanel } from "./PortfolioPanel";
import { NewsPanel } from "./NewsPanel";
import { VirtualizedScoopList } from "./VirtualizedScoopList";
import { StockActivityPanel } from "./StockActivityPanel";
import { ModuleItemCard } from "./ModuleItemCard";
import { useAssetDeepDive } from "../hooks/useAssetDeepDive";
import { apiGet, apiPost, getUserId } from "../lib/api";
import { useAuth } from "../hooks/useAuth";

export function TabStocks() {
  const { openDeepDive } = useAssetDeepDive();
  const { isAuthenticated, user, openAuth } = useAuth();
  const [savingSymbol, setSavingSymbol] = useState<string | null>(null);
  const [savedSymbols, setSavedSymbols] = useState<Set<string>>(new Set());
  const [portfolioActionError, setPortfolioActionError] = useState<string | null>(null);
  const { hasModule, hasFeature, loading: modulesLoading } = useModules();
  const enabled = !modulesLoading && hasModule("trades");
  const options = useApi<{ items: UnusualOption[] }>(
    enabled ? "/stocks/unusual-options" : "",
    30_000
  );
  const congress = useApi<{ items: CongressTrade[];notice?:string;coverage?:string }>(
    enabled ? "/stocks/congress-trades" : "",
    30_000
  );
  const { result, loading, analyzeError, deepScan, analyze, applyResult, dismissScan } = useAutoAnalyze("trades", enabled);
  const [holdingsCount, setHoldingsCount] = useState(0);

  async function addSymbol(symbol: string) {
    if (!isAuthenticated) { openAuth("login"); return; }
    const key = symbol.toUpperCase();
    setSavingSymbol(key);
    setPortfolioActionError(null);
    try {
      const res = await apiPost<{ count: number }>("/terminal/portfolio/add", { user_id: user?.userId ?? getUserId(), kind: "trades", symbol: key });
      setSavedSymbols((prev) => new Set(prev).add(key));
      setHoldingsCount(res.count);
      window.dispatchEvent(new Event("motivefx:briefing-refresh"));
      window.dispatchEvent(new CustomEvent("motivefx:portfolio-changed", { detail: { kind: "trades" } }));
    } catch (e) {
      setPortfolioActionError(e instanceof Error ? e.message : "Could not add to portfolio");
    } finally {
      setSavingSymbol(null);
    }
  }

  useEffect(() => {
    if (!isAuthenticated) { setSavedSymbols(new Set()); return; }
    const userId = user?.userId ?? getUserId();
    apiGet<{ holdings: Array<{ symbol: string }> }>(`/advisor/trades/portfolio/${userId}`)
      .then((d) => setSavedSymbols(new Set((d.holdings ?? []).map((h) => h.symbol.toUpperCase()))))
      .catch(() => setSavedSymbols(new Set()));
  }, [isAuthenticated, user?.userId]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const reloadAddedState = () => {
      const userId = user?.userId ?? getUserId();
      apiGet<{ holdings: Array<{ symbol: string }> }>(`/advisor/trades/portfolio/${userId}`)
        .then((d) => setSavedSymbols(new Set((d.holdings ?? []).map((h) => h.symbol.toUpperCase()))))
        .catch(() => {});
    };
    const onPortfolioChanged = (event: Event) => {
      if ((event as CustomEvent<{ kind?: string }>).detail?.kind === "trades") reloadAddedState();
    };
    window.addEventListener("motivefx:portfolio-changed", onPortfolioChanged);
    return () => window.removeEventListener("motivefx:portfolio-changed", onPortfolioChanged);
  }, [isAuthenticated, user?.userId]);

  useEffect(() => {
    if (enabled && holdingsCount > 0 && !result && !loading && !analyzeError) {
      analyze(false);
    }
  }, [enabled, holdingsCount, result, loading, analyzeError, analyze]);

  return (
    <>
      <DeepScanModal market="stocks" scan={deepScan} onDismiss={dismissScan} />
      {portfolioActionError ? <div className="error">{portfolioActionError}</div> : null}
      <ModuleIntelStrip tab="stocks" />
      <FeatureGate feature="portfolio_intelligence">
        <PortfolioOverview
          label="WATCHLIST VALUE"
          value={result?.portfolio_value}
          subtitle="Demo holdings · NVDA, AAPL, TSLA, MSFT · Monitor only"
          winRate={calcWinRate(result?.recommendations)}
          module="trades"
        />
        <div className="grid-2" style={{ marginBottom: "1rem" }}>
          <PortfolioPanel
            module="trades"
            analyzing={loading}
            setAnalyzing={() => {}}
            onHoldingsChange={setHoldingsCount}
            onAnalyzed={(d) => applyResult(d, true)}
          />
          <AiAdvisor market="stocks"
            summary={result?.summary}
            aiNarrative={result?.ai_narrative}
            recommendations={result?.recommendations ?? []}
            loading={loading}
            holdingsCount={holdingsCount}
            analyzeError={analyzeError}
            onAnalyze={() => analyze(false)}
          />
        </div>
      </FeatureGate>
      {!hasFeature("portfolio_intelligence") && (
        <div className="grid-2" style={{ marginBottom: "1rem" }}>
          <AiAdvisor market="stocks"
            summary={result?.summary}
            aiNarrative={result?.ai_narrative}
            recommendations={result?.recommendations ?? []}
            loading={loading}
            holdingsCount={0}
            analyzeError={analyzeError}
            onAnalyze={() => analyze(false)}
          />
        </div>
      )}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Activity size={18} /> Unusual Options Flow
            </h2>
          </div>
          <p className="desk-tap-hint">Tap a ticker for the full scorecard — plain English, health, and what to watch. “Watch stock” adds the underlying ticker, not the option contract.</p>
          <div className="card-body flush">
            {options.loading ? (
              <div className="loading">Scanning options flow…</div>
            ) : (options.data?.items.length ?? 0) === 0 ? (
              <div className="empty">No unusual options right now.</div>
            ) : (
              <VirtualizedScoopList
                items={options.data?.items ?? []}
                estimateRowHeight={96}
                maxHeight="min(22rem, 50vh)"
                renderItem={(o) => (
                  <ModuleItemCard
                    onClick={() =>
                      openDeepDive(
                        {
                          symbol: o.symbol,
                          type: o.type,
                          side: o.type === "put" ? "sell" : "buy",
                          premium: o.premium,
                          note:
                            o.note ??
                            `Strike $${o.strike} · Vol ${o.volume?.toLocaleString() ?? "—"}${
                              o.openInterest ? ` · OI ${o.openInterest.toLocaleString()}` : ""
                            }`,
                          volOiRatio:
                            o.volume && o.openInterest
                              ? Number((o.volume / Math.max(1, o.openInterest)).toFixed(1))
                              : undefined,
                          timestamp: new Date().toISOString(),
                          id: `opt-${o.symbol}-${o.type}-${o.strike ?? ""}`,
                        },
                        "trades"
                      )
                    }
                    title={`Options flow: $${o.symbol}`}
                    symbol={
                      <>
                        ${o.symbol}{" "}
                        <span className={`badge badge-${o.sentiment}`}>{o.type.toUpperCase()}</span>
                      </>
                    }
                    name={`Strike $${o.strike} · Vol ${o.volume?.toLocaleString()}${o.note ? ` · ${o.note}` : ""} · Tap for scorecard`}
                    price={`$${(o.premium ?? 0).toLocaleString()}`}
                    changeLabel={o.sentiment}
                    change={o.sentiment === "bullish" ? 1 : o.sentiment === "bearish" ? -1 : 0}
                    actions={<button type="button" className="btn btn-sm btn-ghost" disabled={savingSymbol === o.symbol.toUpperCase() || savedSymbols.has(o.symbol.toUpperCase())} onClick={() => void addSymbol(o.symbol)} title="Adds the underlying stock to your portfolio, not the option contract">{savedSymbols.has(o.symbol.toUpperCase()) ? <><Check size={12} /> Watching stock</> : <><Plus size={12} /> Watch stock</>}</button>}
                  />
                )}
              />
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Landmark size={18} /> Congress Disclosures
            </h2>
          </div>
          <p className="desk-tap-hint">{congress.data?.coverage==="demo"?congress.data.notice:"Verified filings appear only when source coverage is available."}</p>
          <div className="card-body flush">
            {congress.loading ? (
              <div className="loading">Loading disclosures…</div>
            ) : (congress.data?.items.length ?? 0) === 0 ? (
              <div className="empty">{congress.data?.notice??"Verified disclosure coverage is unavailable."}</div>
            ) : (
              <VirtualizedScoopList
                items={congress.data?.items ?? []}
                estimateRowHeight={88}
                maxHeight="min(22rem, 50vh)"
                renderItem={(t) => (
                  <ModuleItemCard
                    onClick={() =>
                      openDeepDive(
                        {
                          symbol: t.symbol,
                          side: String(t.transaction).toLowerCase().includes("sale") ? "sell" : "buy",
                          actorType: "institutional",
                          note: `${t.politician} · ${t.transaction} · ${t.amount}`,
                          briefingNote: `Congress disclosure on $${t.symbol}: ${t.transaction} ${t.amount}.`,
                          timestamp: t.filedAt ?? new Date().toISOString(),
                          id: `congress-${t.symbol}-${t.politician}`,
                        },
                        "trades"
                      )
                    }
                    title={`Congress flow: ${t.symbol}`}
                    symbol={t.politician}
                    name={`${t.transaction} $${t.symbol} · ${t.amount} · Tap for scorecard`}
                    price={t.filedAt}
                    changeLabel={t.transaction}
                    change={String(t.transaction).toLowerCase().includes("sale") ? -1 : 1}
                    actions={<button type="button" className="btn btn-sm btn-ghost" disabled={savingSymbol === t.symbol.toUpperCase() || savedSymbols.has(t.symbol.toUpperCase())} onClick={() => void addSymbol(t.symbol)}>{savedSymbols.has(t.symbol.toUpperCase()) ? <><Check size={12} /> Added</> : <><Plus size={12} /> Add</>}</button>}
                  />
                )}
              />
            )}
          </div>
        </div>
      </div>
      <NewsPanel module="trades" />
      <StockActivityPanel />
    </>
  );
}
