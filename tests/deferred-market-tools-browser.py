"""Compiled Today request-budget and navigation checks; isolated fixtures only."""
from pathlib import Path
import importlib.util,json,os,re
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
r.RESP['/api/intel/discover']={'generatedAt':r.NOW,'items':[]}
SECONDARY=['/api/intel/since-away','/api/intel/discover','/api/intel/portfolio-intelligence','/api/intel/market-close','/api/intel/track-record']

def requests(page):
    return page.evaluate('window.__qaRequests').copy()

with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    cases=[]
    for width in [390,1440]:
        ctx,page,errors=r.render(browser,width,'web',open_tools=False)
        page.wait_for_timeout(600)
        assert page.locator('.research-shell').is_visible()
        assert page.locator('#v2-discover').count()==0
        assert not set(SECONDARY)&set(requests(page)), requests(page)
        tools=page.locator('#research-market-tools')
        tools.locator('summary').click()
        page.locator('#v2-discover').wait_for()
        page.wait_for_function('(paths)=>paths.every(path=>window.__qaRequests.includes(path))',arg=SECONDARY)
        scanner=page.locator('#v2-discover input[type=search],#v2-discover input[placeholder*="symbol" i]').first
        scanner.fill('NVDA')
        before=requests(page)
        tools.locator('summary').click()
        tools.locator('summary').click()
        assert scanner.input_value()=='NVDA','Reopening must retain scanner state'
        page.wait_for_timeout(350)
        assert {path:before.count(path) for path in SECONDARY}=={path:requests(page).count(path) for path in SECONDARY}, 'Reopen must not remount and refetch tools'
        assert not errors,errors
        cases.append({'width':width,'deferredRequests':len(SECONDARY),'stateRetained':True})
        ctx.close()
    for anchor in ['#v2-discover','#v2-track-record']:
        ctx,page,errors=r.render(browser,1440,'web',open_tools=False,entry_hash=anchor)
        page.locator(anchor).wait_for()
        assert page.locator('#research-market-tools').evaluate('(e)=>e.open')
        assert not errors,errors
        cases.append({'entryHash':anchor,'deepLinkWorks':True})
        ctx.close()
    ctx,page,errors=r.render(browser,1440,'web',open_tools=False)
    page.locator('.sidebar-apps-btn').filter(has_text='Discover / Scanner').click()
    page.locator('#v2-discover').wait_for()
    assert page.locator('#research-market-tools').evaluate('(e)=>e.open')
    assert not errors,errors
    cases.append({'sidebarNavigation':True})
    page.locator('nav[aria-label="Market desks"]').get_by_role('button',name=re.compile('Stocks')).click()
    page.locator('.market-workspace').wait_for()
    page.locator('.sidebar-apps-btn').filter(has_text='Track Record & Replay').click()
    page.locator('#v2-track-record').wait_for()
    assert page.locator('#research-market-tools').evaluate('(e)=>e.open')
    assert not errors,errors
    cases.append({'marketDeskToAdvancedNavigation':True})
    ctx.close();browser.close()
(ROOT/'test-results/deferred-market-tools-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
