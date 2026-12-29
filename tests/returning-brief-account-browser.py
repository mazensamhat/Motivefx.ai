"""Real returning-brief component with controlled React auth and API boundaries."""
from pathlib import Path
import json,os,subprocess
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
subprocess.run(['node','tests/build-returning-account-harness.mjs'],cwd=ROOT,check=True)
JS=(ROOT/'test-results/account-harness/returning-account-harness.js').read_bytes()
CSS='\n'.join(p.read_text(encoding='utf-8') for p in (ROOT/'web/dist/assets').glob('*.css'))
LEGACY='2026-09-01T00:00:00Z';A='2026-09-02T00:00:00Z';B='2026-09-03T00:00:00Z'
A_NEW='2026-10-01T00:00:00Z';B_NEW='2026-10-02T00:00:00Z'
def result(label,at):return dict(generatedAt=at,since=LEGACY,summary=label,changes=[],alerts=[],comparisonCoverage=dict(comparableSymbols=0,unchangedSymbols=0,unavailableSymbols=1,sampledSnapshots=1,sampleLimit=500,note='Sampled coverage'))
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx=browser.new_context(viewport=dict(width=width,height=960))
        def route(request):
            url=urlparse(request.request.url)
            if url.netloc!='local.qa':request.abort();return
            if url.path=='/harness.js':request.fulfill(content_type='text/javascript',body=JS)
            elif url.path=='/':request.fulfill(content_type='text/html',body=f'<html data-palette="{theme}"><head><style>{CSS}</style></head><body><div id="root"></div><script src="/harness.js"></script></body></html>')
            else:request.abort()
        ctx.route('**/*',route)
        ctx.add_init_script("window.__qaRequests=[];localStorage.setItem('motivefx_last_home_seen_v2',"+json.dumps(LEGACY)+");localStorage.setItem('motivefx_last_home_seen_v2:A',"+json.dumps(A)+");localStorage.setItem('motivefx_last_home_seen_v2:B',"+json.dumps(B)+");")
        page=ctx.new_page();errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto('https://local.qa/')
        try:page.wait_for_function('window.__qaRequests.length===1',timeout=10000)
        except Exception:
            print(dict(errors=errors,body=page.locator('body').inner_text(),requests=page.evaluate('window.__qaRequests.length')))
            raise
        page.get_by_role('button',name='Use B',exact=True).click();page.wait_for_function('window.__qaRequests.length===2')
        page.evaluate('(value)=>window.__qaRequests[0].resolve(value)',result('ALPHA stale',A_NEW));page.wait_for_timeout(120)
        assert 'ALPHA stale' not in page.locator('#root').inner_text()
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2:A')")==A
        page.evaluate('(value)=>window.__qaRequests[1].resolve(value)',result('BETA current',B_NEW))
        page.get_by_text('BETA current',exact=True).wait_for()
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2:B')")==B_NEW
        page.get_by_role('button',name='Use A',exact=True).click();page.wait_for_function('window.__qaRequests.length===3')
        assert 'BETA current' not in page.locator('#root').inner_text()
        page.evaluate("window.__qaRequests[2].reject(new Error('controlled unavailable'))")
        page.get_by_role('alert').wait_for()
        page.get_by_role('button',name='Retry brief',exact=True).click();page.wait_for_function('window.__qaRequests.length===4')
        urls=page.evaluate('window.__qaRequests.map(r=>({owner:r.owner,url:r.url}))')
        assert [parse_qs(urlparse(item['url']).query)['since'][0] for item in urls]==[A,B,A,A],urls
        page.evaluate('(value)=>window.__qaRequests[3].resolve(value)',result('ALPHA current',A_NEW))
        page.get_by_text('ALPHA current',exact=True).wait_for()
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2:A')")==A_NEW
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2:B')")==B_NEW
        page.get_by_role('button',name='Sign out fixture',exact=True).click()
        page.wait_for_function("!document.querySelector('#v2-since-away')")
        page.get_by_role('button',name='Use C',exact=True).click();page.wait_for_function('window.__qaRequests.length===5')
        url=page.evaluate('window.__qaRequests[4].url');assert parse_qs(urlparse(url).query)['since']==[LEGACY]
        page.get_by_role('button',name='Sign out fixture',exact=True).click()
        page.evaluate('(value)=>window.__qaRequests[4].resolve(value)',result('CHARLIE cancelled',A_NEW));page.wait_for_timeout(120)
        assert page.locator('#v2-since-away').count()==0
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2:C')") is None
        assert page.evaluate("localStorage.getItem('motivefx_last_home_seen_v2')")==LEGACY
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,accountCutoffsIndependent=True,staleResponseIgnored=True,logoutCancelsStorageWrite=True,legacyRetained=True))
        ctx.close()
    browser.close()
(ROOT/'test-results/returning-brief-account-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
