"""Replay source metadata and observation times using compiled fixtures."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
def item(market,score,delta):
    return dict(symbol='BTC',market=market,currentSignal=score,previousSignal=70 if delta is not None else None,delta=delta,confidence=None,stance='watch',engineVersion='V4',recordedAt=r.NOW,evidence=[],latestOutcome=None,history=[dict(motiveSignal=score,confidence=None,stance='watch',recordedAt=r.NOW,engineVersion='V4',evidence=[dict(provider='Recorded feed',group='market_momentum',observedAt=r.NOW,confidence=None)],outcomes=[])])
r.RESP['/api/intel/track-record']=dict(generatedAt=r.NOW,snapshotCount=3,pendingOutcomes=2,resolvedOutcomes=0,minimumResolvedForScore=30,readiness='COLLECTING_OUTCOMES',score=None,note='Collecting outcomes; no forecast probability.',calibration=dict(evaluatorVersion='V4',evaluated=0,forecastReady=False,buckets=[]),recentOutcomes=[],replay=[item('crypto',72.4,2.4),item('stocks',60,None)],replayCoverage=dict(sampledSnapshots=3,sampleLimit=300,note='Replay uses the latest 300 snapshots, up to eight per recorded market/symbol, 18 returned instruments and 12 displayed cards. Movement is not a fixed-period return. Missing compatible observations remain unknown.'))
source_time='2026-10-01T18:00:00Z'
r.RESP['/api/intel/track-record']['replay'][0]['history'][0]['evidence']=[dict(provider='Recorded feed',group='market_activity',observedAt=source_time,confidence=None),dict(provider=None,group=None,observedAt=None,confidence=None)]
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        panel=page.locator('#v2-track-record');panel.wait_for()
        assert panel.locator('.v2-replay-card').count()==2
        assert '72.4' in panel.inner_text() and '+2.4 points' in panel.inner_text()
        assert 'No compatible prior comparison established' in panel.inner_text()
        assert 'latest 300 snapshots' in panel.inner_text()
        toggles=panel.locator('.v2-replay-toggle')
        toggles.nth(0).click()
        assert toggles.nth(0).get_attribute('aria-expanded')=='true'
        assert toggles.nth(1).get_attribute('aria-expanded')=='false'
        assert 'Provider unavailable' in panel.inner_text()
        assert 'Evidence group unavailable' in panel.inner_text()
        assert 'Source observation time unavailable' in panel.inner_text()
        assert 'Snapshot recorded' in panel.inner_text()
        assert panel.locator('.v2-replay-timeline li time').get_attribute('datetime')==source_time
        assert 'Model: V4' in panel.locator('.v2-replay-timeline').inner_text()
        assert panel.locator('.v2-replay-timeline > div > time').get_attribute('datetime')==r.NOW
        toggles.nth(1).click()
        assert toggles.nth(0).get_attribute('aria-expanded')=='false'
        assert toggles.nth(1).get_attribute('aria-expanded')=='true'
        assert not panel.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,marketTimelinesIndependent=True,unknownComparisonsVisible=True))
        ctx.close()
    browser.close()
(ROOT/'test-results/replay-evidence-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
