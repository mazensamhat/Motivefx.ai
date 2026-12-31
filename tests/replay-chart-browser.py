"""Replay-only compiled fixture. No notifications, devices or real accounts."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('layout',ROOT/'tests/responsive-layout.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
OUT=ROOT/'test-results/replay-chart';OUT.mkdir(parents=True,exist_ok=True)
r.RESP['/api/intel/track-record']=dict(generatedAt='2026-12-31T00:00:00Z',snapshotCount=3,pendingOutcomes=0,resolvedOutcomes=0,minimumResolvedForScore=30,readiness='COLLECTING_OUTCOMES',score=None,note='Controlled fixture',replay=[])
rows=[]
for i,(t,score,desk) in enumerate([('10:27:34.921',66,80),('12:37:07.216',63,70),('12:59:43.783',59,55)]):
 rows.append(dict(id=f'qa-{i}',recordedAt=f'2026-10-14T{t}Z',symbol='QA recorded research',score=score,evidenceConfidence=65,stance='Mild Constructive',engineVersion='QA-V4',identity='qa-stable',identityProvider='QA model',market='predictions',factors=[dict(key=k,label=k,score=v,sourceType='MODEL',provider='QA model',timing='unknown',observedAt=None,fetchedAt=None,sourceReference='qa-stable',simulation=False,derived=True,evidenceKind='Model output',duplicateKey=False) for k,v in [('desk',desk),('sources',50),('risk',55),('flow',67),('narrative',50),('freshness',80)]],evidenceTruncated=False))
init='''(()=>{const rows=ROWS;const original=window.fetch;window.__replayCalls=[];window.fetch=async(u,o)=>{const url=new URL(String(u),'https://local.qa');if(url.pathname==='/api/intel/replay'){window.__replayCalls.push(url.search);const a=rows.find(r=>r.id===url.searchParams.get('beforeId')),b=rows.find(r=>r.id===url.searchParams.get('afterId'));if(a&&b)return Response.json({retrievedAt:'2026-12-31T00:00:00Z',comparison:{before:a,after:b,compatible:true,reasons:[],delta:b.score-a.score,explanation:'Controlled recorded fixture comparison',limitation:'QA fixture: strict as-of not established.',factors:a.factors.map((f,i)=>({key:f.key,label:f.label,before:f,after:b.factors[i],delta:b.factors[i].score-f.score,status:'recorded-values'}))}});if(window.__qaDelay){const n=++window.__qaDelayCount;if(n===1)await new Promise(resolve=>window.__releaseOld=resolve);return Response.json({snapshots:n===1?rows.slice(0,1):rows,scanned:3,pageSize:50,hasMore:false,nextCursor:null,limitation:"Controlled delayed fixture",retrievedAt:"2026-12-31T00:00:00Z"});}return Response.json({snapshots:rows,scanned:3,pageSize:50,hasMore:false,nextCursor:null,limitation:'Only three controlled fixture observations.',retrievedAt:'2026-12-31T00:00:00Z'});}return original(u,o);};localStorage.setItem('motivefx_theme','dark');})();'''.replace('ROWS',json.dumps(rows))
entry='?replay=history&replay_market=predictions&replay_symbol=QA&replay_from=2026-10-14T00:00:00Z&replay_to=2026-10-15T00:00:00Z&replay_before=qa-0&replay_after=qa-2#v2-track-record'
reports=[]
with sync_playwright() as p:
 opts=dict(headless=True,args=['--no-sandbox'])
 if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**opts)
 for width in [320,390,1440]:
  ctx,page,errors=r.render(browser,width,'web',open_tools=False,entry_hash=entry,ready_selector='body',extra_init=init)
  page.locator('.history-chart').wait_for()
  assert 'Stored score change: -7' in page.locator('.historical-replay').inner_text()
  assert page.locator('.history-chart-point').count()==2
  page.get_by_role('button',name='Load timeline for this range',exact=True).click()
  page.wait_for_function("document.querySelectorAll('.history-chart-point').length===3")
  assert 'Stored score change: -7' in page.locator('.historical-replay').inner_text()
  calls=len(page.evaluate('window.__replayCalls'))
  picker=page.get_by_label('Select recorded timestamp',exact=True)
  picker.select_option('qa-0')
  assert page.get_by_role('button',name='Open factor details and compare with prior',exact=True).is_disabled()
  picker.select_option('qa-1')
  assert '63/100' in ''.join(page.locator('.history-chart-kpis').inner_text().split())
  assert len(page.evaluate('window.__replayCalls'))==calls
  page.get_by_role('button',name='Evidence confidence · squares',exact=True).click()
  assert page.locator('.history-chart-point rect').count()==3
  page.get_by_role('button',name='Stored score · circles',exact=True).click()
  page.get_by_role('button',name='Open factor details and compare with prior',exact=True).click()
  page.get_by_text('Stored score change: -3',exact=True).wait_for()
  assert len(page.evaluate('window.__replayCalls'))==calls+1
  page.locator('.history-compare-options > summary').click()
  for a,b,delta in [('qa-1','qa-2','-4'),('qa-0','qa-2','-7')]:
   page.get_by_label('Earlier snapshot',exact=True).select_option(a);page.get_by_label('Later snapshot',exact=True).select_option(b);page.get_by_role('button',name='Compare recorded snapshots',exact=True).click();page.get_by_text('Stored score change: '+delta,exact=True).wait_for()
  page.locator('.history-chart-point').first.focus();page.keyboard.press('ArrowRight');assert page.locator('.history-chart-point').nth(1).evaluate('(e)=>e===document.activeElement')
  assert page.locator('.history-chart').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2')
  page.get_by_role('button',name='Focus visible values',exact=True).click()
  assert '50–75 focused scale' in page.locator('.history-chart-scale').inner_text()
  assert len(page.evaluate('window.__replayCalls'))==calls+3
  page.get_by_role('button',name='Reset to 0–100',exact=True).click()
  assert '0–100 full scale' in page.locator('.history-chart-scale').inner_text()
  page.locator('.history-chart').screenshot(path=str(OUT/f'chart-{width}.png'))
  if width==1440:
   page.evaluate('window.__qaDelay=true;window.__qaDelayCount=0')
   page.locator('.historical-replay form').evaluate('(e)=>e.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}))')
   page.wait_for_function('window.__qaDelayCount===1')
   page.locator('.historical-replay form').evaluate('(e)=>e.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}))')
   page.wait_for_function('window.__qaDelayCount===2')
   page.wait_for_function("document.querySelectorAll('.history-chart-point').length===3")
   page.evaluate('window.__releaseOld()')
   page.wait_for_timeout(100)
   assert page.locator('.history-chart-point').count()==3
  assert not errors,errors
  reports.append(dict(width=width,points=3,comparisons=[-3,-4,-7],pointSelectionRequests=0,explicitCompareRequests=1,data='Controlled fixtures, not production capture'))
  ctx.close()
 # A contextual instrument link cannot identify a clicked observation beyond the loaded first page.
 from datetime import datetime,timedelta,timezone
 many=[{**rows[0], 'id':f'page-{i}','recordedAt':(datetime(2026,10,1,tzinfo=timezone.utc)+timedelta(hours=i)).isoformat().replace('+00:00','Z'),'score':40+i} for i in range(51)]
 paged_init=init.replace(json.dumps(rows),json.dumps(many)).replace("snapshots:rows,scanned:3,pageSize:50,hasMore:false,nextCursor:null","snapshots:rows.slice(0,50),scanned:50,pageSize:50,hasMore:true,nextCursor:'qa-next'")
 ctx,page,errors=r.render(browser,390,'web',False,entry_hash='?replay=history&replay_market=predictions&replay_symbol=QA&replay_from=2026-10-01T00:00:00Z&replay_to=2026-12-31T00:00:00Z#v2-track-record',ready_selector='body',extra_init=paged_init)
 page.wait_for_function("document.querySelectorAll('.history-chart-point').length===50")
 assert 'not an exact clicked observation' in page.locator('.historical-replay').inner_text()
 assert 'originating score may not be loaded' in page.locator('.historical-replay').inner_text()
 assert page.get_by_label('Select recorded timestamp',exact=True).input_value()=='page-49'
 assert len(page.evaluate('window.__replayCalls'))==1
 assert page.get_by_role('button',name='Load next page',exact=True).is_visible()
 assert not errors,errors
 ctx.close()
 browser.close()
(OUT/'report.json').write_text(json.dumps(reports,indent=2));print('PASS',reports)
