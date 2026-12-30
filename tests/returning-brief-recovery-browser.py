"""Returning brief failure, retry, cutoff preservation and signed-out behavior."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
PRIOR='2026-09-30T04:00:00Z'
r.INIT+=f"localStorage.setItem('motivefx_last_home_seen_v2','{PRIOR}');"
original=r.FETCH
r.FETCH="""(values)=>{("""+original+""")(values);const base=window.fetch;window.__qaSinceMode='fail';window.__qaSinceUrls=[];window.fetch=async(u,init)=>{if(new URL(String(u),'https://local.qa').pathname==='/api/intel/since-away'){window.__qaSinceUrls.push(String(u));if(window.__qaSinceMode==='pending'){await new Promise(resolve=>window.__qaReleaseSince=resolve);}if(window.__qaSinceMode!=='ok')return Response.json({error:'QA unavailable'},{status:503});}return base(u,init);};}"""
r.RESP['/api/intel/since-away']=dict(since=PRIOR,generatedAt=r.NOW,alerts=[],changes=[],summary='No material updates established in the sampled comparisons.',comparisonCoverage=dict(sampledSnapshots=1,sampleLimit=500,comparableSymbols=0,unchangedSymbols=0,unavailableSymbols=1,note='Missing prior comparisons remain unknown.'))
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        panel=page.locator('#v2-since-away')
        panel.get_by_role('alert').wait_for()
        assert 'not a no-change result' in panel.inner_text()
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2')")==PRIOR
        page.evaluate("window.__qaSinceMode='pending'")
        panel.get_by_role('button',name='Retry brief').click()
        panel.get_by_role('status').wait_for()
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2')")==PRIOR
        page.evaluate("window.__qaSinceMode='fail';window.__qaReleaseSince()")
        panel.get_by_role('alert').wait_for()
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2')")==PRIOR
        page.evaluate("window.__qaSinceMode='ok'")
        panel.get_by_role('button',name='Retry brief').click()
        panel.get_by_text('Missing prior comparisons remain unknown.',exact=True).wait_for()
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2:qa')")==r.NOW
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2')")==PRIOR
        urls=page.evaluate('window.__qaSinceUrls')
        assert len(urls)==3,urls
        from urllib.parse import urlparse,parse_qs
        assert all(parse_qs(urlparse(url).query)['since']==[PRIOR] for url in urls),urls
        assert not panel.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,failureNotQuiet=True,cutoffPreserved=True,retryRecovered=True))
        ctx.close()
    r.RESP['/api/auth/me']=dict(user=None)
    ctx,page,errors=r.render(browser,1440,'web')
    assert page.locator('#v2-since-away').count()==0
    assert page.evaluate('window.__qaSinceUrls')==[]
    assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2')")==PRIOR
    assert not errors,errors
    cases.append(dict(signedOutNoBriefOrRequest=True));ctx.close();browser.close()
(ROOT/'test-results/returning-brief-recovery-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
