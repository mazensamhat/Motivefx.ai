"""Portfolio out-of-order refresh, retained-data failure and retry acceptance."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
def payload(count,symbol='BTC',at=r.NOW):
    asset=dict(module='crypto',symbol=symbol,quantity=1,avgCost=60000,motiveSignal=72.4,evidenceConfidence=None,stance='watch',signalChange=2.4,lastSignalAt=at,evidence=[])
    return dict(generatedAt=at,totalTracked=count,holdingsCount=count,openBetCount=0,openPredictionCount=0,watchlistCount=0,moduleMix=[dict(module='crypto',count=count,sharePct=100)],assets=[asset],commonDrivers=[],attention=[asset],dataNote='Recorded holdings context, not portfolio valuation.')
r.RESP['/api/intel/portfolio-intelligence']=payload(2)
original=r.FETCH
r.FETCH="""(values)=>{("""+original+""")(values);const base=window.fetch;window.__qaPortfolioMode='initial';window.__qaPortfolioPending=[];window.fetch=async(u,init)=>{if(new URL(String(u),'https://local.qa').pathname==='/api/intel/portfolio-intelligence'){if(window.__qaPortfolioMode==='queue')return new Promise((resolve,reject)=>window.__qaPortfolioPending.push({resolve,reject}));if(window.__qaPortfolioMode==='fail')return Response.json({error:'QA unavailable'},{status:503});}return base(u,init);};}"""
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        panel=page.locator('#v2-portfolio-intelligence')
        panel.locator('.v2-trust-kpis strong').first.wait_for()
        page.evaluate("window.__qaPortfolioMode='queue';window.dispatchEvent(new Event('motivefx:portfolio-changed'));window.dispatchEvent(new Event('motivefx:portfolio-changed'))")
        page.wait_for_function('window.__qaPortfolioPending.length===2')
        fresh=payload(9,'CURRENT','2026-10-03T04:00:00Z')
        page.evaluate('(v)=>window.__qaPortfolioPending[1].resolve(Response.json(v))',fresh)
        panel.get_by_text('CURRENT',exact=True).wait_for()
        assert panel.locator('time').first.get_attribute('datetime')==fresh['generatedAt']
        page.evaluate('(v)=>window.__qaPortfolioPending[0].resolve(Response.json(v))',payload(3,'STALE'))
        page.wait_for_timeout(120)
        assert 'STALE' not in panel.inner_text() and 'CURRENT' in panel.inner_text()
        page.evaluate("window.dispatchEvent(new Event('motivefx:portfolio-changed'));window.dispatchEvent(new Event('motivefx:portfolio-changed'))")
        page.wait_for_function('window.__qaPortfolioPending.length===4')
        page.evaluate('(v)=>window.__qaPortfolioPending[3].resolve(Response.json(v))',payload(10,'NEWEST','2026-10-04T04:00:00Z'))
        panel.get_by_text('NEWEST',exact=True).wait_for()
        page.evaluate("window.__qaPortfolioPending[2].resolve(Response.json({error:'Older failure'},{status:503}))")
        page.wait_for_timeout(120)
        assert panel.get_by_role('alert').count()==0
        page.evaluate("window.__qaPortfolioMode='fail'")
        panel.get_by_role('button',name='Refresh',exact=True).click()
        panel.get_by_role('alert').wait_for()
        assert 'may be out of date' in panel.inner_text() and 'NEWEST' in panel.inner_text()
        assert panel.locator('time').first.get_attribute('datetime')=='2026-10-04T04:00:00Z'
        page.evaluate("window.__qaPortfolioMode='initial'")
        panel.get_by_role('button',name='Retry portfolio',exact=True).click()
        panel.get_by_text('BTC',exact=True).wait_for()
        assert panel.get_by_role('alert').count()==0
        assert not panel.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,newestResponseWins=True,staleFailureIgnored=True,failedRefreshRetained=True,retryRecovered=True))
        ctx.close()
    r.FETCH=r.FETCH.replace("window.__qaPortfolioMode='initial'","window.__qaPortfolioMode='fail'")
    ctx,page,errors=r.render(browser,1440,'web')
    panel=page.locator('#v2-portfolio-intelligence');panel.get_by_role('alert').wait_for()
    assert 'not an empty-portfolio result' in panel.inner_text()
    assert panel.locator('.v2-trust-kpis').count()==0
    assert not errors,errors
    cases.append(dict(initialFailureNotEmpty=True));ctx.close();browser.close()
(ROOT/'test-results/portfolio-refresh-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
