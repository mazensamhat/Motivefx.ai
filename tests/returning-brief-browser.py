"""Returning-brief comparison coverage and model-view display. Isolated fixtures."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
coverage=dict(sampledSnapshots=9,sampleLimit=500,comparableSymbols=4,unavailableSymbols=1,unchangedSymbols=2,note='Comparisons use up to the latest 500 snapshots in this window. Missing or incompatible prior observations remain unknown; unchanged snapshots are omitted.')
r.RESP['/api/intel/since-away']=dict(since=r.NOW,generatedAt=r.NOW,alerts=[],comparisonCoverage=coverage,summary='2 notable recorded signal updates in the sampled window.',changes=[
 dict(symbol='NVDA',market='stocks',currentSignal=72.4,delta=2.4,changeKind='score_change',stance='watch',recordedAt=r.NOW),
 dict(symbol='BTC',market='crypto',currentSignal=67,delta=0,changeKind='model_view_change',stance='would_avoid',recordedAt=r.NOW),
])
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        panel=page.locator('#v2-since-away');panel.wait_for()
        assert panel.locator('.v2-mini-card').count()==2
        assert '72.4' in panel.inner_text() and '+2.4 pts' in panel.inner_text()
        assert 'Model view changed: would avoid' in panel.inner_text()
        assert '2 unchanged' in panel.inner_text() and '1 without a compatible prior record' in panel.inner_text()
        assert 'latest 500 snapshots' in panel.inner_text()
        assert not panel.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,realChangesVisible=True,modelViewChangeDistinct=True,comparisonGapsDisclosed=True))
        ctx.close()
    r.RESP['/api/intel/since-away']['changes']=[]
    r.RESP['/api/intel/since-away']['summary']='No material signal updates were established in the sampled comparisons.'
    ctx,page,errors=r.render(browser,1440,'web')
    panel=page.locator('#v2-since-away');panel.wait_for()
    assert panel.locator('.v2-mini-card').count()==0
    assert 'sampled comparisons' in panel.inner_text()
    assert 'without a compatible prior record' in panel.inner_text()
    assert not errors,errors
    cases.append({'noChanges':'Coverage remains visible'})
    ctx.close();browser.close()
(ROOT/'test-results/returning-brief-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
