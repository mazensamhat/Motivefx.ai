"""Live-mode summary evidence on all five compiled desks. Controlled fixtures, no providers or customer writes."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('summary_layout',ROOT/'tests/responsive-layout.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
OUT=ROOT/'test-results/portfolio-summary';OUT.mkdir(parents=True,exist_ok=True)
result=dict(summary='Controlled portfolio summary fixture',portfolio_value=10000,recommendations=[dict(symbol='QA',matchup='QA research',action='hold',confidence=99,headline='Controlled fixture',reasoning='Not actual market advice',signals=[])],picks=[],deep_scans=[])
for module in ['trades','crypto','penny','betting','predictions']:r.RESP[f'/api/advisor/{module}/analyze']=result
reports=[]
with sync_playwright() as p:
 opts=dict(headless=True,args=['--no-sandbox'])
 if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**opts)
 for width in [390,1440]:
  for tab in ['stocks','crypto','penny','betting','predictions']:
   ctx,page,errors=r.render(browser,width,'web',False)
   r.navigate(page,tab)
   if tab=='penny':
    card=page.locator('.mf-dual-stats');card.get_by_text('Inventory Value',exact=True).wait_for()
    text=card.inner_text();assert '$10,000' in text,text
    assert 'outcome history' in text.casefold() and 'potential profit' not in text.casefold() and 'est. upside' not in text.casefold() and '$1,600' not in text,text
   else:
    card=page.locator('.hero-metric-panel');card.wait_for()
    text=card.inner_text();assert '$10,000.00' in text,text
    assert 'Portfolio history is unavailable in this summary.' in text,text
    assert 'recorded allocation' in text.casefold() and 'historical outcome rate' in text.casefold(),text
    assert card.locator('svg').count()==0,'Live summary must not draw synthetic history or an inferred win-rate gauge'
    assert '30-Day' not in text and 'Illustrative simulation' not in text and 'Signal alignment' not in text and '$4,700' not in text,text
   assert 'demo' not in text.casefold() and '16%' not in text,text
   assert card.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),(width,tab)
   assert not errors,errors
   if (width,tab) in [(390,'stocks'),(1440,'penny')]:card.screenshot(path=str(OUT/f'{tab}-{width}.png'))
   reports.append(dict(width=width,tab=tab,summary=text,data='Controlled fixture, not customer portfolio data'))
   ctx.close()
 browser.close()
(OUT/'report.json').write_text(json.dumps(reports,indent=2),encoding='utf-8');print('PASS',len(reports),'compiled portfolio summary cases')
