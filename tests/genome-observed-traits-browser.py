"""Compiled Genome provenance, trait and missing-data checks. Isolated fixtures only."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
r.BRIEF['marketGenomes']=[
 dict(symbol='BTC',module='crypto',provider='Market activity feed '+('reference '*24),observedAt='2026-12-15T12:00:00Z',updatedAt='2026-12-29T18:00:00Z',traits=[dict(key='signal_strength',value=0),dict(key='stance',value='Unavailable'),dict(key='risk',value='Unavailable'),dict(key='factor',value='Trading volume')],relatedThemes=['Trading volume'],relatedNodes=['Housing'],coverageNote='Derived proxy context. Independent verification and measured cross-asset relationships are not established.'),
 dict(symbol='NVDA',module='trades',updatedAt='2026-12-29T18:00:00Z',traits=[dict(key='signal_strength',value='Unavailable'),dict(key='risk',value='Unavailable')],relatedThemes=[],relatedNodes=[]),
]
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        page.get_by_role('button',name='Open Pro tools',exact=True).click()
        panel=page.get_by_role('region',name='Market Genome evidence',exact=True);panel.wait_for()
        cards=panel.locator('.phase2-genome')
        assert cards.count()==2
        btc=cards.nth(0);nvda=cards.nth(1)
        assert btc.locator('dd').first.inner_text()=='0'
        assert btc.locator('time').get_attribute('datetime')=='2026-12-15T12:00:00Z'
        expected=page.evaluate('(value)=>new Date(value).toLocaleString()','2026-12-15T12:00:00Z')
        assert btc.locator('time').inner_text()==expected
        assert btc.locator('time[datetime*="2026-12-29"]').count()==0,'Preparation time must not become observed time'
        assert 'Derived proxy context' in btc.inner_text()
        assert btc.get_by_text('Housing',exact=True).count()==0
        assert 'Source not provided' in nvda.inner_text()
        assert 'Observed: Unavailable' in nvda.inner_text()
        assert 'unverified context' in nvda.inner_text()
        assert nvda.locator('dd').first.inner_text()=='Unavailable'
        assert not panel.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,unknownVsZero=True,originalObservationTime=True,sourceCoverage=True,noInventedRelationship=True))
        ctx.close()
    r.BRIEF['marketGenomes']=[]
    ctx,page,errors=r.render(browser,1440,'web')
    page.get_by_role('button',name='Open Pro tools',exact=True).click()
    panel=page.get_by_role('region',name='Market Genome evidence',exact=True);panel.wait_for()
    assert 'unavailable without a supplied symbol observation' in panel.inner_text()
    assert panel.locator('.phase2-genome').count()==0
    assert not errors,errors
    cases.append({'noObservations':'Coverage gap disclosed'})
    ctx.close();browser.close()
(ROOT/'test-results/genome-observed-traits-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
