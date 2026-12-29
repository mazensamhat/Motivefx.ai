"""Saved-copy search and export acceptance with isolated compiled UI fixtures."""
from pathlib import Path
import importlib.util,json,csv,os
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)

def record(identity,symbol,market,provider,summary,invalidated):
    return dict(id=identity,savedAt=r.NOW,evidence=dict(id=identity,symbol=symbol,market=market,summary=summary,provider=provider,observedAt=None,kind='observed',freshness='unknown',score=None,risk='unknown',limitations=['Independent verification unavailable'],invalidatedBy=invalidated))

records=[record('filing','NVDA','trades','SEC filing','Semiconductor demand observation','A corrected filing'),record('volume','BTC','crypto','Market activity feed','Reported trading volume','Revised volume totals'),record('rates','Rate decision','predictions','Event market','Crowd pricing observation','Market resolution')]
r.RESP['/api/intel/research']={'records':records}
OUT=ROOT/'test-results/saved-research-browser';OUT.mkdir(parents=True,exist_ok=True)
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web',open_tools=False,entry_hash='#research-evidence')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        saved=page.get_by_role('region',name='Saved research',exact=True)
        rows=saved.locator('.research-saved-list article')
        rows.first.wait_for()
        assert rows.count()==3
        query=saved.get_by_role('searchbox',name='Search saved research')
        market=saved.get_by_role('combobox',name='Saved research market')
        # Source search and a selection that remains valid after filtering it out.
        query.fill(' sec FILING ')
        assert rows.count()==1 and 'NVDA' in rows.inner_text()
        rows.get_by_role('checkbox').check()
        query.fill('revised volume')
        assert rows.count()==1 and 'BTC' in rows.inner_text()
        assert '1 selected across all filters' in saved.inner_text()
        assert saved.get_by_role('region',name='Evidence comparison').is_visible()
        assert 'NVDA' in saved.get_by_role('region',name='Evidence comparison').inner_text()
        with page.expect_download() as info:saved.get_by_role('button',name='Export CSV',exact=True).click()
        selected_path=OUT/f'selected-{width}.csv';info.value.save_as(selected_path)
        with selected_path.open(encoding='utf-8-sig',newline='') as f:selected_rows=list(csv.DictReader(f))
        assert len(selected_rows)==1 and selected_rows[0]['symbol']=='NVDA'
        assert selected_rows[0]['invalidated_by']=='A corrected filing'
        saved.get_by_role('button',name='Clear selection',exact=True).click()
        assert saved.get_by_role('region',name='Evidence comparison').count()==0
        market.select_option('trades')
        assert rows.count()==0
        assert 'No saved copies match these filters' in saved.inner_text()
        # No selection still exports all retained copies, never just filtered rows.
        with page.expect_download() as info:saved.get_by_role('button',name='Export JSON',exact=True).click()
        all_path=OUT/f'all-{width}.json';info.value.save_as(all_path)
        exported=json.loads(all_path.read_text(encoding='utf-8'))
        assert len(exported['records'])==3
        assert 'not current evidence' in exported['notice']
        query.fill('')
        assert rows.count()==1 and 'NVDA' in rows.inner_text()
        market.select_option('all')
        query.fill('verification unavailable')
        assert rows.count()==3
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        assert not any(path=='/api/intel/prefs' for path in page.evaluate('window.__qaRequests'))
        cases.append(dict(width=width,theme=theme,sourceAndEvidenceSearch=True,marketFilter=True,comparisonSurvivesFiltering=True,selectedCsvAndAllJsonScope=True))
        ctx.close()
    browser.close()
(OUT/'report.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
