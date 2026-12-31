import {ScoreHistoryLink} from "./ScoreHistoryLink";
import {useEffect,useRef,useState} from "react";
import {apiGet,apiPost} from "../lib/api";
import {useAuth} from "../hooks/useAuth";
import {researchCsv,type SavedResearch} from "../../../packages/shared/src/saved-research";
import {RESEARCH_MARKETS,type ResearchEvidence} from "../../../packages/shared/src/research-missions";
const date=(value:string|null)=>value?new Date(value).toLocaleString():"Not provided";
const marketLabel:Record<string,string>={all:"All markets",trades:"Stocks",penny:"Pink Sheets",crypto:"Crypto",betting:"Sports",predictions:"Predictions"};
export function SavedResearchDesk({current}:{current:ResearchEvidence|null}){
  const {user,isAuthenticated,openAuth}=useAuth();const owner=user?.userId??"anonymous",account=useRef(owner);account.current=owner;
  const [state,setState]=useState<{owner:string;records:SavedResearch[]}|null>(null),[error,setError]=useState<string|null>(null),[busy,setBusy]=useState(false),[selected,setSelected]=useState<string[]>([]);
  const [query,setQuery]=useState(""),[market,setMarket]=useState("all");
  const records=state?.owner===owner?state.records:[];
  const search=query.trim().toLowerCase();
  const visible=records.filter(({evidence:e})=>(market==="all"||e.market===market)&&
    [e.symbol,e.summary,e.provider,e.invalidatedBy,...e.limitations].join(" ").toLowerCase().includes(search));
  async function load(){const who=owner;setBusy(true);setError(null);try{const data=await apiGet<{records:SavedResearch[]}>("/intel/research");if(account.current===who)setState({owner:who,records:data.records});}catch(e){if(account.current===who)setError(e instanceof Error?e.message:"Saved research unavailable.");}finally{if(account.current===who)setBusy(false);}}
  useEffect(()=>{account.current=owner;setState(null);setSelected([]);setQuery("");setMarket("all");setError(null);setBusy(false);if(isAuthenticated)void load();return()=>{account.current="unmounted";};},[owner,isAuthenticated]);
  async function change(body:Record<string,unknown>){if(busy)return;const who=owner;setBusy(true);setError(null);try{const data=await apiPost<{records:SavedResearch[]}>("/intel/research",body);if(account.current===who){setState({owner:who,records:data.records});setSelected(ids=>ids.filter(id=>data.records.some(r=>r.id===id)));}}catch(e){if(account.current===who)setError(e instanceof Error?e.message:"Research could not be saved.");}finally{if(account.current===who)setBusy(false);}}
  const comparing=records.filter(r=>selected.includes(r.id));
  function download(format:"json"|"csv"){
    const rows=comparing.length?comparing:records;
    const content=format==="csv"?researchCsv(rows):JSON.stringify({exportedAt:new Date().toISOString(),notice:"Saved research copies, not current evidence or independently verified records.",records:rows},null,2);
    const url=URL.createObjectURL(new Blob([content],{type:format==="csv"?"text/csv;charset=utf-8":"application/json"}));
    const link=document.createElement("a");link.href=url;link.download=`motivefx-research.${format}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="research-saved" aria-label="Saved research"><div className="research-section-title"><div><h3>Saved research & comparisons</h3><p>Keep up to 20 evidence copies. Recorded freshness describes the original snapshot, not its status now. These copies do not establish independent verification.</p></div></div>
    {!isAuthenticated?<button type="button" className="research-secondary" onClick={()=>openAuth("login")}>Sign in to save research</button>:<>
    <div className="research-actions"><button type="button" disabled={!current||busy||state?.owner!==owner} onClick={()=>void change({action:"save",evidence:current})}>Save selected evidence copy</button><button type="button" disabled={busy} onClick={()=>void load()}>Refresh saved copies</button><button type="button" disabled={!records.length} onClick={()=>download("json")}>Export JSON</button><button type="button" disabled={!records.length} onClick={()=>download("csv")}>Export CSV</button></div>
    {error&&<p role="alert" className="research-notice">{error} Existing copies have not been cleared.</p>}{busy&&<p role="status">Checking saved research...</p>}
    {state?.owner===owner&&!records.length&&<p>No saved evidence copies yet.</p>}
    <div className="research-filters">
      <label><input type="search" aria-label="Search saved research" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Find a symbol, source or evidence"/></label>
      <select aria-label="Saved research market" value={market} onChange={event=>setMarket(event.target.value)}>{RESEARCH_MARKETS.map(value=><option key={value} value={value}>{marketLabel[value]??value}</option>)}</select>
    </div>
    {!!records.length&&<p className="research-caption" role="status">{visible.length} of {records.length} saved copies shown · {comparing.length} selected across all filters. <button type="button" disabled={!selected.length} onClick={()=>setSelected([])}>Clear selection</button></p>}
    {!!records.length&&!visible.length&&<p>No saved copies match these filters. Try another market or search term.</p>}
    <div className="research-saved-list">{visible.map(row=><article key={row.id}><label><input type="checkbox" checked={selected.includes(row.id)} disabled={!selected.includes(row.id)&&selected.length>=3} onChange={()=>setSelected(ids=>ids.includes(row.id)?ids.filter(id=>id!==row.id):[...ids,row.id])}/><strong>{row.evidence.symbol}</strong> · {row.evidence.provider}</label><ScoreHistoryLink market={row.evidence.market} symbol={row.evidence.symbol} recordedAt={row.savedAt}/><small>Observed {date(row.evidence.observedAt)} · Saved {date(row.savedAt)}</small><button type="button" disabled={busy} onClick={()=>{if(window.confirm("Remove this saved research copy? Export it first if you need to keep it."))void change({action:"remove",id:row.id});}}>Remove copy</button></article>)}</div>
    {!!records.length&&<p className="research-caption">Select up to three copies to compare. Exports include selected copies across all filters, or all saved copies when none are selected.</p>}
    {comparing.length>0&&<div className="research-comparison" role="region" aria-label="Evidence comparison" tabIndex={0}><table><caption>Saved evidence comparison — historical copies</caption><thead><tr><th>Recorded field</th>{comparing.map(r=><th key={r.id}>{r.evidence.symbol} <ScoreHistoryLink market={r.evidence.market} symbol={r.evidence.symbol} recordedAt={r.savedAt}/></th>)}</tr></thead><tbody>{["summary","provider","observedAt","kind","freshness","score","risk","limitations","invalidatedBy"].map(key=><tr key={key}><th>{({observedAt:"Observed at",freshness:"Freshness when saved",score:"Model score /100",invalidatedBy:"What could change the view"} as Record<string,string>)[key]??key}</th>{comparing.map(r=>{const v=r.evidence[key as keyof ResearchEvidence];return <td key={r.id}>{Array.isArray(v)?v.join("; "):v==null?"Unavailable":String(v)}</td>;})}</tr>)}</tbody></table></div>}
    </>}
  </section>;
}
