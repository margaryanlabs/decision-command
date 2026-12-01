import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const port=await new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})});
const startServer=()=>spawn(process.execPath,[fileURLToPath(new URL('./serve-pwa.mjs',import.meta.url))],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
let server=startServer();
const ready=s=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('server timeout')),10000);s.once('error',e=>{clearTimeout(t);reject(e)});s.once('exit',c=>{clearTimeout(t);reject(Error('server exit '+c))});s.stdout.on('data',v=>{if(String(v).includes('static preview listening')){clearTimeout(t);resolve()}})});
const stop=s=>new Promise((resolve,reject)=>{if(s.exitCode!==null||s.signalCode!==null)return resolve();s.once('exit',resolve);s.once('error',reject);s.kill()});
let browser;
try{
 await ready(server);
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'allow'});
 const page=await context.newPage();const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+port,{waitUntil:'domcontentloaded'});
 const nav=page.getByRole('navigation',{name:'VETO'});await nav.waitFor();
 assert.equal(await page.locator('.app-settings').isVisible(),false);
 await page.locator('header button').nth(2).click();assert.equal(await page.locator('.app-settings').isVisible(),true);
 await page.locator('header button').nth(2).click();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready});
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:15000});
 let checked=0;
 for(const width of [320,360,375,390,393,414,430,600,700,820,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:width>1000?900:844});
  for(const mode of ['dark','light']){
   const theme=page.locator('header button').nth(1);
   if((await page.locator('.app').getAttribute('class')).includes('light')!==(mode==='light'))await theme.click();
   for(const language of ['en','ru']){
    const lang=page.locator('header button').first();
    if(await page.locator('html').getAttribute('lang')!==language)await lang.click();
    for(let i=0;i<5;i++){
     await nav.getByRole('button').nth(i).click();
     await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===1);
     const visible=page.locator('.pane-slot:not([hidden]) > .workspace');assert.equal(await visible.count(),1);
     if(i===2){await page.locator('.embedded-terminal .v10-workspace[data-professional-preview=true]').waitFor({timeout:25000});assert.equal(await page.locator('.embedded-terminal iframe').count(),0);assert.equal(new URL(page.url()).origin,'http://127.0.0.1:'+port);}
     const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);
     assert.equal(overflow,false,'horizontal overflow '+width+' '+mode+' '+language+' '+i);
     checked++;
    }
   }
  }
 }
 await page.setViewportSize({width:720,height:800});await nav.getByRole('button').first().click();
 await page.locator('header button').nth(2).click();
 await page.locator('.dual select').selectOption('charts');
 await page.locator('header button').nth(2).click();
 await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===2);
 await page.setViewportSize({width:360,height:800});
 await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===1);
 console.log('PWA responsive QA PASS: '+checked+' combinations, compact settings and split collapse');
 await stop(server);
 // Real origin outage, not a synthetic navigator.onLine event. SW must supply shell.
 await assert.rejects(fetch('http://127.0.0.1:'+port+'/version.json',{signal:AbortSignal.timeout(3000)}));
 await page.reload({waitUntil:'domcontentloaded'});await nav.waitFor();
 await page.locator('.network-status').waitFor();await nav.getByRole('button').nth(2).click();
 assert.ok(await page.locator('.charts-workspace').isVisible());
 await page.locator('.embedded-terminal .v10-workspace').waitFor({timeout:25000});
 const cached=await page.evaluate(async()=>{const keys=await caches.keys();const found=[];for(const k of keys)if(k.startsWith('veto-mobile-shell-'))for(const r of await(await caches.open(k)).keys())found.push(r.url);return found});
 assert.ok(cached.length>=9);assert.ok(cached.every(x=>!x.includes('/api/')&&new URL(x).origin===locationOrigin(x)));
 function locationOrigin(x){return 'http://127.0.0.1:'+port}
 server=startServer();await ready(server);
 await page.locator('.network-status').waitFor({state:'hidden',timeout:25000});
 assert.deepEqual(errors,[]);
 console.log('PWA Chromium QA PASS: '+checked+' viewport/theme/language/tab checks; split collapse; real origin-outage shell reload; recovery; '+cached.length+' cached static URLs; no page errors');
 await context.close();
}finally{await browser?.close();server.kill()}
