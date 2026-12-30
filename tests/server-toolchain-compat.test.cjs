const {test}=require('node:test');
const {createRequire}=require('module'),path=require('path'),assert=require('assert');
const site=createRequire(path.resolve('apps/site/package.json'));
const next=createRequire(site.resolve('next/package.json'));
const postcss=next('postcss');
const stripe=createRequire(site.resolve('stripe'));
const qs=stripe('qs');
const db=createRequire(path.resolve('packages/database/package.json'));
const prisma=createRequire(db.resolve('prisma/package.json'));
const config=createRequire(prisma.resolve('@prisma/config'));
const Schema=config('effect/Schema');
test('server CSS, query parsing and schema dependencies remain compatible',async()=>{
 const result=await postcss([]).process('.fixture { color: red }',{from:'fixture.css',to:'fixture.out.css',map:{inline:false}});
 assert.ok(result.css.includes('color: red'));assert.ok(result.map.toJSON().sources.includes('fixture.css'));
 const params={name:'fixture',tags:['one','two']};assert.deepEqual(qs.parse(qs.stringify(params)),params);
 assert.equal(Schema.decodeUnknownSync(Schema.String)('fixture'),'fixture');
 assert.equal(typeof config('deepmerge-ts').deepmerge,'function');
 console.log(JSON.stringify({postcss:next('postcss/package.json').version,qsParsing:true,effectSchema:true,sourceMap:true}));
});
