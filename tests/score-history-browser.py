"""History navigation only: no notification, device or customer-data checks."""
from pathlib import Path
import importlib.util,json,os
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];spec=importlib.util.spec_from_file_location('layout',ROOT/'tests/responsive-layout.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
r.RESP['/api/intel/track-record']=dict(generatedAt='2026-12-31T00:00:00Z',snapshotCount=0,pendingOutcomes=0,resolvedOutcomes=0,minimumResolvedForScore=30,readiness='COLLECTING_OUTCOMES',score=None,note='Controlled fixture',replay=[])
r.RESP['/api/intel/replay']=dict(snapshots=[],scanned=0,pageSize=50,hasMore=False,nextCursor=None,limitation='Controlled empty history, not production coverage',retrievedAt='2026-12-31T00:00:00Z')
for market in ['trades','penny','crypto','betting','predictions']:
 r.RESP[f'/api/advisor/{market}/analyze']=dict(summary='Controlled fixture',recommendations=[dict(symbol='QA-SCORE',action='hold',confidence=62,headline='QA archived score context',reasoning='Controlled fixture only',reasons=['QA evidence'],signals=[],riskLevel='medium')],picks=[],deep_scans=[])
OUT=ROOT/'test-results/score-history';OUT.mkdir(parents=True,exist_ok=True)
reports=[]
with sync_playwright() as p:
 opts=dict(headless=True,args=['--no-sandbox'])
 if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**opts)
 for width in [320,390,1440]:
  ctx,page,errors=r.render(browser,width,'web',open_tools=False,ready_selector='body')
  header=page.locator('.workspace-header-right .score-history-link');header.wait_for()
  tested=[]
  for tab in ['home','stocks','crypto','penny','betting','predictions']:
   r.navigate(page,tab)
   assert header.is_visible(),tab
   q=parse_qs(urlparse(header.get_attribute('href')).query)
   if tab!='home':assert q['replay_market'][0]=={'betting':'sports'}.get(tab,tab)
   assert page.locator('.workspace-header').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2')
   if tab!='home':
    contextual=page.locator('.advisor-card .score-history-link').first
    contextual.wait_for()
    cq=parse_qs(urlparse(contextual.get_attribute('href')).query)
    assert cq['replay_market'][0]=={'betting':'sports'}.get(tab,tab) and cq['replay_symbol'][0]=='QA-SCORE'
    contextual.click();page.get_by_text('No identified records in this page.',exact=False).wait_for()
    assert page.get_by_label('Exact recorded instrument',exact=True).input_value()=='QA-SCORE'
    page.goto('https://local.qa/terminal/index.html');page.locator('.research-shell').wait_for()
   tested.append(tab)
  r.navigate(page,'home')
  tools=page.locator('#research-market-tools')
  if tools.get_attribute('open') is None:tools.locator(':scope > summary').click()
  assert page.locator('button .score-history-link').count()==0
  pick=page.locator('.home-pick-actions .score-history-link').first
  pick.wait_for();href=pick.get_attribute('href');q=parse_qs(urlparse(href).query);assert q.get('replay_symbol') and q.get('replay_market')
  pick.click();page.locator('.historical-replay').wait_for()
  page.get_by_text('No identified records in this page.',exact=False).wait_for()
  assert page.get_by_label('Exact recorded instrument',exact=True).input_value()==q['replay_symbol'][0]
  assert page.get_by_label('Recorded market',exact=True).input_value()==q['replay_market'][0]
  assert 'may not have been archived' in page.locator('.historical-replay').inner_text()
  assert page.locator('#history-lookup-options').get_attribute('open') is None
  range_href=page.get_by_role('link',name='7D',exact=True).get_attribute('href')
  rq=parse_qs(urlparse(range_href).query)
  from datetime import datetime
  assert (datetime.fromisoformat(rq['replay_to'][0].replace('Z','+00:00'))-datetime.fromisoformat(rq['replay_from'][0].replace('Z','+00:00'))).days==7
  page.get_by_role('link',name='7D',exact=True).click();page.get_by_text('No identified records in this page.',exact=False).wait_for()
  assert page.evaluate("window.__qaRequests.filter(p=>p==='/api/intel/replay').length")==1
  page.locator('.historical-replay').screenshot(path=str(OUT/f'lookup-{width}.png'))
  assert not errors,errors
  reports.append(dict(width=width,headerScreens=tested,contextualPick=True,autoLookup=True,emptyHistoryExplicit=True,data='Controlled API fixtures'))
  ctx.close()
 browser.close()
(OUT/'report.json').write_text(json.dumps(reports,indent=2));print('PASS',reports)
