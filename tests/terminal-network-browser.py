"""Compiled terminal failure/recovery fixture. No real account, device, provider or notification calls."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('network_layout',ROOT/'tests/responsive-layout.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
r.RESP['/api/intel/track-record']=dict(generatedAt='2026-12-31T00:00:00Z',snapshotCount=0,pendingOutcomes=0,resolvedOutcomes=0,minimumResolvedForScore=30,score=None,replay=[],readiness='COLLECTING_OUTCOMES',note='Controlled QA fixture')
OUT=ROOT/'test-results/terminal-network';OUT.mkdir(parents=True,exist_ok=True)
script="""(()=>{
 const mode=MODE,original=window.fetch,realTimeout=window.setTimeout;
 window.setTimeout=(fn,ms,...args)=>realTimeout(fn,ms===25000?100:ms,...args);
 localStorage.setItem('motivefx_access_token','qa-old');localStorage.setItem('motivefx_refresh_token','qa-refresh');
 window.__networkReads=[];window.__networkErrors=[];
 window.fetch=async(u,o)=>{const url=new URL(String(u),'https://local.qa');
 if(url.pathname==='/api/client-error'){window.__networkErrors.push(JSON.parse(o.body));return Response.json({ok:true},{status:202});}
 if(url.pathname==='/api/terminal-auth/refresh'){window.__networkReads.push('refresh');
  if(mode==='timeout')return new Promise((resolve,reject)=>{const fail=()=>reject(new DOMException('QA timeout','AbortError'));if(o.signal.aborted)fail();else o.signal.addEventListener('abort',fail);});
  if(mode==='offline')throw new TypeError('QA offline');
  if(mode==='unavailable')return Response.json({},{status:503});
  if(mode==='malformed')return Response.json({accessToken:null});
  if(mode==='rejected')return Response.json({},{status:401});
  return Response.json({accessToken:'qa-new',refreshToken:'qa-next'});
 }
 if(url.pathname==='/api/intel/replay'){window.__networkReads.push('history');
  if(mode==='body-timeout'||mode==='error-body-timeout')return {status:mode==='body-timeout'?200:503,ok:mode==='body-timeout',json:()=>new Promise(()=>{})};
  if(mode==='invalid-body')return new Response('PRIVATE body fixture',{status:200});
  if(window.__networkReads.length===1)return Response.json({},{status:401});
  return Response.json({snapshots:[],scanned:0,pageSize:50,hasMore:false,nextCursor:null,limitation:'Controlled QA',retrievedAt:'2026-12-31T00:00:00Z'});
 }return original(u,o);
 };
})();"""
entry='?replay=history&replay_market=stocks&replay_symbol=QA-ONLY&replay_from=2026-10-01T00:00:00Z&replay_to=2026-10-02T00:00:00Z#v2-track-record'
reports=[]
with sync_playwright() as p:
 opts=dict(headless=True,args=['--no-sandbox'])
 if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**opts)
 for mode in ['timeout','offline','unavailable','malformed','rejected','success','body-timeout','error-body-timeout','invalid-body']:
  ctx,page,errors=r.render(browser,390,'web',False,entry_hash=entry,ready_selector='body',extra_init=script.replace('MODE',json.dumps(mode)))
  panel=page.locator('.historical-replay')
  try:panel.wait_for(timeout=5000)
  except Exception:raise AssertionError(dict(mode=mode,errors=errors,text=page.locator('body').inner_text()[:1500],calls=page.evaluate('window.__qaRequests'),network=page.evaluate('window.__networkReads')))
  if mode=='success':page.get_by_text('No identified records in this page.',exact=False).wait_for()
  else:panel.get_by_role('alert').wait_for()
  values=page.evaluate("({access:localStorage.getItem('motivefx_access_token'),refresh:localStorage.getItem('motivefx_refresh_token'),reads:window.__networkReads,events:window.__networkErrors})")
  assert values['reads']==(['history','refresh','history'] if mode=='success' else ['history'] if mode in ['body-timeout','error-body-timeout','invalid-body'] else ['history','refresh']),values
  assert values['refresh']==('qa-next' if mode=='success' else None if mode=='rejected' else 'qa-refresh'),values
  if mode not in ['success','rejected']:
   assert values['events'][0]['requestContext']==dict(operation='history',method='GET',phase='body' if mode in ['body-timeout','error-body-timeout','invalid-body'] else 'refresh')
   assert 'qa-refresh' not in json.dumps(values['events']) and 'QA-ONLY' not in json.dumps(values['events']) and 'PRIVATE body fixture' not in json.dumps(values['events'])
  else:assert not values['events']
  assert not errors,errors
  if mode=='timeout':panel.screenshot(path=str(OUT/'timeout-fixture-390.png'))
  reports.append(dict(mode=mode,expectedSessionPreserved=mode!='rejected',requestCount=len(values['reads']),data='Controlled fixture, not signed-in production'))
  ctx.close()
 browser.close()
(OUT/'report.json').write_text(json.dumps(reports,indent=2),encoding='utf-8');print('PASS',reports)
