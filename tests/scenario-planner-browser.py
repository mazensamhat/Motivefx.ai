"""Compiled scenario-planning interaction and failed-refresh checks. Fixtures only."""
from pathlib import Path
import importlib.util,json,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('fixture',ROOT/'tests/responsive-layout.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
r.BRIEF['futureScenarios']['ensembleNote']='Illustrative ensemble of 81 paths'
r.BRIEF['futureScenarios']['branches']=[dict(id=str(i),label=label,probability=weight,effects=['If the seed develops, inspect source evidence.'],invalidators=['A newer source contradicts the hypothesis.']) for i,(label,weight) in enumerate(zip(['Gradual development','Acceleration','Fade or reversal'],[60,25,15]))]
WRAP="""() => {const original=window.fetch;window.__scenarioRequests=[];window.__scenarioFail=false;
window.fetch=async(url,init)=>{
 const path=new URL(String(url),'https://local.qa').pathname;
 if(path==='/api/intel/simulate'&&init?.method==='POST'){
  const body=JSON.parse(init.body);window.__scenarioRequests.push(body);
  if(window.__scenarioFail)return Response.json({error:'Controlled test failure'},{status:503});
  const branches=['Gradual development','Acceleration','Fade or reversal'].map((label,i)=>({id:String(i),label,probability:null,effects:['If the seed develops, compare source observations.'],invalidators:['A newer source contradicts the hypothesis.']}));
  return Response.json({simulation:{seedEvent:body.seedEvent,horizon:body.horizon,branches,disclaimer:'Educational unweighted hypotheses only.',generatedAt:'2026-12-29T18:00:00Z'}});
 }return original(url,init);
};}"""
cases=[]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,theme in [(320,'midnight-rose'),(390,'light-copper'),(768,'light-rose'),(1440,'dark-copper')]:
        ctx,page,errors=r.render(browser,width,'web')
        page.get_by_role('combobox',name='Workspace theme').select_option(theme)
        page.get_by_role('button',name='Open Pro tools',exact=True).click()
        planner=page.get_by_role('region',name='Scenario planner',exact=True);planner.wait_for()
        assert planner.locator('.phase2-branch').count()==3
        assert planner.locator('.phase2-branch-top span').all_inner_texts()==['Unweighted hypothesis']*3
        assert '81 paths' not in planner.inner_text()
        assert planner.get_by_role('combobox',name='Stance',exact=True).count()==0
        assert planner.get_by_text('What would challenge this hypothesis',exact=True).count()==3
        page.evaluate(WRAP)
        seed='How would lower semiconductor demand change the evidence?'
        planner.get_by_role('textbox',name='Seed event',exact=True).fill(seed)
        planner.get_by_role('combobox',name='Horizon',exact=True).select_option('7 days')
        planner.get_by_role('button',name='Build hypotheses',exact=True).click()
        planner.locator('.phase2-seed').get_by_text(seed,exact=True).wait_for()
        requests=page.evaluate('window.__scenarioRequests')
        assert len(requests)==1 and requests[0]['horizon']=='7 days'
        assert not {'baseProbability','pathCount','aggressiveness'}&requests[0].keys()
        page.evaluate('window.__scenarioFail=true')
        planner.get_by_role('textbox',name='Seed event',exact=True).fill('A second question')
        planner.get_by_role('button',name='Build hypotheses',exact=True).click()
        planner.get_by_role('alert').wait_for()
        assert 'Previous hypotheses are still shown' in planner.get_by_role('alert').inner_text()
        assert planner.locator('.phase2-seed').inner_text()==seed
        assert not planner.evaluate('(e)=>e.scrollWidth>e.clientWidth+2')
        assert not page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth+2')
        assert not errors,errors
        cases.append(dict(width=width,theme=theme,unweightedLegacyAndNewOutput=True,seedAndHorizon=True,invalidatorsVisible=True,failedRefreshRetainsPriorOutput=True))
        ctx.close()
    browser.close()
(ROOT/'test-results/scenario-planner-browser.json').write_text(json.dumps(cases,indent=2))
print(json.dumps(cases,indent=2))
