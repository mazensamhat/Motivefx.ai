import { useEffect, useState } from "react";
import { Globe, Plus, Trash2 } from "lucide-react";
import { useApi } from "../hooks/useApi";
import { useAutoAnalyze } from "../hooks/useAutoAnalyze";
import { useModules } from "../hooks/useModules";
import type { PredictionMarket } from "../types";
import { AiAdvisor } from "./AiAdvisor";
import { DeepScanModal } from "./DeepScanModal";
import { ModuleIntelStrip } from "./ModuleIntelStrip";
import { PortfolioOverview } from "./PortfolioOverview";
import { PredictionActivityPanel } from "./PredictionActivityPanel";
import { NewsPanel } from "./NewsPanel";
import { PredictionTracker } from "./PredictionTracker";
import { SimulationBanner } from "./SimulationBanner";
import { VirtualizedScoopList } from "./VirtualizedScoopList";
import { ModuleItemCard } from "./ModuleItemCard";
import { useAssetDeepDive } from "../hooks/useAssetDeepDive";
import { isNativeShell } from "../lib/nativeShell";
import { apiDelete, apiGet, apiPost, getUserId } from "../lib/api";
import { useAuth } from "../hooks/useAuth";

const MARKET_CATEGORY_FILTERS = [
  { value: "", label: "Top markets" },
  { value: "geopolitics", label: "Geopolitics" },
  { value: "politics", label: "Politics" },
  { value: "economy", label: "Economy" },
  { value: "sports", label: "Sports" },
  { value: "crypto", label: "Crypto" },
  { value: "entertainment", label: "Culture" },
  { value: "science", label: "Science" },
];

export function TabPredictions() {
  const { openDeepDive } = useAssetDeepDive();
  const { isAuthenticated, user, openAuth } = useAuth();
  const [savingMarket, setSavingMarket] = useState<string | null>(null);
  const [savedMarkets, setSavedMarkets] = useState<Map<string, string>>(new Map());
  const [saveError, setSaveError] = useState<string | null>(null);
  const { hasModule, isSimulationOnly, simulation, loading: modulesLoading } = useModules();
  const androidPlaySafe = isNativeShell();
  const enabled = !modulesLoading && hasModule("predictions");
  const simMode = isSimulationOnly("predictions");
  const [category, setCategory] = useState("");
  const marketsQuery =
    category.trim().length > 0
      ? `/predictions/markets?limit=20&category=${encodeURIComponent(category)}`
      : "/predictions/markets?limit=20";
  const markets = useApi<{
    items: PredictionMarket[];
    source?: "live" | "demo" | "unavailable";
    provider?: string | null;
    updatedAt?: string;
    error?: string | null;
    cacheTtlMs?: number;
    bitquery?: { enabled?: boolean; count?: number; error?: string | null };
  }>(marketsQuery, 300_000);
  const { result, loading, deepScan, analyze, applyResult, dismissScan } = useAutoAnalyze("predictions", enabled);

  const predictionKey = (market: string, pick: string) => `${market.trim().toLowerCase()}::${pick.trim().toLowerCase()}`;

  async function saveMarket(m: PredictionMarket) {
    if (!isAuthenticated) { openAuth("login"); return; }
    setSavingMarket(m.market);
    setSaveError(null);
    try {
      const saved = await apiPost<{ id: string }>("/advisor/predictions/positions", {
        user_id: user?.userId ?? getUserId(),
        market: m.market,
        category: m.category,
        pick: "Yes",
        stake: 0,
        yes_price: m.yes,
      });
      setSavedMarkets((prev) => new Map(prev).set(predictionKey(m.market, "Yes"), saved.id));
      window.dispatchEvent(new Event("motivefx:briefing-refresh"));
      window.dispatchEvent(new CustomEvent("motivefx:portfolio-changed", { detail: { kind: "predictions" } }));
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Could not add prediction");
    } finally {
      setSavingMarket(null);
    }
  }

  useEffect(() => {
    if (!isAuthenticated) { setSavedMarkets(new Map()); return; }
    const userId = user?.userId ?? getUserId();
    apiGet<{ positions: Array<{ id: string; market: string; pick: string }> }>(`/advisor/predictions/positions/${userId}`)
      .then((d) => setSavedMarkets(new Map((d.positions ?? []).map((p) => [predictionKey(p.market, p.pick), p.id]))))
      .catch(() => setSavedMarkets(new Map()));
  }, [isAuthenticated, user?.userId]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const onPortfolioChanged = (event: Event) => {
      if ((event as CustomEvent<{ kind?: string }>).detail?.kind !== "predictions") return;
      const userId = user?.userId ?? getUserId();
      apiGet<{ positions: Array<{ id: string; market: string; pick: string }> }>(`/advisor/predictions/positions/${userId}`)
        .then((d) => setSavedMarkets(new Map((d.positions ?? []).map((p) => [predictionKey(p.market, p.pick), p.id])))).catch(() => {});
    };
    window.addEventListener("motivefx:portfolio-changed", onPortfolioChanged);
    return () => window.removeEventListener("motivefx:portfolio-changed", onPortfolioChanged);
  }, [isAuthenticated, user?.userId]);

  const marketsUpdated =
    markets.data?.updatedAt != null
      ? new Date(markets.data.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : null;

  useEffect(() => {
    if (enabled) analyze(true);
  }, [enabled, analyze]);

  return (
    <>
      <DeepScanModal market="predictions" scan={deepScan} onDismiss={dismissScan} />
      <ModuleIntelStrip tab="predictions" />
      {simMode && <SimulationBanner module="predictions" />}
      <PortfolioOverview
        label={androidPlaySafe ? "EVENT INTEL" : "PORTFOLIO VALUE"}
        value={simMode ? simulation?.bankroll : result?.portfolio_value}
        subtitle={
          androidPlaySafe
            ? "Research board · no prediction-market handoffs · Monitor only"
            : simMode
              ? "Simulation · virtual bankroll · Monitor only"
              : "Tracked prediction research · Monitor only"
        }
        simulation={simMode}
        module="predictions"
      />
      <div className="grid-2" style={{ marginBottom: "1rem" }}>
        {!androidPlaySafe && (
          <PredictionTracker
            analyzing={loading}
            setAnalyzing={() => {}}
            onAnalyzed={(d) => applyResult(d, true)}
            simulationMode={simMode}
          />
        )}
        <AiAdvisor market="predictions"
          summary={result?.summary}
          aiNarrative={result?.ai_narrative}
          recommendations={result?.recommendations ?? []}
          loading={loading}
          ratingContext="predictions"
        />
      </div>
      <div className="card glass-card" style={{ marginBottom: "1rem", padding: "0.75rem 1rem" }}>
        <div className="section-label" style={{ marginBottom: "0.5rem" }}>More markets</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          {MARKET_CATEGORY_FILTERS.map((option) => {
            const active = category === option.value;
            return (
              <button
                key={option.value || "top"}
                type="button"
                className={`btn btn-sm ${active ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setCategory(option.value)}
                aria-pressed={active}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <p className="card-meta" style={{ marginTop: "0.65rem", fontSize: "0.75rem", opacity: 0.7 }}>
          Polymarket Gamma · volume-sorted open markets · Monitor only
        </p>
      </div>
      {saveError && <div className="form-error" style={{ marginBottom: "0.75rem" }}>{saveError}</div>}
      <div className="card" style={{ marginBottom: "1rem" }}>
        <div className="card-header">
          <h2 className="card-title"><Globe size={18} /> Top markets</h2>
          {marketsUpdated && (
            <span className="card-meta" style={{ fontSize: "0.75rem", opacity: 0.7 }}>
              {markets.data?.source === "live" ? "Polymarket Gamma" : markets.data?.source === "demo" ? "Illustrative sample" : markets.data?.source === "unavailable" ? "Gamma unavailable" : "Source unknown"}
              {markets.data?.bitquery?.enabled && (markets.data.bitquery.count ?? 0) > 0
                ? ` · Bitquery +${markets.data.bitquery.count}`
                : ""}
              {" "}· {marketsUpdated}
            </span>
          )}
        </div>
        <div className="card-body flush">
          {markets.data?.error && (
            <div className="form-error" style={{ padding: "0.75rem 1rem 0" }}>{markets.data.error}</div>
          )}
          {markets.loading ? (
            <div className="loading">Loading event markets…</div>
          ) : (markets.data?.items.length ?? 0) === 0 ? (
            <div className="empty">No markets loaded.</div>
          ) : (
            <VirtualizedScoopList
              items={markets.data?.items ?? []}
              estimateRowHeight={120}
              maxHeight="min(24rem, 52vh)"
              renderItem={(m) => (
                <ModuleItemCard
                  onClick={() =>
                    openDeepDive(
                      {
                        market: m.market,
                        symbol: m.market,
                        yes: m.yes,
                        yesPrice: m.yes,
                        platform: m.platform,
                        categoryLabel: m.categoryLabel ?? m.category,
                        note: `Implied yes ${(m.yes * 100).toFixed(0)}%`,
                        timestamp: new Date().toISOString(),
                        id: `pred-${m.market.slice(0, 24)}`,
                      },
                      "predictions"
                    )
                  }
                  title={`Event market: ${m.market}`}
                  symbol={m.market}
                  name={`${m.categoryLabel ?? m.platform} · 24h ${m.volume24h} · Tap for scorecard`}
                  price={`${(m.yes * 100).toFixed(0)}¢ YES`}
                  change={(m.yes - 0.5) * 100}
                  changeLabel={`Vol ${m.volume24h}`}
                  actions={!androidPlaySafe ? (() => {
                    const key = predictionKey(m.market, "Yes");
                    const positionId = savedMarkets.get(key);
                    return (
                      <button type="button" className="btn btn-sm btn-ghost" disabled={savingMarket === m.market} onClick={() => {
                        if (!positionId) { void saveMarket(m); return; }
                        setSavingMarket(m.market);
                        void apiDelete(`/advisor/predictions/positions/${user?.userId ?? getUserId()}/${positionId}`)
                          .then(() => {
                            setSavedMarkets((prev) => { const next = new Map(prev); next.delete(key); return next; });
                            window.dispatchEvent(new CustomEvent("motivefx:portfolio-changed", { detail: { kind: "predictions" } }));
                          })
                          .finally(() => setSavingMarket(null));
                      }}>
                        {positionId ? <><Trash2 size={12} /> Remove</> : <><Plus size={12} /> Add YES</>}
                      </button>
                    );
                  })() : undefined}
                >
                  <div className="mf-yesno-row">
                    <span className="mf-yesno yes">YES {(m.yes * 100).toFixed(0)}¢</span>
                    <span className="mf-yesno no">NO {((1 - m.yes) * 100).toFixed(0)}¢</span>
                  </div>
                </ModuleItemCard>
              )}
            />
          )}
        </div>
      </div>
      <NewsPanel module="predictions" />
      {!androidPlaySafe && <PredictionActivityPanel />}
    </>
  );
}
