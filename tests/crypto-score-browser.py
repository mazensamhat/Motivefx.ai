"""Compiled web checks with controlled fixtures; no provider, account or device changes."""
from pathlib import Path
import copy, importlib.util, json, os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('score_layout',ROOT/'tests/responsive-layout.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
OUT=ROOT/'test-results/crypto-score';OUT.mkdir(parents=True,exist_ok=True)
brief=copy.deepcopy(r.BRIEF)
brief['probabilityViews']=[]
brief['opportunities']=[dict(id='crypto-BTC',module='crypto',symbol='BTC',title='Market activity context',stance='unassessed',confidence=None,scoreStatus='UNAVAILABLE',scoreReason='Activity alone does not establish a directional score. Historical validation is incomplete.',expectedMove='Trading-volume context',riskLevel='unknown',stars=0,signals=['Trading volume'],reasons=['Controlled fixture: unsigned volume is context, not directional evidence.'],dataQuality=dict(provider='Controlled fixture',observedAt=r.NOW,freshness='fresh',kind='derived',independentSources=1,confidence=50))]
r.RESP['/api/home/briefing']=brief
r.RESP['/api/advisor/crypto/analyze']=dict(summary='Controlled fixture: directional scores unavailable',recommendations=[dict(symbol='BTC',action='unassessed',confidence=None,headline='Activity context',reasoning='Controlled fixture',reasons=['No symbol-based score is substituted.'],signals=['Market activity'])],picks=[],deep_scans=[])
reports=[]
with sync_playwright() as p:
 opts=dict(headless=True,args=['--no-sandbox'])
 if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**opts)
 for width in [320,390,1440]:
  ctx,page,errors=r.render(browser,width,'web',True)
  card=page.locator('.v2-pick-card').first;card.wait_for()
  text=card.inner_text();assert '—' in text and 'Historical validation is incomplete' in text and 'UNASSESSED' in text,text
  assert '67' not in card.locator('.v2-signal').inner_text(),text
  assert card.locator('a.score-history-link').count()==1
  assert card.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),(width,'Today')
  reports.append(dict(width=width,surface='Today',text=text))
  radar=page.locator('.or-board').first;radar.wait_for()
  text=radar.inner_text();assert 'SCORE UNAVAILABLE' in text,text
  assert radar.get_by_label('Signal score unavailable').count()==1
  assert radar.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),(width,'Radar')
  reports.append(dict(width=width,surface='Radar',text=text))
  r.navigate(page,'crypto')
  advisor=page.locator('.advisor-card').first;advisor.get_by_text('Unassessed',exact=True).first.wait_for()
  text=advisor.inner_text();assert 'Unavailable' in text and 'No symbol-based score' in text,text
  assert advisor.get_by_label('Signal score unavailable').count()==1
  assert 'NaN' not in text and '68 / 100' not in text and '55 / 100' not in text,text
  assert advisor.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),(width,'Crypto',advisor.evaluate('(e)=>({width:e.clientWidth,scroll:e.scrollWidth,children:[...e.querySelectorAll("*")].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>({cls:x.className,width:x.clientWidth,scroll:x.scrollWidth})).slice(0,10)})'))
  if width in [390,1440]:advisor.screenshot(path=str(OUT/f'crypto-{width}.png'))
  reports.append(dict(width=width,surface='Crypto',text=text))
  assert not errors,errors
  ctx.close()
 browser.close()
(OUT/'report.json').write_text(json.dumps(reports,indent=2),encoding='utf-8')
print('PASS',len(reports),'compiled score integrity cases; controlled fixtures only')
