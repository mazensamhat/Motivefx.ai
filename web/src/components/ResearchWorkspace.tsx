import {ScoreHistoryLink} from "./ScoreHistoryLink";
import {lazy,Suspense,useEffect,useMemo,useRef,useState} from "react";
import {ArrowRight,ArrowUpRight,BookOpen,Check,ChevronRight,Compass,FileText,Flag,Focus,Pause,Play,Plus,Search,ShieldCheck,X} from "lucide-react";
import {useAuth} from "../hooks/useAuth";
import {apiPost} from "../lib/api";
import type {HomeBriefing,HomeOpportunity,TabId} from "../types";
import {evidenceFromOpportunity,matchingMissionEvidence,RESEARCH_MARKETS,safeResearchUrl,type ResearchEvidence,type ResearchMission} from "../../../packages/shared/src/research-missions";
import {collectEvidenceDesk,evidenceDeskKey,filterDeskEvidence} from "../../../packages/shared/src/evidence-desk";
import "../styles/research-workspace.css";
import {SavedResearchDesk} from "./SavedResearchDesk";
import {FeatureGate} from "./FeatureGate";
const WatchAgents=lazy(()=>import("./MotiveV2TrustLayer").then(m=>({default:m.MotiveWatchAgents})));
type Pane="today"|"missions"|"evidence";
const marketName:Record<string,string>={all:"All markets",trades:"Stocks",penny:"Pink Sheets",crypto:"Crypto",betting:"Sports",predictions:"Predictions"};
const paneFromHash=():Pane=>["#research-missions","#research-watches","#v2-watch-agents"].includes(window.location.hash)?"missions":window.location.hash==="#research-evidence"?"evidence":"today";
const stamp=(value:string|null)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString([], {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"Time not provided";
const statusLabel=(mission:ResearchMission)=>Date.parse(mission.expiresAt)<=Date.now()&&mission.status!=="completed"?"expired":mission.status;
export function ResearchWorkspace({briefing:b,onReview,onNavigate,onPrefsChanged}:{onPrefsChanged?:()=>void;briefing:HomeBriefing;onReview:(item:HomeOpportunity)=>void;onNavigate:(tab:TabId)=>void}){
  const {user,isAuthenticated,openAuth}=useAuth();const owner=user?.userId??"anonymous";
  const ownerRef=useRef(owner);ownerRef.current=owner;
  const mounted=useRef(true);const pendingRef=useRef(false);const questionRef=useRef<HTMLTextAreaElement>(null);
  const [watches,setWatches]=useState(()=>["#research-watches","#v2-watch-agents"].includes(window.location.hash));
  const [pane,setPane]=useState<Pane>(paneFromHash),[form,setForm]=useState(false),[question,setQuestion]=useState(""),[terms,setTerms]=useState(""),[market,setMarket]=useState("all"),[days,setDays]=useState("14");
  const [pending,setPending]=useState(false),[error,setError]=useState<string|null>(null),[local,setLocal]=useState<{owner:string;missions:ResearchMission[]}|null>(null);
  const [missionId,setMissionId]=useState<string|null>(null),[selected,setSelected]=useState<string|null>(null),[query,setQuery]=useState(""),[filter,setFilter]=useState("all");
  const version=JSON.stringify(b.researchMissions??[]);
  useEffect(()=>{setLocal(null);},[owner,version]);
  useEffect(()=>{setSelected(null);setMissionId(null);setQuery("");setFilter("all");},[owner]);
  useEffect(()=>{mounted.current=true;const change=()=>{setPane(paneFromHash());setWatches(["#research-watches","#v2-watch-agents"].includes(window.location.hash));};window.addEventListener("hashchange",change);return()=>{mounted.current=false;window.removeEventListener("hashchange",change);};},[]);
  useEffect(()=>{if(form)questionRef.current?.focus();},[form]);
  const missions=local?.owner===owner?local.missions:b.researchMissions??[];
  const evidence=useMemo(()=>b.opportunities.map(evidenceFromOpportunity).filter((item):item is ResearchEvidence=>!!item),[b.opportunities]);
  const relevantIds=new Set([...(b.personalized?.radarHits??[]).map(item=>item.id),...missions.filter(m=>m.status==="active").flatMap(m=>matchingMissionEvidence(m,evidence).map(e=>e.id))]);
  const ranked=[...b.opportunities].sort((a,z)=>(z.priorityReasons?.length??Number(relevantIds.has(z.id)))-(a.priorityReasons?.length??Number(relevantIds.has(a.id)))||(z.rankingScore??z.confidence)-(a.rankingScore??a.confidence));
  const deskEntries=useMemo(()=>collectEvidenceDesk(evidence,isAuthenticated?missions:[]),[evidence,missions,isAuthenticated]);
  const visible=filterDeskEvidence(deskEntries,query,filter);
  const focusedEntry=visible.find(item=>item.key===selected)??visible[0]??null;
  const focused=focusedEntry?.evidence??null;
  const historical=focusedEntry?.origin==="mission";
  const currentOpportunity=focusedEntry?.origin==="brief"?b.opportunities.find(item=>item.id===focused?.id):undefined;
  const mission=missions.find(item=>item.id===missionId)??missions[0];
  const active=missions.filter(item=>statusLabel(item)==="active");
  const latest=missions.flatMap(m=>m.events.filter(e=>e.kind==="evidence").map(event=>({mission:m,event}))).sort((a,z)=>Date.parse(z.event.at)-Date.parse(a.event.at)).slice(0,3);
  const savedUnavailable=isAuthenticated&&b.researchMissionsStatus!=="available"&&local?.owner!==owner;
  function choose(value:Pane){setPane(value);setWatches(false);window.location.hash=`research-${value}`;}
  function start(item?:HomeOpportunity){choose("missions");setForm(true);setError(null);if(item){setQuestion(`Monitor ${item.symbol} for material changes and contradictory evidence.`.slice(0,400));setTerms(item.symbol.length>80?item.symbol.slice(0,80).replace(/\s+\S*$/,""):item.symbol);setMarket(item.module);}}
  async function change(body:Record<string,unknown>){
    if(!isAuthenticated){openAuth("login");return;}if(pendingRef.current)return;
    pendingRef.current=true;const account=owner;setPending(true);setError(null);
    try{const result=await apiPost<{missions:ResearchMission[]}>("/intel/missions",body);if(!Array.isArray(result.missions))throw Error("The server did not confirm the mission. Please retry.");
      if(mounted.current&&ownerRef.current===account){setLocal({owner:account,missions:result.missions});if(body.action==="create"){setForm(false);setQuestion("");setTerms("");setMissionId(result.missions[0]?.id??null);}}
    }catch(e){if(mounted.current&&ownerRef.current===account)setError(e instanceof Error?e.message:"Mission could not be saved.");}
    finally{pendingRef.current=false;if(mounted.current)setPending(false);}
  }
  function inspect(item:ResearchEvidence){setSelected(evidenceDeskKey(item));setQuery("");setFilter("all");choose("evidence");}
  const saved=b.moduleSummaries.reduce<number|null>((total,item)=>total==null||item.count==null?null:total+item.count,0);
  return <section className="research-shell" data-pane={pane} id="research-workspace" aria-label="Motive research workspace">
    <header className="research-hero"><div><p className="research-kicker">WORKSPACE / {pane==="today"?"OVERVIEW":pane==="missions"?"RESEARCH":"SOURCE INTELLIGENCE"}</p><h1>{pane==="today"?"Today":pane==="missions"?"Research Missions":"Evidence Desk"}</h1><p>{pane==="today"?`${b.greeting||"Your daily brief"}. Your interests, evidence, and open questions.`:pane==="missions"?"Focused questions. A continuing record of what changed.":"Inspect the source. Separate observation from interpretation."}</p></div><button type="button" className="research-primary" onClick={()=>start()}><Plus size={15}/> New mission</button></header>
    <nav className="research-tabs" aria-label="Research workspace"><button type="button" aria-current={pane==="today"?"page":undefined} onClick={()=>choose("today")}><Compass size={17}/>Today</button><button type="button" aria-current={pane==="missions"?"page":undefined} onClick={()=>choose("missions")}><Focus size={17}/>Research Missions <span>{savedUnavailable?"—":active.length}</span></button><button type="button" aria-current={pane==="evidence"?"page":undefined} onClick={()=>choose("evidence")}><BookOpen size={17}/>Evidence Desk</button><span className="research-snapshot">Snapshot · {stamp(b.marketData?.collectedAt??b.generatedAt)}</span></nav>
    {pane==="today"&&<div id="research-today">
      <div className="research-stats"><div><span>Your tracked positions</span><strong>{saved??"—"}</strong><small>{saved==null?"Saved data unavailable":"Across your market desks"}</small></div><div><span>Evidence in this brief</span><strong>{evidence.length}</strong><small>{evidence.filter(item=>item.freshness==="fresh").length} fresh observations</small></div><div><span>Active research missions</span><strong>{savedUnavailable?"—":active.length}</strong><small>{savedUnavailable?"Saved missions not confirmed":"Focused questions, ongoing context"}</small></div></div>
      <div className="research-today-grid"><div><div className="research-section-title"><div><span className="research-kicker">THE DAILY PERSPECTIVE</span><h2>What deserves your attention</h2></div><span className="research-pill">Personalized context</span></div>
        <article className="research-editorial"><span className="research-kicker">MARKET BRIEF</span><p>{b.topAiTip||"Your shared market snapshot is still loading."}</p><div><ShieldCheck size={14}/><span>Source quality and signal strength are different. Neither is a forecast probability.</span></div></article>
        <div className="research-section-title"><h3>Evidence worth opening</h3><button type="button" className="research-text-button" onClick={()=>choose("evidence")}>Explore the desk <ArrowRight size={15}/></button></div>
        <div className="research-feed">{ranked.slice(0,3).map((item,index)=>{const e=evidence.find(row=>row.id===item.id);return <article key={item.id}><span className="research-feed-index">0{index+1}</span><div><div className="research-row"><span className="research-kicker">{marketName[item.module]??item.module}</span><span className="research-pill">{relevantIds.has(item.id)?"On your radar":e?.kind==="derived"?"Derived proxy":"Market context"}</span></div><h3><button type="button" onClick={()=>e&&inspect(e)}>{item.symbol}</button></h3><p>{e?.summary??item.reasons?.[0]}</p>{!!item.priorityReasons?.length&&<small>{item.priorityReasons.join(" / ")}</small>}<div className="research-row"><small>{e?.provider??"Source unavailable"} · {e?.freshness??"unknown"}</small><button type="button" className="research-text-button" onClick={()=>e&&inspect(e)}>Examine evidence <ArrowUpRight size={15}/></button></div></div></article>;})}{!ranked.length&&<p className="research-empty">No verified observations are available in this brief yet. Missing coverage is shown below.</p>}</div>
      </div><aside className="research-rail"><div className="research-rail-title"><Focus size={18}/><h3>Your research, in motion</h3></div>{savedUnavailable?<p className="research-empty">Saved missions have not been confirmed. Refresh the brief to retry.</p>:active.length?active.slice(0,3).map(item=><button type="button" className="research-mission-preview" key={item.id} onClick={()=>{setMissionId(item.id);choose("missions");}}><span className="research-pill">{item.events.some(e=>e.kind==="evidence")?"Evidence recorded":"Awaiting evidence"}</span><strong>{item.question}</strong><small>{item.terms.join(" · ")}</small><ChevronRight size={15}/></button>):<div className="research-empty"><Focus size={28}/><h4>A question worth following?</h4><p>Give Motive a focused mission. Keep the sources, updates and unanswered questions together.</p><button type="button" className="research-secondary" onClick={()=>start()}>Create your first mission <Plus size={14}/></button></div>}
        <div className="research-coverage"><span className="research-kicker">COVERAGE, WITHOUT GUESSWORK</span>{(b.marketData?.coverage??[]).map(item=><div key={item.module}><span>{marketName[item.module]??item.module}</span><span>{item.available?"Available":"No feed items"}</span></div>)}<p>Checks use data already available in MotiveFX. A missing source is a gap, not a quiet market.</p></div>
      </aside></div>
      {!!latest.length&&<div className="research-recent"><div className="research-section-title"><h3>Latest mission updates</h3><small>Recorded evidence, not live execution</small></div>{latest.map(({mission:m,event})=><button type="button" key={event.id} onClick={()=>{setMissionId(m.id);choose("missions");}}><span>{stamp(event.at)}</span><strong>{m.question}</strong><span>{event.summary}</span><ArrowRight size={15}/></button>)}</div>}
    </div>}
    {pane==="missions"&&<section id="research-missions"><nav className="research-actions" aria-label="Research monitoring"><button type="button" aria-pressed={!watches} onClick={()=>choose("missions")}>Research questions</button><button type="button" aria-pressed={watches} onClick={()=>{setWatches(true);window.location.hash="research-watches";}}>Threshold watches</button><button type="button" onClick={()=>window.dispatchEvent(new CustomEvent("motivefx:open-alerts"))}>Open alert inbox</button></nav><p className="research-caption">Questions retain evidence history. Threshold watches deliver rule matches to your existing alert inbox. Both use the scheduled shared-data checks; neither executes trades.</p>{watches?<FeatureGate feature="push_notifications"><Suspense fallback={<p>Loading your saved watches...</p>}><WatchAgents briefing={b} onPrefsChanged={onPrefsChanged}/></Suspense></FeatureGate>:<><div className="research-section-title"><div><span className="research-kicker">A QUESTION. A CONTINUING RECORD.</span><h2>Research Missions</h2><p>Hourly shared-data checks. Up to six evidence updates daily across six saved missions.</p></div><button type="button" className="research-secondary" onClick={()=>{setForm(value=>!value);setError(null);}}>{form?<X size={16}/>:<Plus size={16}/>} {form?"Close form":"New research mission"}</button></div>
      {!isAuthenticated&&<p className="research-notice">Sign in to save missions and their evidence history. <button type="button" onClick={()=>openAuth("login")}>Sign in</button></p>}
      {error&&<p role="alert" className="research-notice">{error}</p>}
      {savedUnavailable&&<p className="research-notice">Saved missions are not confirmed yet. Existing missions have not been cleared.</p>}
      {form&&<form className="research-mission-form" onSubmit={event=>{event.preventDefault();void change({action:"create",mission:{question,terms:terms.split(",").map(x=>x.trim()).filter(Boolean),market,days:Number(days)}});}}><div><label htmlFor="mission-question">What would you like to understand?</label><textarea ref={questionRef} id="mission-question" required minLength={12} maxLength={400} value={question} onChange={event=>setQuestion(event.target.value)} placeholder="Watch my semiconductor interests for changes in demand and conflicting evidence."/><label htmlFor="mission-terms">Match any of these symbols or phrases</label><input id="mission-terms" required maxLength={480} value={terms} onChange={event=>setTerms(event.target.value)} placeholder="NVDA, semiconductors, export restrictions"/><small>Separate up to six terms with commas. Only these explicit terms are matched; the question is your research objective.</small></div><div><label htmlFor="mission-market">Market</label><select id="mission-market" value={market} onChange={event=>setMarket(event.target.value)}>{RESEARCH_MARKETS.map(value=><option key={value} value={value}>{marketName[value]}</option>)}</select><label htmlFor="mission-duration">Keep watching for</label><select id="mission-duration" value={days} onChange={event=>setDays(event.target.value)}><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option></select><p>Shared evidence only. No additional AI searches, new data subscriptions, or execution actions.</p><button className="research-primary" type="submit" disabled={pending}>{pending?"Saving…":isAuthenticated?"Save research mission":"Sign in to save"}<ArrowRight size={16}/></button></div></form>}
      <div className="research-missions-grid"><div className="research-mission-list">{missions.map(item=><button type="button" key={item.id} aria-pressed={mission?.id===item.id} onClick={()=>setMissionId(item.id)}><span className="research-row"><span className="research-pill">{statusLabel(item)}</span><small>{marketName[item.market]}</small></span><strong>{item.question}</strong><small>{item.terms.join(" · ")}</small><span className="research-row"><small>Ends {stamp(item.expiresAt)}</small><ChevronRight size={16}/></span></button>)}{!missions.length&&<div className="research-empty"><Focus size={27}/><h3>Your first mission starts with a question.</h3><p>Save an objective and explicit matching terms. Relevant fresh evidence is recorded during the existing hourly checks.</p></div>}</div><article className="research-mission-record">{mission?<><div className="research-row"><span className="research-kicker">MISSION RECORD</span><span className="research-pill">{statusLabel(mission)}</span></div><h3>{mission.question}</h3><p>Watching {mission.terms.join(", ")} · {marketName[mission.market]}</p><div className="research-actions">{["active","paused"].includes(statusLabel(mission))&&<><button type="button" disabled={pending} onClick={()=>void change({action:mission.status==="active"?"pause":"resume",id:mission.id})}>{mission.status==="active"?<Pause size={14}/>:<Play size={14}/>} {mission.status==="active"?"Pause":"Resume"}</button><button type="button" disabled={pending} onClick={()=>void change({action:"complete",id:mission.id})}><Check size={14}/>Complete</button></>}{["completed","expired"].includes(statusLabel(mission))&&<button type="button" disabled={pending} onClick={()=>void change({action:"remove",id:mission.id})}>Remove saved mission</button>}</div>
        <h4>Recent evidence history</h4><div className="research-timeline">{mission.events.map(event=><div key={event.id}><small>{stamp(event.at)}</small><p>{event.summary}</p>{event.evidence.map(item=><button type="button" key={item.id} onClick={()=>inspect(item)}><FileText size={15}/><span>{item.symbol}<small>{item.provider} · observed {stamp(item.observedAt)}</small></span><ArrowUpRight size={14}/></button>)}</div>)}</div><div className="research-notice">{matchingMissionEvidence(mission,evidence).length} matching item(s) in the current snapshot. Current matches become recorded history only when a scheduled check saves a material update. Recent history is bounded.</div></>:<p className="research-empty">Select a saved mission to examine its question and evidence record.</p>}</article></div>
    </>}</section>}
    {pane==="evidence"&&<section id="research-evidence">
      <div className="research-section-title"><div><span className="research-kicker">OPEN THE REASONING</span><h2>Evidence Desk</h2><p>Search the current brief and your recorded mission evidence. Historical copies retain their original source context.</p></div><span className="research-pill">Read-only research</span></div>
      <div className="research-filters">
        <label><Search size={17}/><input aria-label="Search evidence" value={query} onChange={event=>{setQuery(event.target.value);setSelected(null);}} placeholder="Find a symbol, source or mission"/></label>
        <select aria-label="Evidence market" value={filter} onChange={event=>{setFilter(event.target.value);setSelected(null);}}>{RESEARCH_MARKETS.map(value=><option key={value} value={value}>{marketName[value]}</option>)}</select>
      </div>
      <div className="research-evidence-grid">
        <div className="research-evidence-list">
          {visible.map(entry=>{const item=entry.evidence;return <button type="button" key={entry.key} aria-pressed={focusedEntry?.key===entry.key} onClick={()=>setSelected(entry.key)}>
            <span className="research-row"><span className="research-kicker">{marketName[item.market]??item.market}</span><span className="research-pill">{entry.origin==="mission"?"Mission record":item.kind==="derived"?"Proxy":item.freshness}</span></span>
            <strong>{item.symbol}</strong><p>{item.summary}</p><small>{entry.origin==="brief"?"Current brief":"Historical copy"} · {item.provider} · {stamp(item.observedAt)}</small>
          </button>;})}
          {!visible.length&&<p className="research-empty">No evidence matches this view. Try another market or search term.</p>}
        </div>
        <article className="research-evidence-detail">{focused?<>
          <div className="research-row"><span className="research-kicker">EVIDENCE FILE</span><span className="research-pill">{focused.kind==="derived"?"Derived proxy":focused.kind==="observed"?"Source observation":"Evidence type unavailable"}</span></div>
          <h3>{focused.symbol}</h3><p className="research-observation">{focused.summary}</p>
          <dl>
            <div><dt>Record context</dt><dd>{historical?"Historical mission record":"Current brief"}</dd></div>
            <div><dt>Reported source</dt><dd>{focused.provider}</dd></div>
            <div><dt>Observed</dt><dd>{stamp(focused.observedAt)}</dd></div>
            <div><dt>{historical?"Freshness when recorded":"Source freshness"}</dt><dd>{focused.freshness}</dd></div>
            <div><dt>Motive Signal</dt><dd>{focused.score==null?"Unavailable":`${focused.score}/100`} <small>Model context, not a win probability</small> <ScoreHistoryLink market={focused.market} symbol={focused.symbol} recordedAt={focusedEntry?.recordedAt}/></dd></div>
          </dl>
          {!!focusedEntry?.recordedIn.length&&<p className="research-caption">Recorded {stamp(focusedEntry.recordedAt)} · {focusedEntry.recordedIn.map(item=>item.question).join("; ")}. A recorded copy is not a new provider update or independent corroboration.</p>}
          <h4>Conflicting or missing evidence</h4><ul>{focused.limitations.map((item,index)=><li key={index}>{item}</li>)}</ul>
          <h4>What would change this view</h4><p>{focused.invalidatedBy}</p>
          {safeResearchUrl(focused.sourceUrl)?<a href={safeResearchUrl(focused.sourceUrl)} target="_blank" rel="noopener noreferrer">Open source reference <ArrowUpRight size={14}/></a>:<p className="research-caption">An original-record link was not supplied with this observation. The source label alone does not establish independent corroboration.</p>}
          {currentOpportunity&&<div className="research-actions"><button type="button" onClick={()=>onReview(currentOpportunity)}><BookOpen size={15}/>Full research detail</button><button type="button" onClick={()=>start(currentOpportunity)}><Flag size={15}/>Follow with a mission</button></div>}
        </>:<p className="research-empty">Select an observation to examine its provenance and limitations.</p>}</article>
      </div>
      <FeatureGate feature="decision_history"><SavedResearchDesk current={focused}/></FeatureGate>
    </section>}
    <footer className="research-footer"><span><ShieldCheck size={14}/>Your decisions stay yours.</span><button type="button" onClick={()=>onNavigate("stocks")}>Explore market desks <ArrowRight size={14}/></button></footer>
  </section>;
}
