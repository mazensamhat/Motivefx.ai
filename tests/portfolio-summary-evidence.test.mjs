import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {loadSiteModule} from './load-site-module.mjs';
const require=createRequire(new URL('../web/package.json',import.meta.url));
const runtime=require('react/jsx-runtime'),{renderToStaticMarkup}=require('react-dom/server');
const series=await loadSiteModule('../web/src/utils/sparkline.ts');
let generated=0,charts=0;
const chart=await loadSiteModule('../web/src/components/PortfolioGrowthChart.tsx',{
 'react/jsx-runtime':runtime,'lucide-react':{TrendingUp:()=>null,TrendingDown:()=>null},
 '../brand/moduleBrand':{MODULE_BRAND:{trades:{accent:'#aaa'},crypto:{accent:'#aaa'},betting:{accent:'#aaa'},predictions:{accent:'#aaa'}}},
 '../utils/sparkline':{...series,generateGrowthSeries:(...args)=>{generated++;return series.generateGrowthSeries(...args);}},
 './NeonAreaChart':{NeonAreaChart:()=>{charts++;return runtime.jsx('svg',{'aria-label':'Controlled chart fixture'});}},
});
const {PortfolioOverview}=await loadSiteModule('../web/src/components/PortfolioOverview.tsx',{'react/jsx-runtime':runtime,'./PortfolioGrowthChart':chart});
const render=(props={})=>renderToStaticMarkup(runtime.jsx(PortfolioOverview,{label:'Recorded value',value:10000,module:'trades',...props}));
test('live value cannot create allocation, alignment percentage or a historical growth series',()=>{
 const before=generated,markup=render();
 assert.match(markup,/10,000.00/);assert.match(markup,/Recorded allocation/);assert.match(markup,/Historical outcome rate/);
 assert.match(markup,/Portfolio history is unavailable in this summary/);assert.doesNotMatch(markup,/4,700|72%|30-Day|Signal alignment|svg/);
 assert.equal(generated,before);assert.equal(charts,0);
});
test('real zero value/allocation stay zero; missing or invalid allocation stays unknown',()=>{
 const zero=render({value:0,activeStakes:0});assert.match(zero,/\$0.00/);assert.doesNotMatch(zero,/Allocation is not supplied/);
 for(const value of [undefined,NaN,Infinity,-1]){const html=render({activeStakes:value});assert.match(html,/Allocation is not supplied/);assert.doesNotMatch(html,/4,700/);}
});
test('missing or nonfinite summary values do not render a fabricated portfolio',()=>{
 for(const value of [null,undefined,NaN,Infinity,-Infinity])assert.equal(render({value}),'');
});
test('generated series require explicit simulation and label themselves as illustrations',()=>{
 const before=generated,html=render({simulation:true,module:'betting'});
 assert.equal(generated,before+1);assert.match(html,/Illustrative simulation/);assert.match(html,/Generated illustration/);assert.match(html,/Not recorded returns/);assert.doesNotMatch(html,/30-Day Workspace Growth|Current session|30 Days ago/);
});
