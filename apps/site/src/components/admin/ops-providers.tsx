"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Power, Radio, RefreshCw } from "lucide-react";

type ProviderV2 = {
  id: string;
  label: string;
  envKey: string;
  enabled: boolean;
  markets: string[];
  status: "healthy" | "degraded" | "unknown" | "disabled";
  authentication: string;
  rights: {
    known: boolean;
    display: boolean;
    derivatives: boolean;
    ai: boolean;
    cacheSeconds: number | null;
  };
  successPct: number | null;
  freshness: string;
  primary: boolean;
  secondary: string | null;
};

type PlatformCard = {
  id: string;
  name: string;
  status: string;
  summary: string;
  dashboardUrl: string | null;
  metrics: { label: string; value: string }[];
};

type CoverageRow = { desk: string; pct: number | null };

type ObservedUnregisteredProvider = {
  id: string;
  label: string;
  requestsToday: number;
  successPct: number | null;
  p95Ms: number | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  rightsKnown: boolean;
  rightsId: string;
};

type ProvidersPayload = {
  generatedAt: string;
  providers: ProviderV2[];
  unregisteredProviders: ObservedUnregisteredProvider[];
  platforms: PlatformCard[];
  coverage: CoverageRow[];
};

export function OpsProviders() {
  const [data, setData] = useState<ProvidersPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [oddsCheck,setOddsCheck]=useState<string|null>(null),[checkingOdds,setCheckingOdds]=useState(false);
  async function checkOdds(){
    setCheckingOdds(true);setOddsCheck(null);
    try{
      const response=await fetch("/api/admin/providers/odds-access",{method:"POST",cache:"no-store"});
      if(!response.ok)throw new Error("Provider access check unavailable.");
      const result=await response.json() as {status:string;checkedAt:string;httpStatus:number|null;providerCode:string|null;nflListed:boolean|null;creditsRemaining:number|null;creditsUsed:number|null;lastRequestCredits:number|null;limitation:string};
      setOddsCheck(`The Odds API: ${result.status}. Checked ${result.checkedAt}. HTTP ${result.httpStatus??"unknown"}; code ${result.providerCode??"not supplied"}; NFL listed: ${result.nflListed==null?"unknown":result.nflListed?"yes":"no"}. Credits remaining/used/last: ${result.creditsRemaining??"unknown"}/${result.creditsUsed??"unknown"}/${result.lastRequestCredits??"unknown"}. ${result.limitation}`);
    }catch{setOddsCheck("Provider access check unavailable. No access or quota conclusion was inferred.");}finally{setCheckingOdds(false);}
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/providers", { cache: "no-store" });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? `Request failed: ${res.status}`);
      }
      setData((await res.json()) as ProvidersPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load providers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const disabled = data?.providers.filter((p) => !p.enabled).length ?? 0;

  return (
    <section className="ops-page">
      <header className="ops-page-header">
        <div className="ops-page-icon">
          <Radio className="h-5 w-5" />
        </div>
        <div className="flex flex-1 flex-wrap items-start justify-between gap-3">
          <div>
            <h2>Provider Health</h2>
            <p>Kill switches · markets · rights · coverage · platform pulse</p>
          </div>
          <button type="button" className="ops-toolbar-btn" onClick={load} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" /> {loading ? "Refreshing…" : "Refresh"}
          </button>
          <button type="button" className="ops-toolbar-btn" onClick={checkOdds} disabled={checkingOdds}>{checkingOdds?"Checking…":"Check Odds API access (0 credits)"}</button>
        </div>
      </header>

      {error ? <p className="ops-error-banner">{error}</p> : null}
      {oddsCheck?<p role="status" className="ops-muted">{oddsCheck}</p>:null}
      {loading && !data ? <p className="ops-muted">Loading providers…</p> : null}

      {data ? (
        <>
          <div className="ops-kpi-row" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
            <article className="ops-kpi-card">
              <span className="ops-kpi-label">Providers</span>
              <strong className="ops-kpi-value">{data.providers.length}</strong>
            </article>
            <article className="ops-kpi-card">
              <span className="ops-kpi-label">Enabled</span>
              <strong className="ops-kpi-value">{data.providers.length - disabled}</strong>
            </article>
            <article className="ops-kpi-card">
              <span className="ops-kpi-label">Disabled</span>
              <strong className="ops-kpi-value">{disabled}</strong>
              <p className={`ops-kpi-trend ${disabled ? "down" : "neutral"}`}>
                {disabled ? "Kill switch active" : "All switches on"}
              </p>
            </article>
            <article className="ops-kpi-card">
              <span className="ops-kpi-label">Platforms</span>
              <strong className="ops-kpi-value">{data.platforms.length}</strong>
            </article>
          </div>

          {data.unregisteredProviders?.length ? (
            <section className="ops-card">
              <header className="ops-card-header">
                <h3>Observed providers needing registry review</h3>
              </header>
              <p className="ops-muted">
                These providers emitted live telemetry but are not registered with explicit source-rights metadata.
                They remain UNKNOWN until reviewed.
              </p>
              <div className="ops-table-wrap">
                <table className="ops-table">
                  <thead>
                    <tr>
                      <th>Provider</th>
                      <th>Requests</th>
                      <th>Success</th>
                      <th>p95</th>
                      <th>Rights</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.unregisteredProviders.map((p) => (
                      <tr key={p.id}>
                        <td><strong>{p.label}</strong></td>
                        <td>{p.requestsToday}</td>
                        <td>{p.successPct == null ? "—" : `${p.successPct}%`}</td>
                        <td>{p.p95Ms == null ? "—" : `${p.p95Ms} ms`}</td>
                        <td><span className="ops-truth-badge critical">UNKNOWN · {p.rightsId}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <section className="ops-card">
            <header className="ops-card-header">
              <h3>Market coverage</h3>
            </header>
            <ul className="ops-coverage-list">
              {data.coverage.map((row) => (
                <li key={row.desk}>
                  <span>{row.desk}</span>
                  <div className="ops-country-bar">
                    <span style={{ width: row.pct == null ? "2%" : `${Math.max(row.pct, 2)}%` }} />
                  </div>
                  <strong>{row.pct == null ? "—" : `${row.pct}%`}</strong>
                </li>
              ))}
            </ul>
            <p className="ops-muted" style={{ marginTop: "0.75rem" }}>
              Options / Pink Sheets incomplete by design until dedicated vendors are connected.
            </p>
          </section>

          <section className="ops-card">
            <header className="ops-card-header">
              <h3>Provider desk</h3>
            </header>
            <p className="ops-muted" style={{ marginBottom: "0.75rem" }}>
              Read-only kill switches via env. Updated {new Date(data.generatedAt).toLocaleString()}.
            </p>
            <div className="ops-table-wrap">
              <table className="ops-table">
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Status</th>
                    <th>Markets</th>
                    <th>Freshness</th>
                    <th>Success</th>
                    <th>Rights</th>
                    <th>Role</th>
                    <th>Env</th>
                  </tr>
                </thead>
                <tbody>
                  {data.providers.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="ops-provider-head" style={{ margin: 0 }}>
                          <Power className="h-3.5 w-3.5" />
                          <strong>{p.label}</strong>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`ops-intel-pill ${
                            p.status === "healthy"
                              ? "healthy"
                              : p.status === "degraded"
                                ? "degraded"
                                : p.status === "disabled"
                                  ? "critical"
                                  : ""
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="text-xs">{p.markets.join(", ") || "—"}</td>
                      <td>
                        <span
                          className={`ops-truth-badge ${
                            p.freshness === "LIVE" ? "live" : "critical"
                          }`}
                        >
                          {p.freshness}
                        </span>
                      </td>
                      <td>{p.successPct != null ? `${p.successPct}%` : "—"}</td>
                      <td className="text-xs">
                        {p.rights.known ? (
                          <>
                            {p.rights.display ? "display" : "no-display"}
                            {p.rights.derivatives ? " · derive" : ""}
                            {p.rights.ai ? " · AI" : ""}
                          </>
                        ) : (
                          <span className="ops-truth-badge critical">UNKNOWN</span>
                        )}
                      </td>
                      <td className="text-xs">
                        {p.primary ? "PRIMARY" : p.secondary ? `SEC · ${p.secondary}` : "—"}
                      </td>
                      <td className="mono text-xs">{p.envKey}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="ops-card">
            <header className="ops-card-header">
              <h3>Infrastructure platforms</h3>
            </header>
            <div className="ops-platform-strip">
              {data.platforms.map((p) => (
                <article key={p.id} className={`ops-platform-tile ${p.status}`}>
                  <div className="ops-platform-tile-head">
                    <div>
                      <div className="ops-platform-title">
                        <h3>{p.name}</h3>
                      </div>
                      <p className="ops-muted">{p.summary}</p>
                    </div>
                    {p.dashboardUrl ? (
                      <a
                        href={p.dashboardUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ops-platform-link"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>
                  {p.metrics.length > 0 ? (
                    <dl className="ops-platform-metrics">
                      {p.metrics.slice(0, 3).map((m) => (
                        <div key={m.label}>
                          <dt>{m.label}</dt>
                          <dd>{m.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </section>
  );
}
