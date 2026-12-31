import { RecordedHistoryChart } from "./RecordedHistoryChart";
import { useEffect, useMemo, useState, useRef } from "react";
import { apiGet } from "../lib/api";
import { revealWorkspaceSection } from "../lib/workspaceNavigation";
import { readReplayLink, readReplayLookup, replayComparisonLink } from "../lib/replayLink";
import "../styles/historical-replay.css";

type Snapshot = { id:string; symbol:string; market:string|null; identity:string|null; identityProvider:string|null; score:number|null; evidenceConfidence:number|null; stance:string|null; engineVersion:string|null; recordedAt:string };
type Factor = { key:string|null; label:string; score:number|null; sourceType:string|null; provider:string|null; group:string|null; sourceReference:string|null; observedAt:string|null; fetchedAt:string|null; timing:string; simulation:boolean|null; derived:boolean|null; evidenceKind:string; duplicateKey:boolean };
type Detail = Snapshot & { factors:Factor[]; evidenceBag:string; evidenceTruncated:boolean };
type Comparison = { before:Detail; after:Detail; compatible:boolean; reasons:string[]; delta:number|null; explanation:string; limitation:string; factors:Array<{key:string;label:string;before:Factor|null;after:Factor|null;delta:number|null;status:string}> };
type Page = { snapshots:Snapshot[]; scanned:number; pageSize:number; hasMore:boolean; nextCursor:string|null; limitation:string; retrievedAt:string };
const number = (n:number|null) => n==null ? "Unknown" : String(n);
const movement = (n:number|null) => n==null ? "Unknown" : n===0 ? "0 (unchanged)" : `${n>0?"+":""}${n}`;
const utc = (s:string) => `${s.replace("T"," ").replace("Z","")} UTC`;
const MAX_PAGES = 20;
function TimingLimits({snapshot}:{snapshot:Detail}) {
  const future=snapshot.factors.filter(f=>f.timing==="after-recording"&&f.observedAt);
  const missing=snapshot.factors.filter(f=>!f.observedAt);
  return <>{future.length>0&&<p className="history-warning">{future.length} factor observation times occur after recording (latest lag {Math.max(...future.map(f=>(Date.parse(f.observedAt!)-Date.parse(snapshot.recordedAt))/1000)).toFixed(3)}s). Strict as-of availability is not established.</p>}{missing.length>0&&<p className="history-warning">{missing.length} factor observation times are missing. As-of availability is unknown.</p>}</>;
}

function Provenance({factor,recordedAt}:{factor:Factor|null;recordedAt:string}) {
  if(!factor)return <p>Original factor record unavailable.</p>;
  const lag=factor.observedAt ? (Date.parse(factor.observedAt)-Date.parse(recordedAt))/1000 : null;
  return <div className="history-provenance">
    <strong>{factor.evidenceKind}</strong><span>Type: {factor.sourceType??"Unknown"} · provider: {factor.provider??"Unknown"}</span>
    <span>Recorded group: {factor.group??"Unknown"}</span>
    <span>Derived: {factor.derived==null?"Unknown":factor.derived?"Yes":"No"} · simulation: {factor.simulation==null?"Unknown":factor.simulation?"Yes":"No"}</span>
    <span>Record reference: {factor.sourceReference??"Unknown"}</span>
    <span>Reported observation time: {factor.observedAt?utc(factor.observedAt):"Unknown"}</span>
    <span>Reported fetch time: {factor.fetchedAt?utc(factor.fetchedAt):"Unknown"}</span>
    <span className={factor.timing==="after-recording"?"history-warning":""}>{factor.timing==="after-recording"?`Observed ${lag?.toFixed(3)}s after snapshot recording; not strict as-of evidence.`:factor.timing==="unknown"?"Observation time missing; as-of availability unknown.":"Reported at/before recording; original as-of availability is not established."}</span>
    {factor.duplicateKey&&<span className="history-warning">Duplicate or missing factor identity; change remains unknown.</span>}
    <span>Upstream source event: not established. A model record is not an upstream event.</span>
  </div>;
}

export function HistoricalReplay() {
  const requestEpoch=useRef(0);
  const marketHint=useMemo(()=>{const value=new URLSearchParams(window.location.search).get("replay_market")??"";return ["stocks","penny","crypto","sports","predictions"].includes(value)?value:"predictions";},[]);
  const entry=useMemo(()=>readReplayLookup(window.location.search),[]);
  const saved=useMemo(()=>readReplayLink(window.location.search),[]);
  const [market,setMarket]=useState(saved?.market??entry?.market??marketHint),[symbol,setSymbol]=useState(saved?.symbol??entry?.symbol??"");
  const [from,setFrom]=useState(saved?.from??entry?.from??""),[to,setTo]=useState(saved?.to??entry?.to??""),[identity,setIdentity]=useState(saved?.identity??entry?.identity??""),[pageSize,setPageSize]=useState(saved?.pageSize??"50");
  const [rows,setRows]=useState<Snapshot[]>([]),[lookup,setLookup]=useState<string|null>(null),[next,setNext]=useState<string|null>(null);
  const [scanned,setScanned]=useState(0),[pages,setPages]=useState(0),[coverage,setCoverage]=useState("");
  const [beforeId,setBeforeId]=useState(""),[afterId,setAfterId]=useState("");
  const [comparison,setComparison]=useState<Comparison|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
  const [retrievedAt,setRetrievedAt]=useState<string|null>(null);
  useEffect(()=>{
    if(!saved)return;const ticket=++requestEpoch.current;let active=true;setBusy(true);
    void apiGet<{comparison:Comparison;retrievedAt:string}>(`/intel/replay?${saved.query}&beforeId=${encodeURIComponent(saved.before)}&afterId=${encodeURIComponent(saved.after)}`).then(({comparison:result,retrievedAt:readAt})=>{
      if(!active||ticket!==requestEpoch.current)return;setComparison(result);setLookup(saved.query);setBeforeId(saved.before);setAfterId(saved.after);
      setRetrievedAt(readAt);
      setRows([...new Map([result.before,result.after].map(s=>[s.id,s])).values()]);
      setCoverage("Reopened by exact recorded snapshot IDs. No bounded history page has been scanned yet.");
    }).catch(e=>{if(active&&ticket===requestEpoch.current)setError(e instanceof Error?e.message:"Saved recorded comparison is unavailable; no change was inferred.");}).finally(()=>{if(active&&ticket===requestEpoch.current)setBusy(false);});
    return()=>{active=false;};
  },[saved]);
  useEffect(()=>{if(entry&&!saved)void load();},[entry,saved]);
  function clearLookup(){requestEpoch.current++;setBusy(false);setRows([]);setLookup(null);setNext(null);setPages(0);setScanned(0);setBeforeId("");setAfterId("");setComparison(null);setError(null);setRetrievedAt(null);}
  function parameters(){
    if(!from||!to)throw Error("Choose both UTC bounds before searching.");
    return new URLSearchParams({market,symbol:symbol.trim(),from:new Date(from+"Z").toISOString(),to:new Date(to+"Z").toISOString(),identity:identity.trim(),pageSize}).toString();
  }
  async function load(more=false,preservePair=false){
    const ticket=++requestEpoch.current;
    setBusy(true);setError(null);if(!preservePair)setComparison(null);
    try{
      const query=more&&lookup?lookup:parameters();
      const result=await apiGet<Page>(`/intel/replay?${query}${more&&next?`&cursor=${encodeURIComponent(next)}`:""}`);
      if(ticket!==requestEpoch.current)return;setRetrievedAt(result.retrievedAt);
      setRows(old=>more?[...new Map([...old,...result.snapshots].map(s=>[s.id,s])).values()]:result.snapshots);
      setLookup(query);setNext(result.nextCursor);setScanned(old=>more?old+result.scanned:result.scanned);setPages(old=>more?old+1:1);setCoverage(result.limitation);
      if(!more&&!preservePair){setBeforeId("");setAfterId("");}
    }catch(e){if(ticket!==requestEpoch.current)return;setError(`No comparison was inferred. ${e instanceof Error?e.message:"Historical lookup unavailable."}`);if(!more){setRows([]);setLookup(null);setNext(null);}}
    finally{if(ticket===requestEpoch.current)setBusy(false);}
  }
  async function compare(earlier=beforeId,later=afterId){
    if(!lookup||!earlier||!later)return;
    const ticket=++requestEpoch.current;
    setBusy(true);setError(null);setComparison(null);
    try{const result=await apiGet<{comparison:Comparison;retrievedAt:string}>(`/intel/replay?${lookup}&beforeId=${encodeURIComponent(earlier)}&afterId=${encodeURIComponent(later)}`);if(ticket!==requestEpoch.current)return;setComparison(result.comparison);setRetrievedAt(result.retrievedAt);}
    catch(e){if(ticket!==requestEpoch.current)return;setError(`No comparison was inferred. ${e instanceof Error?e.message:"Comparison unavailable."}`);}
    finally{if(ticket===requestEpoch.current)setBusy(false);}
  }
  function rangeLink(days:number){
    const query=new URLSearchParams(window.location.search);const candidate=to?Date.parse(to+"Z"):Date.now();const end=Number.isFinite(candidate)?candidate:Date.now();
    query.set('replay','history');query.set('replay_market',market);query.set('replay_symbol',symbol);
    query.set('replay_from',new Date(end-days*86400000).toISOString());query.set('replay_to',new Date(end).toISOString());
    query.delete('replay_before');query.delete('replay_after');return `${window.location.pathname}?${query}#v2-track-record`;
  }
  return <section className="historical-replay" aria-labelledby="historical-replay-heading">
    <header><span className="v2-eyebrow">RECORDED HISTORY</span><h3 id="historical-replay-heading">{symbol?`${symbol} history`:"Score history"}</h3><p>Choose a point to revisit the recorded view. Compare to see which recorded factors changed.</p><a href={comparison&&lookup?replayComparisonLink(window.location.pathname,lookup,comparison.before.id,comparison.after.id):saved?replayComparisonLink(window.location.pathname,saved.query,saved.before,saved.after):`${window.location.pathname}?replay=history#v2-track-record`}>Open focused historical research</a></header>
    {!saved&&<p className="history-note">{entry?`Instrument history for ${entry.symbol} (${entry.market}), not an exact clicked observation. The score on the originating screen may not have been archived or may be outside the loaded page.`:"Choose a recorded market and instrument. Aggregate, illustrative and unrecorded scores may not have stored history."}</p>}
    {symbol&&<nav className="history-range-presets" aria-label="History date range">{[1,7,30].map(days=><a key={days} className="btn" href={rangeLink(days)}>{days}D</a>)}<button type="button" className="btn" onClick={()=>{const panel=document.getElementById('history-lookup-options') as HTMLDetailsElement|null;if(panel){panel.open=true;panel.querySelector<HTMLInputElement>('input[type="datetime-local"]')?.focus();}}}>Custom range</button><span>UTC · bounded history</span></nav>}
    <details id="history-lookup-options" className="history-advanced" open={!entry&&!saved}><summary>{symbol?"Change instrument or custom dates":"Choose instrument and dates"}</summary>
    <form onSubmit={e=>{e.preventDefault();void load();}}>
      <fieldset disabled={busy} className="history-query">
        <legend>Historical lookup</legend>
        <label>Recorded market<select aria-label="Recorded market" value={market} onChange={e=>{clearLookup();setMarket(e.target.value);}}><option value="predictions">Prediction markets</option><option value="stocks">Stocks</option><option value="crypto">Crypto</option><option value="penny">Pink sheets</option><option value="sports">Sports</option></select></label>
        <label className="history-instrument">Exact recorded instrument<input required maxLength={240} value={symbol} onChange={e=>{clearLookup();setSymbol(e.target.value);}} placeholder="Recorded ticker or full market question"/></label>
        <label>From (UTC, inclusive)<input required type="datetime-local" step="0.001" value={from} onChange={e=>{clearLookup();setFrom(e.target.value);}}/></label>
        <label>To (UTC, exclusive)<input required type="datetime-local" step="0.001" value={to} onChange={e=>{clearLookup();setTo(e.target.value);}}/></label>
        <label className="history-instrument">Recorded identity filter (optional)<input maxLength={400} value={identity} onChange={e=>{clearLookup();setIdentity(e.target.value);}} placeholder="Stable source reference from a saved snapshot"/></label>
        <label>Rows per page<input type="number" min="1" max="100" step="1" value={pageSize} onChange={e=>{clearLookup();setPageSize(e.target.value);}}/></label>
        <button type="submit" className="btn">{busy?"Loading…":"Find recorded snapshots"}</button>
      </fieldset>
    </form></details>
    <p className="history-note">UTC only · up to 366 days per lookup · bounded pages · no broker connection or record changes.</p>

    {error&&<p role="alert" className="history-warning">{error}</p>}
    {lookup&&<div className="history-results" aria-live="polite">
      {saved&&lookup&&pages===0&&<button type="button" className="btn" disabled={busy} onClick={()=>void load(false,true)}>Load timeline for this range</button>}<p>{rows.length} recorded observations loaded, oldest first in the searched range. The selected point is from this loaded page; the originating score may not be loaded. History may be incomplete.</p><details className="history-advanced"><summary>Coverage and retrieval details</summary><p>{scanned} rows scanned · {pages}/{MAX_PAGES} pages. {coverage}</p>{retrievedAt&&<p>Records retrieved: {utc(retrievedAt)}. Retrieval is separate from the recorded timestamps.</p>}</details>
      {!rows.length&&<p>No identified records in this page. {next?"Try the next page or narrow the range.":"Check the exact instrument, identity and UTC bounds; missing records are not a zero change."}</p>}
      {rows.length>0&&<><RecordedHistoryChart rows={rows} busy={busy} onCompare={(a,b)=>{setBeforeId(a);setAfterId(b);void compare(a,b);}}/><details className="history-compare-options"><summary>Compare two observations</summary><div className="history-selection">
        <label>Earlier snapshot<select aria-label="Earlier snapshot" disabled={busy} value={beforeId} onChange={e=>{setBeforeId(e.target.value);setComparison(null);}}><option value="">Select recorded snapshot</option>{rows.map(row=><option key={row.id} value={row.id}>{utc(row.recordedAt)} · {number(row.score)} · {row.engineVersion??"Unknown version"}</option>)}</select></label>
        <label>Later snapshot<select aria-label="Later snapshot" disabled={busy} value={afterId} onChange={e=>{setAfterId(e.target.value);setComparison(null);}}><option value="">Select recorded snapshot</option>{rows.map(row=><option key={row.id} value={row.id}>{utc(row.recordedAt)} · {number(row.score)} · {row.engineVersion??"Unknown version"}</option>)}</select></label>
        <button type="button" className="btn" disabled={busy||!beforeId||!afterId} onClick={()=>void compare()}>Compare recorded snapshots</button>
      </div></details></>}
      {next&&<button type="button" className="btn" disabled={busy||pages>=MAX_PAGES} onClick={()=>void load(true)}>Load next page</button>}
      {next&&pages>=MAX_PAGES&&<p>Page budget reached. Narrow the UTC range to continue; history has not been exhausted.</p>}
    </div>}
    {comparison&&<div className="history-comparison" aria-live="polite">
      <header><h4>Stored score change: <strong>{movement(comparison.delta)}</strong></h4><p>{comparison.explanation}</p></header>
      <p><a href={replayComparisonLink(window.location.pathname,lookup??"",comparison.before.id,comparison.after.id)}>Reopen this recorded comparison</a> · Bookmark this link to revisit the same recorded IDs. Store immutability is not guaranteed.</p>
      {comparison.reasons.length>0&&<ul className="history-warning">{comparison.reasons.map(reason=><li key={reason}>{reason}</li>)}</ul>}
      <div className="history-pair">{[comparison.before,comparison.after].map((s,i)=><article key={`${i}:${s.id}`}><h4>{i===0?"Earlier selection":"Later selection"}</h4><strong className="history-score">{number(s.score)}<small>/100 stored score</small></strong><p>Evidence confidence: {number(s.evidenceConfidence)}/100</p><p>Recorded stance: {s.stance??"Unknown"}</p><time dateTime={s.recordedAt}>{utc(s.recordedAt)}</time><details><summary>Record details and timing</summary><TimingLimits snapshot={s}/><dl><dt>Model version</dt><dd>{s.engineVersion??"Unknown"}</dd><dt>Recorded identity</dt><dd>{s.market??"Unknown"} · {s.identityProvider??"Unknown provider"} · {s.identity??"Unknown"}</dd><dt>Snapshot ID</dt><dd>{s.id}</dd></dl></details>{!s.factors.length&&<p className="history-warning">Original factor evidence unavailable.</p>}{s.factors.some(f=>f.duplicateKey)&&<p className="history-warning">Some factor identities are missing or duplicated; their changes remain unknown.</p>}{s.evidenceTruncated&&<p className="history-warning">Factor evidence is bounded; completeness unknown.</p>}</article>)}</div>
      {!comparison.factors.length&&<p className="history-warning">No identified factor records are available for comparison. Factor changes remain unknown.</p>}<div className="history-factor-scroll" tabIndex={0} role="region" aria-label="Recorded factor comparison"><table><caption>Side-by-side recorded factors · values are not causal attribution</caption><thead><tr><th scope="col">Recorded factor</th><th scope="col">Earlier</th><th scope="col">Later</th><th scope="col">Delta</th></tr></thead><tbody>{comparison.factors.map(f=><tr key={f.key}><th scope="row">{f.label}</th><td>{number(f.before?.score??null)}</td><td>{number(f.after?.score??null)}</td><td>{movement(f.delta)}{f.status!=="recorded-values"&&<small>Missing/incompatible evidence</small>}</td></tr>)}</tbody></table></div>
      <details className="history-audit"><summary>Provenance and timing limits</summary><p>{comparison.limitation}</p>{comparison.factors.map(f=><details key={f.key}><summary>{f.label} · {f.before?.evidenceKind??"Unknown"} → {f.after?.evidenceKind??"Unknown"}</summary><div className="history-pair"><Provenance factor={f.before} recordedAt={comparison.before.recordedAt}/><Provenance factor={f.after} recordedAt={comparison.after.recordedAt}/></div></details>)}</details>
    </div>}
    <p className="history-note">Recorded model views, not outcome probabilities. Missing history is unknown. Source timing and completeness are not established.</p><details className="history-advanced"><summary>History limitations</summary><p className="history-note">Original immutable history is not established by this store. Evidence may have been refreshed after its recorded timestamp. Factor deltas do not establish upstream events, causality, forecast accuracy or strict as-of availability. Missing values remain unknown.</p></details>
    <a href={new URLSearchParams(window.location.search).get("replay")==="history"?`${window.location.pathname}#research-evidence`:"#research-evidence"} onClick={()=>revealWorkspaceSection("#research-workspace")}>Open Evidence Desk for current research</a>
    <details className="history-pilot"><summary>One-market historical pilot readiness</summary><p>EUR/USD or gold can be considered only after historical-data usage rights, stable instrument identity, upstream provenance and UTC coverage are validated. No rights-cleared dataset or source-event completeness has been established here. No live broker integration, trading or routing is included.</p></details>
  </section>;
}
