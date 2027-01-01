"""Compiled Sports source/quota rendering. Fixtures only; no accounts/providers/devices/notifications."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('odds_layout',ROOT/'tests/responsive-layout.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
OUT=ROOT/'test-results/odds-provenance';OUT.mkdir(parents=True,exist_ok=True)
cases=[('odds','the_odds_api',77,499,'Live \u00b7 Odds API',['499 Odds credits left'],['Sharp requests left']),
 ('sharp','sharp_api',77,499,'Live \u00b7 SharpAPI',['77 Sharp requests left'],['Odds credits left']),
 ('mixed-zero','mixed',0,0,'Live \u00b7 SharpAPI + Odds API',['0 Sharp requests left','0 Odds credits left'],[]),
 ('unknown',None,77,499,'Live',[],['Sharp requests left','Odds credits left']),
 ('odds-unknown','the_odds_api',77,None,'Live \u00b7 Odds API',[],['Sharp requests left','Odds credits left']),
 ('unavailable',None,None,None,'Unavailable',[],['Sharp requests left','Odds credits left'])]
reports=[]
base_line=dict(r.RESP['/api/betting/line-moves'])
with sync_playwright() as p:
 opts=dict(headless=True,args=['--no-sandbox'])
 if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**opts)
 for width in [390,1440]:
  for name,provider,sharp,odds,label,wanted,absent in cases:
   payload=dict(base_line);payload.update(source='live',provider=provider,updatedAt='2027-01-01T20:00:00Z',quota=dict(sharp_api=dict(remaining=sharp),the_odds_api=dict(remaining=odds)))
   if name=='unavailable':payload.update(items=[],source='demo',error='Live requested-league lines unavailable.')
   r.RESP['/api/betting/line-moves']=payload
   ctx,page,errors=r.render(browser,width,'web',False)
   r.navigate(page,'betting')
   settled=page.locator('.mf-stat-card').filter(has=page.get_by_text('Settled',exact=True))
   assert settled.locator('.mf-stat-val').inner_text()=='\u2014',settled.inner_text()
   card=page.locator('.card').filter(has=page.get_by_role('heading',name='Line Movement',exact=True))
   card.locator('.card-header .card-meta').filter(has_text=label).wait_for()
   text=card.locator('.card-meta').first.inner_text()
   for value in wanted:assert value in text,(name,text,value)
   for value in absent:assert value not in text,(name,text,value)
   if name=='unavailable':
    assert 'Live odds unavailable.' in card.inner_text()
    assert 'Sample' not in card.inner_text()
   if name=='unknown':assert 'SharpAPI' not in text and 'Odds API' not in text,text
   assert card.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),(name,width)
   assert not errors,errors
   if (name,width) in [('odds',390),('mixed-zero',1440)]:card.screenshot(path=str(OUT/f'{name}-{width}.png'))
   reports.append(dict(case=name,width=width,sourceLabel=text,data='Controlled fixture, not production data'))
   ctx.close()
 browser.close()
(OUT/'report.json').write_text(json.dumps(reports,indent=2),encoding='utf-8');print('PASS',len(reports),'compiled Sports source/quota cases')
