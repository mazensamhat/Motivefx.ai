import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule,siteRequire} from './load-site-module.mjs';
test('both catalogs offer four current plans while preserving legacy Elite access definitions',async()=>{
 for(const path of ['../apps/site/src/lib/tiers.ts','../web/src/config/pricingTiers.ts']){
  const m=await loadSiteModule(path);
  assert.deepEqual(Array.from(m.AVAILABLE_PRICING_TIERS,t=>t.id),['lite','pro','ultra','ultra_plus']);
  assert.equal(m.tierById('elite').intelligenceMarketsIncluded,'all');
  assert.equal(m.requiredMarketPicks('elite'),null);
  assert.equal(m.upgradeTiersFrom('ultra_plus',{subscribed:true}).length,0);
  assert.equal(m.upgradeTiersFrom('elite',{subscribed:true}).length,0);
  assert.equal(m.upgradeTiersFrom(null).some(t=>t.id==='elite'),false);
 }
});
test('retired Elite checkout is rejected before any billing or customer work',async()=>{
 const unexpected=()=>{throw Error('Retired checkout touched billing');};
 const route=await loadSiteModule('../apps/site/src/app/api/subscription/checkout/route.ts',{'@motivefx/database':{prisma:{}},zod:siteRequire('zod'),'@/lib/api':{badRequest:error=>({status:400,error}),json:unexpected,serverError:unexpected},'@/lib/db-check':{isDatabaseConfigured:unexpected,databaseConfigHint:unexpected},'@/lib/stripe':{isStripeConfigured:unexpected,getStripe:unexpected,getTierPriceId:unexpected},'@/lib/tiers':{validateSelectedMarkets:unexpected}});
 const result=await route.POST(new Request('http://localhost/api/subscription/checkout',{method:'POST',body:JSON.stringify({tier:'elite',email:'qa@example.test'})}));
 assert.equal(result.status,400);assert.match(result.error,/no longer available/);
 const legacy=await loadSiteModule('../apps/site/src/app/api/advisor/billing/annual-checkout/route.ts',{'@/lib/api':{json:(body,status)=>({body,status})}});
 assert.equal((await legacy.POST()).status,410);
});
