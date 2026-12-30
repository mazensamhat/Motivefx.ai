"""Compiled consensus coverage acceptance with isolated API fixtures only."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
r.BRIEF['consensusBreaks']=[]
# Orphaned historical summaries must not turn missing current comparisons into a score.
r.BRIEF['consensusHistory']=[{'at':r.NOW,'avgDivergence':88,'topId':'old','topScore':90}]
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        page.get_by_role('button',name='Open Pro tools',exact=True).click()
        coverage=page.get_by_role('region',name='Consensus comparison coverage',exact=True)
        coverage.wait_for()
        text=coverage.inner_text()
        assert 'Verified consensus comparisons are unavailable' in text
        assert 'not evidence that markets are quiet or that sources agree' in text
        assert 'Recent avg divergence' not in text
        assert coverage.locator('.phase2-break').count()==0
        assert not coverage.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        page.locator('.research-tabs').get_by_role('button',name='Evidence Desk',exact=True).click()
        page.locator('#research-evidence .research-evidence-list > button').first.wait_for()
        assert page.locator('#research-evidence .research-evidence-list > button').count()==5
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,coverageGapDisclosed=True,noSyntheticHistory=True,sourceEvidenceRetained=True))
        ctx.close()
    browser.close()
(ROOT/'test-results/consensus-coverage-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
