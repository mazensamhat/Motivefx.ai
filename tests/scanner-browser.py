"""Scanner comparison coverage through compiled UI; isolated fixtures."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
rows=[dict(symbol='NVDA',market='stocks',motiveSignal=72.4,evidenceConfidence=None,stance='watch',delta=2.4,recordedAt=r.NOW,evidenceCount=1,relevant=True,evidence=[]),dict(symbol='BTC',market='crypto',motiveSignal=67,evidenceConfidence=None,stance='watch',delta=None,recordedAt=r.NOW,evidenceCount=1,relevant=False,evidence=[])]
r.RESP['/api/intel/discover']=dict(generatedAt=r.NOW,items=rows,comparisonCoverage=dict(sampledSnapshots=5,sampleLimit=900,comparableSymbols=1,unavailableSymbols=1,note='Scanner uses up to the latest 900 recorded snapshots and up to 12 per symbol/market. Movement is not a fixed-period return. Missing comparisons remain unknown. Results are limited to 160 instruments before filters and 50 displayed matches.'))
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        panel=page.locator('#v2-discover');panel.wait_for()
        assert '72.4' in panel.inner_text() and '+2.4' in panel.inner_text()
        assert '1 without a compatible prior record' in panel.inner_text()
        assert '900 recorded snapshots' in panel.inner_text() and 'not a fixed-period return' in panel.inner_text()
        assert 'Change unavailable' in panel.inner_text()
        page.get_by_role('combobox',name='Signal movement',exact=True).select_option('rising')
        assert panel.locator('.v2-scanner-list > button').count()==1
        page.get_by_role('combobox',name='Signal movement',exact=True).select_option('falling')
        assert 'No recorded signals match these filters.' in panel.inner_text()
        page.get_by_role('combobox',name='Signal movement',exact=True).select_option('all')
        assert not panel.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,coverageVisible=True,decimalSignalPreserved=True))
        ctx.close()
    r.RESP['/api/intel/discover']['items']=[]
    ctx,page,errors=r.render(browser,1440,'web')
    panel=page.locator('#v2-discover');panel.wait_for()
    assert 'No recorded signals match these filters.' in panel.inner_text()
    assert '1 without a compatible prior record' in panel.inner_text()
    assert not errors,errors
    cases.append(dict(emptyCoverageVisible=True));ctx.close();browser.close()
(ROOT/'test-results/scanner-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
