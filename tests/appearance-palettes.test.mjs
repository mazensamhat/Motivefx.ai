import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
async function fixture(saved={}) {
 const values=new Map(Object.entries(saved)),listeners=new Map(),dataset={},style={};
 const window={localStorage:{getItem:key=>values.get(key)??null,setItem:(k,v)=>values.set(k,v)},dispatchEvent:event=>listeners.get(event.type)?.(),addEventListener:(key,fn)=>listeners.set(key,fn),removeEventListener:key=>listeners.delete(key)};
 const api=await loadSiteModule('../web/src/lib/appearance.ts',{},'',{window,localStorage:window.localStorage,document:{documentElement:{dataset,style},querySelector:()=>null},Event});
 return {api,values,dataset,style,window,listeners};
}
test('all four palettes apply the correct light/dark controls and survive reload',async()=>{
 const f=await fixture();assert.equal(f.api.APPEARANCES.length,4);
 for(const theme of f.api.APPEARANCES){f.api.applyAppearance(theme,true);assert.equal(f.dataset.palette,theme);assert.equal(f.dataset.colorTheme,theme.startsWith('light-')?'light':'dark');assert.equal(f.style.colorScheme,f.dataset.colorTheme);assert.equal(f.api.appearanceSnapshot(),theme);const reload=await fixture(Object.fromEntries(f.values));assert.equal(reload.api.readAppearance(),theme);}
});
test('existing day/night choices migrate and invalid stored values have a safe default',async()=>{
 assert.equal((await fixture({motivefx_theme:'light'})).api.readAppearance(),'light-rose');
 assert.equal((await fixture({motivefx_theme:'dark'})).api.readAppearance(),'midnight-rose');
 assert.equal((await fixture({motivefx_theme_palette:'injected'})).api.readAppearance(),'midnight-rose');
});
test('theme changes notify consumers, sync tabs and tolerate restricted storage',async()=>{
 const f=await fixture();let changes=0;const stop=f.api.subscribeAppearance(()=>changes++);
 f.api.applyAppearance('dark-copper',true);assert.equal(changes,1);
 f.values.set('motivefx_theme_palette','light-copper');f.listeners.get('storage')({key:'motivefx_theme_palette'});assert.equal(f.api.appearanceSnapshot(),'light-copper');assert.equal(changes,2);
 f.window.localStorage.setItem=()=>{throw Error('storage blocked');};assert.doesNotThrow(()=>f.api.applyAppearance('midnight-rose',true));assert.equal(f.api.appearanceSnapshot(),'midnight-rose');
 stop();assert.equal(f.listeners.size,0);
});
