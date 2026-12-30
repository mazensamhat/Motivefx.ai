"""Exercise the compiled Evidence Desk with isolated, account-owned QA records.
No production sessions, external providers, device settings or live writes.
"""
from pathlib import Path
import importlib.util
import copy
import json
import os
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('evidence_fixture', ROOT/'tests/responsive-layout.py')
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)

historical = dict(id='0',symbol='NVDA',market='trades',summary='Archived NVDA filing observation',provider='SEC historical filing',observedAt='2026-10-01T12:00:00.000Z',freshness='fresh',kind='observed',score=41,risk='unknown',limitations=['Historical snapshot; independent corroboration unavailable.'],invalidatedBy='A corrected filing could change this view.',sourceUrl='https://www.sec.gov/Archives/edgar/data/fixture.xml')
def mission(identity, question):
    return dict(id=identity,question=question,terms=['NVDA'],market='trades',status='paused',createdAt='2026-09-30T12:00:00Z',expiresAt='2026-10-14T12:00:00Z',events=[dict(id=identity+'-record',at='2026-10-01T13:00:00Z',kind='evidence',summary='A saved filing observation',evidence=[copy.deepcopy(historical)])])
r.BRIEF['researchMissionsStatus'] = 'available'
r.BRIEF['researchMissions'] = [mission('history-a','Review historic semiconductor filing'),mission('history-b','Review the original filing evidence')]
r.BRIEF['opportunities'][0]['dataQuality'] = dict(provider='Current options source',observedAt=r.NOW,freshness='fresh',kind='observed')
r.RESP['/api/intel/research'] = dict(records=[])

cases = []
with sync_playwright() as p:
    options = dict(headless=True,args=['--no-sandbox'])
    if os.environ.get('CHROMIUM_PATH'):
        options['executable_path'] = os.environ['CHROMIUM_PATH']
    browser = p.chromium.launch(**options)
    for width, theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors = r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        page.locator('.research-tabs').get_by_role('button',name='Evidence Desk',exact=True).click()
        panel=page.locator('#research-evidence')
        rows=panel.locator('.research-evidence-list > button')
        assert rows.count()==6, 'Five current rows plus one historical copy shared by two missions'
        panel.get_by_role('textbox',name='Search evidence').fill('semiconductor filing')
        assert rows.count()==1
        detail=panel.locator('.research-evidence-detail')
        assert detail.get_by_text('Archived NVDA filing observation',exact=True).is_visible()
        assert detail.get_by_text('Historical mission record',exact=True).is_visible()
        assert detail.get_by_text('Freshness when recorded',exact=True).is_visible()
        assert detail.locator('dd').filter(has_text='41/100').count()==1
        assert detail.get_by_role('link',name='Open source reference').get_attribute('href')==historical['sourceUrl']
        assert detail.get_by_role('button',name='Full research detail').count()==0, 'An old feed ID must not open newer research as the saved record'
        assert 'independent corroboration' in detail.inner_text()
        panel.get_by_role('combobox',name='Evidence market').select_option('crypto')
        assert rows.count()==0
        assert detail.get_by_text('Select an observation to examine its provenance and limitations.',exact=True).is_visible()
        panel.get_by_role('combobox',name='Evidence market').select_option('all')
        panel.get_by_role('textbox',name='Search evidence').fill('Current options source')
        assert rows.count()==1
        assert detail.get_by_text('Current brief',exact=True).is_visible()
        assert detail.get_by_role('button',name='Full research detail').is_visible()
        page.locator('.research-tabs').get_by_role('button',name=re.compile('Research Missions')).click()
        page.locator('.research-timeline').get_by_role('button',name=re.compile('NVDA')).first.click()
        assert panel.get_by_role('textbox',name='Search evidence').input_value()==''
        assert detail.get_by_text('Archived NVDA filing observation',exact=True).is_visible()
        assert detail.get_by_role('button',name='Full research detail').count()==0
        assert not page.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth+2")
        assert not panel.locator('.research-evidence-grid').evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not errors, errors
        cases.append(dict(width=width,theme=theme,historySearch=True,provenance=True,distinctSnapshotSelection=True,missionNavigation=True))
        ctx.close()
    browser.close()
(ROOT/'test-results/evidence-desk-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
