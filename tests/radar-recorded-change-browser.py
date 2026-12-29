"""Compiled Radar unknown/zero/movement acceptance. Fixtures only; no live writes."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
r.BRIEF['probabilityViews']=[]
for row,score,delta in zip(r.BRIEF['opportunities'],[40,88,65,80,90],[None,0,2,-0.2,None]):
    row['confidence']=score
    row['direction']='up'
    if delta is not None:row['deltaVsPrior']=delta
r.BRIEF['opportunities'][-1]['riskLevel']='high'
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        board=page.locator('.or-board')
        cards=board.locator('.or-card')
        assert cards.count()==5
        assert 'CHANGE UNAVAILABLE' in cards.nth(0).inner_text()
        assert 'prior comparison unavailable' in cards.nth(0).inner_text().lower()
        assert 'HIGH RISK' not in cards.nth(0).inner_text()
        assert 'SCORE UNCHANGED' in cards.nth(1).inner_text()
        assert '0 pts' in cards.nth(1).inner_text().lower()
        assert 'SCORE HIGHER' in cards.nth(2).inner_text()
        assert '+2 pts' in cards.nth(2).inner_text().lower()
        assert 'SCORE LOWER' in cards.nth(3).inner_text()
        assert '-0.2 pts' in cards.nth(3).inner_text().lower()
        assert 'HIGH RISK' in cards.nth(4).inner_text()
        assert board.locator('.or-spark,polyline').count()==0
        board.get_by_role('button',name='How it Works').click()
        assert 'Trend charts are unavailable without recorded history' in board.inner_text()
        board.get_by_role('button',name='List',exact=True).click()
        assert board.locator('.or-list > li').count()==5
        assert 'SCORE UNCHANGED' in board.locator('.or-list').inner_text()
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append({'width':width,'theme':theme,'unknownVsZero':True,'signedChanges':True,'noSyntheticHistory':True,'listParity':True})
        ctx.close()
    browser.close()
(ROOT/'test-results/radar-recorded-change-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
