"""Compiled Radar confidence provenance checks, using isolated API fixtures."""
from pathlib import Path
import importlib.util,json,os,re,copy
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
r.BRIEF['probabilityViews']=[]
rows=r.BRIEF['opportunities']
rows[0]['confidence']=95
rows[1]['confidence']=45;rows[1]['modelConfidence']=70
rows[2]['confidence']=88;rows[2]['modelConfidence']=60;rows[2]['dataQuality']={'confidence':0}
rows[3]['confidence']=90;rows[3]['dataQuality']={'confidence':'90'}
rows[4]['confidence']=50;rows[4]['dataQuality']={'confidence':35}
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        board=page.locator('.or-board');cards=board.locator('.or-card')
        assert cards.count()==5
        assert 'unavailable' in cards.nth(0).locator('footer').inner_text().lower()
        assert '70/100' in cards.nth(1).locator('footer').inner_text()
        assert '0/100' in cards.nth(2).locator('footer').inner_text()
        assert 'unavailable' in cards.nth(3).locator('footer').inner_text().lower()
        assert '35/100' in cards.nth(4).locator('footer').inner_text()
        assert '70/100' in board.locator('.or-stat').nth(3).inner_text()
        assert '95%' not in board.inner_text()
        board.get_by_role('button',name='How it Works').click()
        assert 'not a forecast probability' in board.inner_text()
        assert not board.locator('.or-stats').evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,missingAndZeroPreserved=True,highestUsesReportedOnly=True,nonProbabilityScale=True))
        ctx.close()
    for row in rows:
        row.pop('modelConfidence',None);row.pop('dataQuality',None)
    ctx,page,errors=r.render(browser,1440,'web')
    assert 'unavailable' in page.locator('.or-stat').nth(3).inner_text().lower()
    assert not errors,errors
    cases.append({'allConfidenceMissing':'Unavailable'})
    ctx.close();browser.close()
(ROOT/'test-results/radar-confidence-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
