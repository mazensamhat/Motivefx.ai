import { useEffect, useState } from "react";
import { Bitcoin, Check, Plus } from "lucide-react";
import { useApi } from "../hooks/useApi";
import { useAutoAnalyze } from "../hooks/useAutoAnalyze";
import { useModules } from "../hooks/useModules";
import { FeatureGate } from "./FeatureGate";
import type { WhaleAlert } from "../types";
import { isVolumeProxy } from "../../../packages/shared/src/provenance";
import { AiAdvisor } from "./AiAdvisor";
import { DeepScanModal } from "./DeepScanModal";
import { ModuleIntelStrip } from "./ModuleIntelStrip";
import { PortfolioOverview } from "./PortfolioOverview";
import { calcWinRate } from "../utils/winRate";
import { PortfolioPanel } from "./PortfolioPanel";
import { NewsPanel } from "./NewsPanel";
import { CryptoActivityPanel } from "./CryptoActivityPanel";
import { VirtualizedScoopList } from "./VirtualizedScoopList";
import { ModuleItemCard } from "./ModuleItemCard";
import { useAssetDeepDive } from "../hooks/useAssetDeepDive";
import { apiGet, apiPost, getUserId } from "../lib/api";
import { useAuth } from "../hooks/useAuth";

function formatUsd(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n}`;
}

export function TabCrypto() {
  const { openDeepDive } = useAssetDeepDive();
  const { isAuthenticated, user, openAuth } = useAuth();
  const [savingSymbol, setSavingSymbol] = useState<string | null>(null);
  const [savedSymbols, setSavedSymbols] = useState<Set<string>>(new Set());
  const [portfolioActionError, setPortfolioActionError] = useState<string | null>(null);
  const { hasModule, hasFeature, loading: modulesLoading } = useModules();
  const enabled = !modulesLoading && hasModule("crypto");
  const whales = useApi<{ items: WhaleAlert[];meta?:{status?:string;sourceType?:string;updatedAt?:string} }>("/crypto/whale-alerts");
  const { result, loading, analyzeError, deepScan, analyze, applyResult, dismissScan } = useAutoAnalyze("crypto", enabled);
  const [holdingsCount, setHoldingsCount] = useState(0);

  async function addSymbol(symbol: string) {
    if (!isAuthenticated) { openAuth("login"); return; }
    const key = symbol.toUpperCase();
    setSavingSymbol(key);
    setPortfolioActionError(null);
    try {
      const res = await apiPost<{ count: number }>("/terminal/portfolio/add", { user_id: user?.userId ?? getUserId(), kind: "crypto", symbol: key });
      setSavedSymbols((prev) => new Set(prev).add(key));
      setHoldingsCount(res.count);
      window.dispatchEvent(new Event("motivefx:briefing-refresh"));
      window.dispatchEvent(new CustomEvent("motivefx:portfolio-changed", { detail: { kind: "crypto" } }));
    } catch (e) {
      setPortfolioActionError(e instanceof Error ? e.message : "Could not add to portfolio");
    } finally {
      setSavingSymbol(null);
    }
  }

  useEffect(() => {
    if (!isAuthenticated) { setSavedSymbols(new Set()); return; }
    const userId = user?.userId ?? getUserId();
    apiGet<{ holdings: Array<{ symbol: string }> }>(`/advisor/crypto/portfolio/${userId}`)
      .then((d) => setSavedSymbols(new Set((d.holdings ?? []).map((h) => h.symbol.toUpperCase()))))
      .catch(() => setSavedSymbols(new Set()));
  }, [isAuthenticated, user?.userId]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const reloadAddedState = () => {
      const userId = user?.userId ?? getUserId();
      apiGet<{ holdings: Array<{ symbol: string }> }>(`/advisor/crypto/portfolio/${userId}`)
        .then((d) => setSavedSymbols(new Set((d.holdings ?? []).map((h) => h.symbol.toUpperCase()))))
        .catch(() => {});
    };
    const onPortfolioChanged = (event: Event) => {
      if ((event as CustomEvent<{ kind?: string }>).detail?.kind === "crypto") reloadAddedState();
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
      <DeepScanModal market="crypto" scan={deepScan} onDismiss={dismissScan} />
      {portfolioActionError ? <div className="error">{portfolioActionError}</div> : null}
      <ModuleIntelStrip tab="crypto" />
      <FeatureGate feature="portfolio_intelligence">
        <PortfolioOverview
          label="CRYPTO PORTFOLIO VALUE"
          value={result?.portfolio_value}
          subtitle="Demo · BTC, ETH, SOL · Monitor only"
          winRate={calcWinRate(result?.recommendations)}
          module="crypto"
        />
        <div className="grid-2" style={{ marginBottom: "1rem" }}>
          <PortfolioPanel
            module="crypto"
            analyzing={loading}
            setAnalyzing={() => {}}
            onHoldingsChange={setHoldingsCount}
            onAnalyzed={(d) => applyResult(d, true)}
          />
          <AiAdvisor market="crypto"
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
          <AiAdvisor market="crypto"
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
      <div className="card" style={{ marginBottom: "1rem" }}>
        <div className="card-header">
          <h2 className="card-title">
            <Bitcoin size={18} /> Crypto market activity
          </h2>
        </div>
        <div className="card-body flush">
          {!whales.loading&&whales.error&&(whales.data?.items.length??0)>0&&<p className="empty" role="status">Last loaded market activity. Refresh failed; these observations may be stale.</p>}
          {whales.loading ? (
            <div className="loading">Loading market activity…</div>
          ) : (whales.data?.items.length ?? 0) === 0 ? (
            <div className="empty" role="status">{whales.error||whales.data?.meta?.status==="WHALE_FEED_UNAVAILABLE"?"Market activity data is unavailable. Missing coverage does not mean no activity.":"No market activity observations were returned."}</div>
          ) : (
            <VirtualizedScoopList
              items={whales.data?.items ?? []}
              estimateRowHeight={96}
              maxHeight="min(22rem, 50vh)"
              measureDynamic
              renderItem={(w) => (
                <ModuleItemCard
                  onClick={() =>
                    openDeepDive(
                      {
                        symbol: w.asset,
                        asset: w.asset,
                        amountUsd: w.amountUsd,
                        direction: w.direction,
                        side: w.direction,
                        note: w.note,
                        timestamp: w.timestamp ?? "",
                        id: `whale-${w.asset}-${w.amountUsd}`,
                      },
                      "crypto"
                    )
                  }
                  title={`${isVolumeProxy(w) ? "Trading volume" : "Reported transfer"}: ${w.asset}`}
                  symbol={w.asset}
                  name={`${w.note || `${w.direction} flow`} · Tap for scorecard`}
                  price={formatUsd(w.amountUsd)}
                  changeLabel={isVolumeProxy(w) ? "Volume proxy" : w.direction}
                  change={isVolumeProxy(w) ? 0 : w.direction === "deposit" ? -1 : 1}
                    actions={<button type="button" className="btn btn-sm btn-ghost" disabled={savingSymbol === w.asset.toUpperCase() || savedSymbols.has(w.asset.toUpperCase())} onClick={() => void addSymbol(w.asset)}>{savedSymbols.has(w.asset.toUpperCase()) ? <><Check size={12} /> Added</> : <><Plus size={12} /> Add</>}</button>}
                />
              )}
            />
          )}
        </div>
      </div>
      <NewsPanel module="crypto" />
      <CryptoActivityPanel />
    </>
  );
}
