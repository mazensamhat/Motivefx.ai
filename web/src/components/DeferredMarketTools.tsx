import {useEffect,useRef,useState,type ReactNode} from "react";

const advancedSections = new Set([
  "#v2-picks", "#v2-signals", "#opportunity-radar", "#v2-since-away",
  "#v2-portfolio-intelligence", "#v2-discover", "#v2-market-close",
  "#v2-track-record", "#v2-pro-intelligence", "#phase2-intel",
]);

/** Mount advanced tools on demand; retain mounted state after collapsing. */
export function DeferredMarketTools({children}:{children:ReactNode}) {
  const details=useRef<HTMLDetailsElement>(null);
  const [loaded,setLoaded]=useState(()=>advancedSections.has(window.location.hash));
  useEffect(()=>{
    const reveal=()=>{
      if (!advancedSections.has(window.location.hash)) return;
      setLoaded(true);
      if (details.current) details.current.open=true;
    };
    reveal();
    window.addEventListener("hashchange",reveal);
    return()=>window.removeEventListener("hashchange",reveal);
  },[]);
  return <details ref={details} className="research-legacy-tools" id="research-market-tools"
    onToggle={event=>{if(event.currentTarget.open)setLoaded(true);}}>
    <summary>Market tools &amp; advanced intelligence <span>Signals, scanner, portfolio, track record</span></summary>
    {loaded&&<div className="research-legacy-content">{children}</div>}
  </details>;
}
