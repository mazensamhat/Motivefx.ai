"""Crypto data availability on the compiled entry point. Controlled fixtures only; no providers/devices/notifications."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('crypto_layout',ROOT/'tests/responsive-layout.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
OUT=ROOT/'test-results/crypto-availability';OUT.mkdir(parents=True,exist_ok=True)
script="""(()=>{const mode=MODE,original=window.fetch;window.__cryptoReads=0;window.fetch=async(u,o)=>{const url=new URL(String(u),'https://local.qa');if(url.pathname==='/api/crypto/whale-alerts'){const n=++window.__cryptoReads;if(mode==='http-error'||(mode==='stale'&&n>1))return Response.json(null,{status:503});if(mode==='unavailable'||(mode==='recover'&&n===1))return Response.json({items:[],meta:{status:'WHALE_FEED_UNAVAILABLE',sourceType:'NONE',updatedAt:'2027-01-01T00:00:00Z'}});return Response.json({items:[{asset:'BTC',amountUsd:12000000,price:95000,from:'24h volume proxy',to:'spot bid (net)',direction:'deposit',note:'QA volume proxy, not a single whale tx',timestamp:'2027-01-01T00:00:00Z',sourceType:'DERIVED',simulation:false}],meta:{status:'OK',sourceType:'DERIVED',provider:'qa-fixture',updatedAt:'2027-01-01T00:00:00Z'}});}return original(u,o);};})();"""
reports=[]
with sync_playwright() as p:
 opts=dict(headless=True,args=['--no-sandbox'])
 if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
 browser=p.chromium.launch(**opts)
 for width in [390,1440]:
  for mode in ['unavailable','http-error','stale','recover']:
   ctx,page,errors=r.render(browser,width,'web',False,extra_init=script.replace('MODE',json.dumps(mode)))
   r.navigate(page,'crypto')
   card=page.locator('.card').filter(has=page.get_by_role('heading',name='Crypto market activity',exact=True))
   if mode=='stale':
    card.get_by_text('Volume proxy',exact=True).wait_for()
    page.evaluate("window.dispatchEvent(new CustomEvent('motivefx:retry-feed',{detail:{path:'/crypto/whale-alerts'}}))")
    card.get_by_text('Last loaded market activity. Refresh failed; these observations may be stale.',exact=True).wait_for()
    assert 'BTC' in card.inner_text() and 'Volume proxy' in card.inner_text()
   else:
    card.get_by_text('Market activity data is unavailable. Missing coverage does not mean no activity.',exact=True).wait_for()
    assert 'No whale alerts.' not in card.inner_text()
    if mode=='recover':
     page.evaluate("window.dispatchEvent(new CustomEvent('motivefx:retry-feed',{detail:{path:'/crypto/whale-alerts'}}))")
     card.get_by_text('Volume proxy',exact=True).wait_for()
     assert 'unavailable' not in card.inner_text() and 'BTC' in card.inner_text()
   assert card.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2')
   assert not errors,errors
   card.screenshot(path=str(OUT/f'{mode}-{width}.png'))
   reports.append(dict(width=width,case=mode,reads=page.evaluate('window.__cryptoReads'),data='Controlled fixture, not a production outage'))
   ctx.close()
 browser.close()
(OUT/'report.json').write_text(json.dumps(reports,indent=2),encoding='utf-8');print('PASS',reports)
