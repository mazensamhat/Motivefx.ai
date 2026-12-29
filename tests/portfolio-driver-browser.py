"""Portfolio shared evidence provenance through compiled UI; isolated fixtures."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
asset=dict(module='crypto',symbol='BTC',quantity=1,avgCost=60000,motiveSignal=72.4,evidenceConfidence=None,stance='watch',signalChange=2.4,lastSignalAt=r.NOW,evidence=[])
r.RESP['/api/intel/portfolio-intelligence']=dict(generatedAt=r.NOW,totalTracked=2,holdingsCount=2,openBetCount=0,openPredictionCount=0,watchlistCount=0,moduleMix=[dict(module='crypto',count=2,sharePct=100)],assets=[asset],commonDrivers=[dict(driver="market momentum",count=2,observations=[dict(symbol="BTC",market="crypto",providers=["Feed A"],observedAt=r.NOW),dict(symbol="ETH",market="crypto",providers=[],observedAt=r.NOW)])],driverNote="Shared recorded evidence groups, not measured correlation or proof of a causal driver.",attention=[asset],dataNote='Recorded holdings and evidence; no portfolio valuation.',comparisonCoverage=dict(sampledSnapshots=3,sampleLimit=120,comparableHoldings=1,unavailableHoldings=1,note='Holding signals match the saved market and symbol. Movement is not a fixed-period return. Missing signals or comparisons remain unknown.'))
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        panel=page.locator('#v2-portfolio-intelligence');panel.wait_for()
        assert '72.4' in panel.inner_text() and '+2.4 pts' in panel.inner_text()
        assert '1 without a compatible prior record' in panel.inner_text()
        assert 'saved market and symbol' in panel.inner_text() and 'not a fixed-period return' in panel.inner_text()
        assert 'Shared evidence groups' in panel.inner_text()
        assert 'market momentum · 2 instruments' in panel.inner_text()
        assert 'Provider unavailable' in panel.inner_text() and 'Feed A' in panel.inner_text()
        assert 'not measured correlation' in panel.inner_text()
        assert panel.locator('time').first.get_attribute('datetime')==r.NOW
        assert not panel.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,coverageVisible=True,decimalSignalPreserved=True))
        ctx.close()
    r.RESP['/api/intel/portfolio-intelligence']['attention']=[]
    r.RESP['/api/intel/portfolio-intelligence']['commonDrivers']=[]
    ctx,page,errors=r.render(browser,1440,'web')
    panel=page.locator('#v2-portfolio-intelligence');panel.wait_for()
    assert 'No attention signals are available for your saved positions' in panel.inner_text()
    assert '1 without a compatible prior record' in panel.inner_text()
    assert 'No shared evidence group established' in panel.inner_text()
    assert not errors,errors
    cases.append(dict(emptyCoverageVisible=True));ctx.close();browser.close()
(ROOT/'test-results/portfolio-driver-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
