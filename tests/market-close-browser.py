"""Session recap comparison coverage through compiled UI; isolated fixtures."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
row=dict(symbol='NVDA',market='stocks',currentSignal=72.4,startSignal=70,delta=2.4,evidenceConfidence=None,stance='watch',relevant=True,latestAt=r.NOW,evidence=[])
r.RESP['/api/intel/market-close']=dict(generatedAt=r.NOW,mode='SESSION_RECAP',strengthened=[row],weakened=[],carry=[row],summary='1 signal strengthened among sampled compatible comparisons.',disclaimer='Historical context, not a forecast.',comparisonCoverage=dict(sampledSnapshots=5,sampleLimit=1600,comparableSymbols=2,unavailableSymbols=1,unchangedSymbols=1,note='Comparisons use up to the latest 1,600 snapshots in the last 36 hours and up to 12 per symbol/market. Missing comparisons remain unknown; this is not a complete market session.'))
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        panel=page.locator('#v2-market-close');panel.wait_for()
        assert '72.4' in panel.inner_text() and '+2.4 pts' in panel.inner_text()
        assert '1 without a compatible prior record' in panel.inner_text()
        assert '1,600 snapshots' in panel.inner_text() and '36 hours' in panel.inner_text()
        assert not panel.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,coverageVisible=True,decimalSignalPreserved=True))
        ctx.close()
    r.RESP['/api/intel/market-close'].update(strengthened=[],carry=[])
    ctx,page,errors=r.render(browser,1440,'web')
    panel=page.locator('#v2-market-close');panel.wait_for()
    assert 'No strengthening established in the sampled comparisons.' in panel.inner_text()
    assert '1 without a compatible prior record' in panel.inner_text()
    assert not errors,errors
    cases.append(dict(emptyCoverageVisible=True));ctx.close();browser.close()
(ROOT/'test-results/market-close-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
