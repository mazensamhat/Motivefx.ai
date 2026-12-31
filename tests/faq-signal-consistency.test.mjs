import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {loadSiteModule} from './load-site-module.mjs';
const req=createRequire(new URL('../web/package.json',import.meta.url));
const runtime=req('react/jsx-runtime'), react=req('react'),{renderToStaticMarkup}=req('react-dom/server');
const items=await loadSiteModule('../apps/site/src/content/faq/items.ts');
const answer='Motive Signal is a 0–100 score that summarizes how strongly the available research factors agree. It is not a measure of confidence, an outcome probability, or a buy/sell recommendation.';
const mocks={'react':{...react,useState:()=>[2,()=>{}]},'react/jsx-runtime':runtime,'next/link':{default:({children,...p})=>runtime.jsx('a',{...p,children})},'@/content/faq/items':items,'@/lib/site-config':{SITE:{description:'Research tools.'}}};
test('shared FAQ and permalink retain precise signal meaning',()=>{assert.equal(items.FAQ_ITEMS.find(x=>x.question==='What is Motive Signal?').answer,answer);assert.equal(items.getFaqBySlug('what-is-motive-signal').answer,answer);assert.equal(items.LANDING_FAQS[2].answer,answer);});
test('homepage accordion and full FAQ render the same answer when opened',async()=>{for(const [file,name] of [['landing-faq','LandingFaq'],['../content/faq-hub','FaqHubContent']]){const component=await loadSiteModule(`../apps/site/src/components/marketing/${file}.tsx`,mocks);const html=renderToStaticMarkup(runtime.jsx(component[name],{}));assert.ok(html.includes(answer));assert.ok(!html.includes('0–100 confidence score'));}});
test('homepage and full FAQ structured data use the shared exact answer',async()=>{
 const seo=await loadSiteModule('../apps/site/src/lib/seo.ts',{'./motive-family':{MOTIVE_CORP:{}},'./site-config':{SITE:{}},'./social':{SOCIAL_LINKS:{}},'./store-links':{},'./tiers':{}});
 const json=await loadSiteModule('../apps/site/src/components/seo/json-ld.tsx',{'react/jsx-runtime':runtime});
 for(const list of [items.LANDING_FAQS,items.FAQ_ITEMS]){const data=seo.faqJsonLd(list);assert.equal(data.mainEntity.find(x=>x.name==='What is Motive Signal?').acceptedAnswer.text,answer);const html=renderToStaticMarkup(runtime.jsx(json.JsonLdScript,{data}));assert.ok(html.includes(answer));}
 for(const [path,list] of [['page.tsx','LANDING_FAQS'],['faq/page.tsx','FAQ_ITEMS']])assert.ok((await readFile(new URL(`../apps/site/src/app/${path}`,import.meta.url),'utf8')).includes(`faqJsonLd(${list})`));
});
test('methodology keeps signal and confidence distinct',async()=>{const method=await readFile(new URL('../apps/site/src/app/motive-signal/page.tsx',import.meta.url),'utf8');assert.match(method,/0–100 confluence score/);assert.match(method,/not the model&apos;s confidence value/);assert.match(method,/not a calibrated outcome probability/);});
