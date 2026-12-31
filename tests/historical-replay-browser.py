"""Compiled terminal UI contract using whitelisted recorded-data fixtures.

This is isolated QA, not real sign-in/age verification or production acceptance.
No external requests, broker actions, private data, notification tests or writes.
"""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('replay_ui_fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
data=json.loads((ROOT/'test-results/historical-replay-browser-fixture.json').read_text())
OUT=ROOT/'test-results/historical-replay';OUT.mkdir(parents=True,exist_ok=True)
r.RESP['/api/auth/me']['user']['intelligenceTier']='ultra'
r.RESP['/api/intel/track-record']=dict(generatedAt='2026-12-30T00:00:00Z',snapshotCount=3,pendingOutcomes=0,resolvedOutcomes=0,minimumResolvedForScore=30,readiness='COLLECTING_OUTCOMES',score=None,note='Isolated UI fixture totals, not production statistics.',calibration=dict(evaluated=0,buckets=[]),recentOutcomes=[],replay=[])
WRAP="""(data)=>{
 const original=window.fetch;window.__historyReads=[];window.__historyScenario='recorded';
 window.fetch=async(url,init)=>{
  const u=new URL(String(url),'https://local.qa');if(u.pathname!=='/api/intel/replay')return original(url,init);
  window.__historyReads.push({method:init?.method??'GET',query:u.search});
  if(window.__historyScenario==='timeout')return Response.json({error:'Historical lookup timed out. No comparison was inferred.'},{status:503});
  const before=u.searchParams.get('beforeId'),after=u.searchParams.get('afterId');
  if(before&&after){const result=window.__historyScenario==='incompatible'?data.incompatible:window.__historyScenario==='missing'?data.missing:data.comparisons[before+':'+after];return Response.json(result??{error:'Unavailable fixture'},{status:result?200:404});}
  return Response.json(u.searchParams.has('cursor')?data.next:data.first);
 };
 document.addEventListener('DOMContentLoaded',()=>{const n=document.createElement('p');n.textContent='ISOLATED UI FIXTURE — NOT SIGNED-IN PRODUCTION';n.style.cssText='margin:0;padding:8px;background:#222;color:#fff;text-align:center;font:12px sans-serif';document.body.prepend(n);});
}"""
extra='('+WRAP+')('+json.dumps(data)+');'
first,second,third=[row['id'] for row in data['rows']]
cases=[]
with sync_playwright() as p:
 opts={'headless':True,'args':['--no-sandbox']}
 if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**opts)
 for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(1440,'dark-copper'),(1440,'light-rose')]:
  ctx,page,errors=r.render(browser,width,'web',False,'?replay=history#v2-track-record',ready_selector='.historical-replay',extra_init=extra)
  panel=page.locator('.historical-replay')
  page.get_by_role('combobox',name='Workspace theme').select_option(theme)
  panel.get_by_label('Exact recorded instrument',exact=True).fill(data['rows'][0]['symbol'])
  panel.get_by_label('From (UTC, inclusive)',exact=True).fill('2026-10-14T00:00')
  panel.get_by_label('To (UTC, exclusive)',exact=True).fill('2026-10-29T00:00')
  panel.get_by_label('Rows per page',exact=True).fill('2')
  panel.get_by_role('button',name='Find recorded snapshots',exact=True).click()
  expect(panel.get_by_text('2 recorded observations loaded',exact=False)).to_be_visible()
  if panel.locator('.history-compare-options').get_attribute('open') is None:panel.locator('.history-compare-options > summary').click()
  panel.get_by_label('Earlier snapshot',exact=True).select_option(first)
  panel.get_by_label('Later snapshot',exact=True).select_option(second)
  panel.get_by_role('button',name='Compare recorded snapshots',exact=True).click()
  expect(panel.get_by_role('heading',name='Stored score change: +5',exact=True)).to_be_visible()
  assert '71' in panel.get_by_role('row',name='Desk signal strength 71 85 +14',exact=True).inner_text()
  for detail in panel.locator('.history-pair > article > details > summary').all():detail.click()
  panel.locator('.history-audit > summary').click()
  assert '0.961s' in panel.inner_text()
  assert 'Model output' in panel.inner_text() and 'not established' in panel.inner_text()
  assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
  assert panel.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2')
  page.screenshot(path=str(OUT/f'replay-{width}-{theme}.png'),full_page=True)
  saved=panel.get_by_role('link',name='Reopen this recorded comparison',exact=True).get_attribute('href')
  page.goto('https://local.qa'+saved)
  expect(panel.get_by_role('heading',name='Stored score change: +5',exact=True)).to_be_visible()
  panel.get_by_text('Coverage and retrieval details',exact=True).click()
  assert 'Reopened by exact recorded snapshot IDs' in panel.inner_text()
  panel.locator('#history-lookup-options > summary').click()
  # Fresh lookup after reopening; exercise actual pagination controls.
  panel.get_by_role('button',name='Find recorded snapshots',exact=True).click()
  panel.get_by_role('button',name='Load next page',exact=True).click()
  expect(panel.get_by_text('3 recorded observations loaded',exact=False)).to_be_visible()
  if panel.locator('.history-compare-options').get_attribute('open') is None:panel.locator('.history-compare-options > summary').click()
  panel.get_by_label('Earlier snapshot',exact=True).select_option(second)
  panel.get_by_label('Later snapshot',exact=True).select_option(third)
  panel.get_by_role('button',name='Compare recorded snapshots',exact=True).click()
  expect(panel.get_by_role('heading',name='Stored score change: 0 (unchanged)',exact=True)).to_be_visible()
  if panel.locator('.history-compare-options').get_attribute('open') is None:panel.locator('.history-compare-options > summary').click()
  panel.get_by_label('Earlier snapshot',exact=True).select_option(second)
  panel.get_by_label('Later snapshot',exact=True).select_option(first)
  panel.get_by_role('button',name='Compare recorded snapshots',exact=True).click()
  expect(panel.get_by_role('heading',name='Stored score change: Unknown',exact=True)).to_be_visible()
  assert 'strictly ordered' in panel.inner_text()
  if panel.locator('.history-compare-options').get_attribute('open') is None:panel.locator('.history-compare-options > summary').click()
  panel.get_by_label('Earlier snapshot',exact=True).select_option(first)
  panel.get_by_label('Later snapshot',exact=True).select_option(second)
  for scenario,expected in [('incompatible','Model versions must match'),('missing','Original factor evidence unavailable')]:
   page.evaluate('(mode)=>window.__historyScenario=mode',scenario)
   panel.get_by_role('button',name='Compare recorded snapshots',exact=True).click()
   expect(panel.get_by_role('heading',name='Stored score change: Unknown',exact=True)).to_be_visible()
   assert expected in panel.inner_text()
  page.evaluate("window.__historyScenario='timeout'")
  panel.get_by_role('button',name='Find recorded snapshots',exact=True).click()
  expect(panel.get_by_role('alert')).to_contain_text('No comparison was inferred')
  requests=page.evaluate('window.__qaRequests')
  assert not any(path in requests for path in ['/api/home/briefing','/api/live-feed','/api/module-usage']),requests
  assert page.evaluate("window.__historyReads.every(r=>r.method==='GET')")
  assert not errors,errors
  cases.append(dict(width=width,theme=theme,plusFive=True,trueZero=True,reversedUnknown=True,incompatibleUnknown=True,missingEvidence=True,futureTiming=True,bookmarkedReload=True,pagination=True,timeoutUnknown=True,liveFeedsAndUsageSkipped=True))
  ctx.close()
 browser.close()
(OUT/'report.json').write_text(json.dumps({'data':data['note'],'cases':cases,'productionSignedInAcceptance':False},indent=2))
print(f'PASS: {len(cases)} compiled historical replay scenarios. Isolated fixtures only; real preview sign-in remains separate.')

