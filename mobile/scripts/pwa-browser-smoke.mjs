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
 const welcome=page.locator('.first-experience');
 await welcome.waitFor();
 assert.equal(await page.locator('#veto-launch').count(),0,'bootstrap shell removed on app commit');assert.equal(await welcome.getAttribute('data-first-experience'),'intelligence');
 assert.equal(await welcome.locator('[data-welcome-art="intelligence"]').count(),1);
 assert.equal(await welcome.locator('.mfe-art').getAttribute('aria-hidden'),'true');
 assert.equal(await welcome.locator('h1').count(),1);
 assert.equal(await welcome.locator('h1').evaluate(e=>document.activeElement===e),true,'stage title receives programmatic focus');
 assert.equal(await welcome.locator('h1').evaluate(e=>getComputedStyle(e).outlineStyle),'none','noninteractive heading has no focus ring');
 await welcome.getByRole('button',{name:'Continue',exact:true}).focus();
 assert.notEqual(await welcome.getByRole('button',{name:'Continue',exact:true}).evaluate(e=>getComputedStyle(e).outlineStyle),'none','interactive keyboard focus remains visible');
 assert.equal(await welcome.locator('.mfe-scene').evaluate(e=>getComputedStyle(e).animationName),'none');
 await welcome.getByRole('button',{name:'Continue',exact:true}).click();
 assert.equal(await welcome.getAttribute('data-first-experience'),'markets');
 assert.equal(await welcome.locator('[data-welcome-art="markets"]').count(),1);
 assert.equal(await welcome.locator('.mfe-art').getAttribute('aria-hidden'),'true');
 await welcome.getByRole('button',{name:'Continue',exact:true}).click();
 assert.equal(await welcome.getAttribute('data-first-experience'),'continuity');
 assert.equal(await welcome.locator('[data-welcome-art="continuity"]').count(),1);
 assert.equal(await welcome.locator('.mfe-art').getAttribute('aria-hidden'),'true');
 await welcome.getByRole('button',{name:'Continue',exact:true}).click();
 assert.equal(await welcome.getAttribute('data-first-experience'),'access');
 assert.equal(await welcome.locator('[data-welcome-art="access"]').count(),1);
 assert.equal(await welcome.locator('.mfe-art').getAttribute('aria-hidden'),'true');
 await welcome.getByRole('button',{name:'Explore as guest',exact:true}).click();
 await welcome.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>localStorage.getItem('veto-first-experience-v1')),'complete');
 await page.reload({waitUntil:'domcontentloaded'});
 const nav=page.getByRole('navigation',{name:'VETO',exact:true});await nav.waitFor();
 assert.equal(await welcome.count(),0,'welcome is not replayed on reload');
 assert.equal(await nav.count(),1,'one uniquely named global app navigation');
 assert.equal(await page.locator('.product-markets').count(),0,'market workspace must not mount on cold AI startup');
 assert.equal(await page.locator('.embedded-terminal').count(),0,'terminal must not mount on cold AI startup');
 const coldStart=await page.evaluate(()=>{const nav=performance.getEntriesByType('navigation')[0];const scripts=performance.getEntriesByType('resource').filter(e=>e.initiatorType==='script'||new URL(e.name,location.href).pathname.endsWith('.js'));return {domContentLoadedMs:nav?.domContentLoadedEventEnd??null,jsResourceCount:scripts.length,decodedJsBytes:scripts.reduce((n,e)=>n+e.decodedBodySize,0)}});
 console.log('MOBILE COLD START MEASURED (Chromium, no device SLA): '+JSON.stringify(coldStart));
 await nav.getByRole('button').nth(1).click();
 await page.reload({waitUntil:'domcontentloaded'});await nav.waitFor();
 assert.equal(await nav.getByRole('button').nth(1).getAttribute('aria-current'),'page','public workspace restored');
 await page.locator('[data-header-action=settings]').click();
 await page.getByLabel('Resume last public workspace',{exact:false}).uncheck();
 await page.keyboard.press('Escape');await page.locator('.app-settings').waitFor({state:'hidden'});await page.reload({waitUntil:'domcontentloaded'});await nav.waitFor();
 assert.equal(await nav.getByRole('button').nth(0).getAttribute('aria-current'),'page','disabled resume starts AI');
 await page.locator('[data-header-action=settings]').click();
 await page.getByLabel('Resume last public workspace',{exact:false}).check();
 await page.keyboard.press('Escape');await page.locator('.app-settings').waitFor({state:'hidden'});
 assert.equal(await page.locator('.app-settings').isVisible(),false);
 await page.locator('[data-header-action=settings]').click();assert.equal(await page.locator('.app-settings').isVisible(),true);
 await page.keyboard.press('Escape');
 await page.locator('.app-settings').waitFor({state:'hidden'});
 assert.equal(await page.locator('[data-header-action=settings]').evaluate(e=>e===document.activeElement),true);
 await page.evaluate(async()=>{await navigator.serviceWorker.ready});
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:15000});
 let checked=0;
 for(const width of [320,360,375,390,393,414,430,600,700,820,1024,1280,1440,1920]){
  await page.setViewportSize({width,height:width>1000?900:844});
  for(const mode of ['dark','light']){
   const theme=page.locator('[data-header-action=theme]');
   if((await page.locator('.app').getAttribute('class')).includes('light')!==(mode==='light'))await theme.click();
   const tile=mode==='light'?'rgb(255, 255, 255)':'rgb(10, 10, 12)';
   const ink=mode==='light'?'rgb(25, 25, 29)':'rgb(245, 245, 246)';
   await page.waitForFunction(({tile,ink})=>{const mark=document.querySelector('.app>header [data-veto-mark]');return mark&&getComputedStyle(mark.querySelector('[data-mark-part=tile]')).fill===tile&&getComputedStyle(mark.querySelector('[data-mark-part=left]')).fill===ink},{tile,ink});
   assert.equal(await page.locator('meta[name=theme-color]').getAttribute('content'),mode==='light'?'#F5F5F6':'#0A0A0C');
   const palette=await page.locator('.app').evaluate(el=>{const s=getComputedStyle(el);return {bg:s.backgroundColor,fg:s.color,brand:s.getPropertyValue('--burgundy').trim(),target:s.getPropertyValue('--touch-target').trim()}});
   assert.equal(palette.bg,mode==='light'?'rgb(245, 245, 246)':'rgb(10, 10, 12)');assert.equal(palette.fg,ink);assert.equal(palette.brand.toUpperCase(),'#681A2B');assert.equal(palette.target,'44px');
   for(const language of ['en','ru']){
    const lang=page.locator('[data-header-action=language]');
    if(await page.locator('html').getAttribute('lang')!==language)await lang.click();
    for(let i=0;i<5;i++){
     await nav.getByRole('button').nth(i).click();
     await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===1);
     const visible=page.locator('.pane-slot:not([hidden]) > .workspace');assert.equal(await visible.count(),1);
     if([1,3,4].includes(i)){const heading=visible.locator('[data-mobile-product-heading=true]');await heading.waitFor({timeout:25000});assert.equal(await heading.count(),1,'one shared product heading');assert.equal(await heading.locator('h1').count(),1);assert.ok(await heading.locator('h1').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'heading fits pane '+width+' '+language);}
     if(i===0){for(const mark of await page.locator('.ai-workspace [data-veto-mark]:visible [data-mark-part=tile]').all())assert.equal(await mark.evaluate(e=>getComputedStyle(e).fill),tile);}
     if(i===2){await page.locator('.embedded-terminal .v10-workspace[data-professional-preview=true]').waitFor({timeout:25000});await page.locator('.embedded-terminal .v10-workspace[data-theme="'+mode+'"]').waitFor({timeout:10000});assert.equal(await page.locator('.embedded-terminal .v10-workspace').evaluate(e=>getComputedStyle(e).color),ink);assert.equal(await page.locator('.embedded-terminal iframe').count(),0);assert.equal(new URL(page.url()).origin,'http://127.0.0.1:'+port);}
     const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);
     assert.equal(await page.locator('.pane-slot:not([hidden])>.workspace').evaluate(e=>getComputedStyle(e).animationName),'none','reduced motion workspace');
     if(i===3){const pulse=page.locator('.observer-pulse');assert.equal(await pulse.evaluate(e=>getComputedStyle(e,'::after').animationName),'none');assert.equal(await pulse.getAttribute('data-pulse-active'),'false','single Activity pane cannot imply live chart monitoring');}
     assert.equal(overflow,false,'horizontal overflow '+width+' '+mode+' '+language+' '+i);
     checked++;
    }
   }
  }
 }
 // Cold guest AI uses the same workspace; no live composer or fake answer.
 await page.setViewportSize({width:390,height:844});
 if(await page.locator('html').getAttribute('lang')!=='en')await page.locator('[data-header-action=language]').click();
 await nav.getByRole('button').nth(0).click();
 const ai=page.locator('.pane-slot:not([hidden]) .live-dialogue');
 await ai.waitFor();
 assert.notEqual(await ai.getAttribute('data-ai-admission'),'authorized','guest must not receive live AI');
 assert.equal(await ai.locator('.live-composer').count(),0);
 assert.equal(await ai.locator('.signature-answer').count(),0);
 assert.equal(await ai.locator('[data-signature-state=waiting],[data-signature-state=planning],[data-signature-state=completed]').count(),0,'guest never shows request motion or completion');
 assert.ok(['restricted','offline'].includes(await ai.locator('[data-signature-state]').getAttribute('data-signature-state')));
 assert.equal(await ai.getByRole('button',{name:'New dialogue',exact:true}).isDisabled(),true);
 assert.equal(await ai.getByRole('button',{name:'History',exact:true}).isDisabled(),true);
 const draft=ai.locator('.local-draft-tools');
 assert.equal(await draft.count(),0,'local drafts not mounted in the primary AI view');
 assert.equal(await ai.locator('.copilot-context').count(),0,'standalone AI has no implicit chart context');
 await ai.getByRole('button',{name:'Local drafts',exact:true}).click();
 await draft.waitFor();
 assert.equal(await draft.locator('.optional-draft-context > summary').count(),1,'optional context in separate draft view');
 const input=draft.locator('textarea');
 assert.equal(await draft.locator('.optional-draft-context').evaluate(e=>e.open),false,'ordinary draft has optional collapsed context');
 await input.fill('Local research draft only');
 await nav.getByRole('button').nth(1).click();await nav.getByRole('button').nth(0).click();
 assert.equal(await draft.count(),0,'drafts remain outside primary workspace after navigation');
 await ai.getByRole('button',{name:'Local drafts',exact:true}).click();
 assert.equal(await input.inputValue(),'Local research draft only');
 await page.setViewportSize({width:320,height:460});
 await input.focus();
 const geometry=await ai.evaluate(e=>{const b=e.getBoundingClientRect(),n=e.closest('.app').querySelector(':scope>nav').getBoundingClientRect();return {bottom:b.bottom,nav:n.top,width:b.width,bodyScroll:getComputedStyle(e.querySelector('.dialogue-body')).overflowY}});
 assert.ok(geometry.width>0&&geometry.bottom<=geometry.nav+2,'AI workspace above global navigation');
 assert.equal(geometry.bodyScroll,'auto');
 await input.fill('');
 console.log('MOBILE_AI_GUEST PASS unified workspace, blocked transport UI, local draft continuity, bounded stream');
 // Owner-facing sign-in entry must actually expose VETO ID, not just navigate to profile.
 await page.setViewportSize({width:390,height:844});
 // Returning to the same selected tab is intentionally a no-op; close the open drafts explicitly.
 await ai.getByRole('button',{name:'Back to AI',exact:true}).click();
 await draft.waitFor({state:'detached'});
 await ai.getByRole('button',{name:'VETO ID',exact:true}).click();
 const idDetail=page.locator('#mobile-identity-dialog[open]');
 await idDetail.waitFor();
 assert.equal(await idDetail.getByRole('region',{name:'VETO ID',exact:true}).count(),1);
 assert.equal(await page.locator('.personal-workspace .identity-panel').count(),0,'no duplicated account form');
 await idDetail.getByRole('button',{name:'Close',exact:true}).click();
 await idDetail.waitFor({state:'hidden'});
 await nav.getByRole('button').nth(4).click();
 await page.locator('.profile-hero').getByRole('button',{name:'Sign in / Create account',exact:true}).click();
 await idDetail.waitFor();await page.keyboard.press('Escape');await idDetail.waitFor({state:'hidden'});
 console.log('OWNER_ID_ENTRY PASS (guest navigation, not authenticated acceptance)');
 // Embedded Charts must expose one global navigation and preserve every original section.
 for(const width of [320,390,720]){
  await page.setViewportSize({width,height:844});
  if(await page.locator('html').getAttribute('lang')!=='en')await page.locator('[data-header-action=language]').click();
  await nav.getByRole('button').nth(2).click();
  const terminal=page.locator('.pane-slot:not([hidden]) .embedded-terminal');
  await terminal.locator('[data-mobile-chart-presentation=true]').waitFor({timeout:25000});
  const tools=terminal.getByRole('group',{name:'Chart tools',exact:true});
  await tools.waitFor();
  assert.equal(await terminal.locator('.vcd-mobile-dock').count(),0,'no duplicate terminal bottom dock');
  assert.equal(await terminal.locator('[data-native-chart-command-surface=true]').count(),1,'native presentation mounted');
  assert.equal(await terminal.locator('[data-mobile-chart-ask=true]').count(),1,'single integrated CoPilot action');
  assert.equal(await page.locator('.charts-workspace>.copilot-strip').count(),0,'no duplicate instrument header');
  assert.equal(await terminal.locator('.v18-header').count(),0,'desktop header not mounted');
  assert.equal(await terminal.locator('[data-native-instrument-header=true]').count(),1,'native instrument header mounted');
  assert.equal(await terminal.locator('[data-native-chart-workspace=true]').count(),1,'native controller workspace frame');
  assert.equal(await terminal.locator('[data-native-chart-work-area=true]').count(),1,'native work area frame');
  assert.equal(await terminal.locator('[data-native-context-panel=true]').count(),4,'all four original contextual groups use native shell');
  assert.equal(await terminal.locator('[data-native-chart-grid=true]').count(),1,'native grid owns chart layout');
  assert.equal(await terminal.locator('[data-native-chart-primary=true]').count(),1,'native primary hosts original renderer');
  assert.equal(await terminal.locator('[data-native-drawing-rail=true]').count(),1,'native drawing rail');
  assert.equal(await terminal.locator('[data-native-drawing-rail=true] .vcd-rail-toggle').getAttribute('aria-expanded'),'false','initial drawing controls compact');
  assert.equal(await terminal.locator('[data-native-chart-primary=true] .v17-price-canvas').getAttribute('data-vcd-rail-pinned'),'false','no initial reserved drawing column');
  assert.equal(await terminal.locator('[data-vcd-layout-selector]').count(),0,'one chart count surface, no duplicate desktop selector');
  assert.equal(await terminal.locator('[data-v27-source-receipt]').count(),1,'source receipt preserved');
  assert.equal(await terminal.locator('.vcd-legacy-tabs').count(),0,'legacy tabs not mounted in native chart');
  assert.equal(await page.locator('.app>nav').count(),1);
  await page.waitForFunction(()=>document.querySelector('.pane-slot:not([hidden]) .embedded-terminal')?.dataset.workspaceMeasured==='true');
  for(const name of ['Decisions','Intelligence','LIVE','More']){
   await tools.getByRole('button',{name,exact:true}).click();
   const panel=name==='Intelligence'?terminal.locator('[data-vcd-inspector=true].is-open'):terminal.locator('[data-vcd-group="'+name.toLowerCase()+'"]');
   await panel.waitFor({state:'visible'});
   let previous=0;
   for(const size of ['Peek','Half','Full']){
    await panel.getByRole('button',{name:size,exact:true}).click();
    const sizeAttr=name==='Intelligence'?'data-sheet-size':'data-vcd-size';
    await page.waitForFunction(({size,attr})=>{const e=document.querySelector('.pane-slot:not([hidden]) .embedded-terminal ['+attr+'="'+size+'"]');return !!e},{size:size.toLowerCase(),attr:sizeAttr});
    const bounds=await panel.evaluate(el=>{const p=el.getBoundingClientRect(),app=el.closest('.app'),m=app.querySelector(':scope>main').getBoundingClientRect(),n=app.querySelector(':scope>nav').getBoundingClientRect();return {top:p.top,bottom:p.bottom,height:p.height,mainTop:m.top,navTop:n.top}});
    assert.ok(bounds.top>=bounds.mainTop-2&&bounds.bottom<=bounds.navTop+2,name+' '+size+' sheet outside app workspace '+width);
    assert.ok(bounds.height>=previous,name+' sheet stops must not shrink on expansion');
    previous=bounds.height;
   }
   await panel.getByRole('button',{name:'Return to chart',exact:true}).click();
   await panel.waitFor({state:'hidden'});
   const chartCommand=tools.getByRole('button',{name:'Chart',exact:true});
   await chartCommand.waitFor({state:'visible'});
   if(name!=='Intelligence')await page.waitForFunction(()=>document.activeElement?.getAttribute('data-native-chart-command')==='chart');
  }
  console.log('MOBILE_SHEET_GEOMETRY PASS '+width+' contextual routes, three sheet stops, close and global nav');
 }
 // Chart focus must stay inside Mobile even at desktop/Fold widths.
 for(const width of [390,720,1280]){
  await page.setViewportSize({width,height:844});
  await nav.getByRole('button').nth(2).click();
  const terminal=page.locator('.pane-slot:not([hidden]) .embedded-terminal');
  const enter=terminal.getByRole('button',{name:'Chart fullscreen',exact:true});
  await enter.waitFor({timeout:25000});
  await enter.click();
  const exit=terminal.getByRole('button',{name:'Exit chart focus',exact:true});
  await exit.waitFor();
  assert.equal(await terminal.locator('.v10-workspace.is-focused').count(),1);
  assert.equal(await page.evaluate(()=>document.fullscreenElement===null),true,'Mobile focus must not request browser fullscreen');
  assert.equal(await nav.isVisible(),true,'global navigation stays available');
  await exit.focus();
  await page.keyboard.press('Escape');
  await enter.waitFor();
  await enter.click();
  await exit.waitFor();
  await exit.click();
  await enter.waitFor();
  await enter.click();
  await exit.waitFor();
  await nav.getByRole('button').nth(3).click();
  await nav.getByRole('button').nth(2).click();
  await enter.waitFor();
  assert.equal(await terminal.locator('.v10-workspace.is-focused').count(),0,'workspace exit clears focus');
  console.log('MOBILE_CHART_FOCUS PASS '+width+' in-app, Escape, explicit exit, navigation recovery');
 }
 // CoPilot layout acceptance is independent of exchange availability; no market fixture.
 for(const width of [320,390,600]){
  await page.setViewportSize({width,height:844});
  await nav.getByRole('button').nth(2).click();
  const charts=page.locator('.pane-slot[data-workspace=charts]:not([hidden])');
  await charts.locator('[data-native-chart-command-surface=true]').getByRole('button',{name:'CoPilot',exact:true}).click();
  const sheet=page.locator('.pane-slot[data-copilot-sheet][data-sheet-ready=true]');
  await sheet.waitFor({timeout:15000});
  assert.equal(await page.locator('.live-dialogue').count(),1,'only one dialogue instance');
  assert.equal(await charts.isVisible(),true,'chart remains mounted and visible');
  assert.equal(await nav.getByRole('button').nth(2).getAttribute('aria-current'),'page');
  for(const [label,size] of [['Peek','peek'],['Full','full'],['Half','half']]){
   await sheet.getByRole('button',{name:label,exact:true}).click();
   await page.waitForFunction(s=>document.querySelector('.pane-slot[data-copilot-sheet]')?.dataset.copilotSheet===s,size);
   const bounds=await sheet.evaluate(e=>{const r=e.getBoundingClientRect(),app=e.closest('.app'),m=app.querySelector(':scope>main').getBoundingClientRect(),n=app.querySelector(':scope>nav').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,min:m.top,max:Math.min(m.bottom,n.top)}});
   assert.ok(bounds.height>0&&bounds.top>=bounds.min-2&&bounds.bottom<=bounds.max+2,'CoPilot '+size+' '+width+' '+JSON.stringify(bounds));
   assert.equal(await sheet.locator('.live-dialogue').isVisible(),size!=='peek');
   assert.notEqual(await sheet.locator('.live-dialogue').getAttribute('data-ai-admission'),'authorized');
  }
  await page.setViewportSize({width:1280,height:900});
  await page.waitForFunction(()=>document.querySelectorAll('.panes.split>.pane-slot[data-pane-side]:not([hidden])').length===2);
  assert.equal(await page.locator('.pane-slot[data-copilot-sheet]').count(),0,'wide split replaces overlay');
  assert.equal(await page.locator('.live-dialogue').count(),1);
  await page.setViewportSize({width,height:844});await sheet.waitFor({timeout:15000});
  await sheet.getByRole('button',{name:'Close CoPilot',exact:true}).click();
  await sheet.waitFor({state:'detached'});
  assert.equal(await page.locator('.pane-slot:not([hidden])').count(),1);
  console.log('MOBILE_COPILOT_LAYOUT PASS '+width+' Peek/Half/Full, wide split, fold return, same dialogue, close');
 }
 // Optional screenshot archive: actual guest UI, never represented as authenticated acceptance.
 if(process.env.VETO_MOBILE_QA_SCREENSHOTS){
  const {mkdir}=await import('node:fs/promises');const {join}=await import('node:path');
  const out=process.env.VETO_MOBILE_QA_SCREENSHOTS;await mkdir(out,{recursive:true});
  for(const [width,height] of [[320,800],[390,844],[720,800],[1280,900],[1920,900]]){
   await page.setViewportSize({width,height});
   for(const mode of ['dark','light']){
    const theme=page.locator('[data-header-action=theme]');
    if((await page.locator('.app').getAttribute('class')).includes('light')!==(mode==='light'))await theme.click();
    for(const [i,name] of ['ai','markets','charts','activity','you'].entries()){
     await nav.getByRole('button').nth(i).click();
     await page.locator('.pane-slot[data-workspace='+name+']:not([hidden])>.workspace').waitFor();
     if(name==='charts')await page.locator('[data-native-chart-command-surface=true]').waitFor({timeout:25000});
     await page.locator('.app>main').evaluate(e=>e.scrollTo(0,0));
     await page.screenshot({path:join(out,'guest-'+name+'-'+width+'-'+mode+'.png')});
    }
   }
  }
  console.log('MOBILE_GUEST_SCREENSHOTS captured 50 actual browser screenshots (not signed-in or physical device evidence)');
 }
 // Explicit release gate: real network data, original SVG geometry, screenshot artifacts.
 // No synthetic candles and no silent skip on missing exchange data when enabled.
 if(process.env.VETO_MOBILE_CHART_LIVE_QA==='true'){
  const {mkdir}=await import('node:fs/promises');
  const {join}=await import('node:path');
  const out=process.env.VETO_MOBILE_QA_SCREENSHOTS||'qa-mobile-chart-screenshots';
  await mkdir(out,{recursive:true});
  if(await page.locator('html').getAttribute('lang')!=='en')await page.locator('[data-header-action=language]').click();
  for(const [width,height] of [[320,800],[390,844],[720,800],[1280,900],[1920,900]]){
   await page.setViewportSize({width,height});
   await nav.getByRole('button').nth(2).click();
   const plot=page.locator('.pane-slot:not([hidden]) .embedded-terminal svg[data-vcd-plot=true][data-veto-visible-candles]').first();
   await plot.waitFor({timeout:45000});
   const reset=page.locator('.pane-slot:not([hidden]) .embedded-terminal').getByRole('button',{name:'Reset viewport',exact:true}).first();
   await reset.click();
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('.pane-slot:not([hidden]) .embedded-terminal svg[data-vcd-plot=true]')).some(el=>el.dataset.vcdPriceScale==='auto'&&Number(el.dataset.vetoVisibleCandles)>0&&Array.from(el.querySelectorAll('[data-candle-geometry="observed-closed-bars"] path')).some(p=>Boolean(p.getAttribute('d')?.trim()))),{},{timeout:45000});
   await page.locator('.app>main').evaluate(el=>el.scrollTo(0,0));
   const measure=()=>plot.evaluate(el=>{const rect=el.getBoundingClientRect(),main=el.closest('.app>main').getBoundingClientRect(),nav=el.closest('.app').querySelector(':scope>nav').getBoundingClientRect();return {plotWidth:rect.width,plotHeight:rect.height,plotTop:rect.top,plotBottom:rect.bottom,mainTop:main.top,mainBottom:main.bottom,navTop:nav.top,visibleCandles:Number(el.dataset.vetoVisibleCandles),priceLow:Number(el.dataset.vcdPriceLow),priceHigh:Number(el.dataset.vcdPriceHigh),scale:el.dataset.vcdPriceScale}});
   const before=await measure();
   assert.ok(before.plotWidth>100&&before.plotHeight>100,'usable chart geometry '+width);
   if(before.navTop-before.plotTop>=280){assert.ok(before.plotHeight>=Math.min(180,before.navTop-before.plotTop),'native plot minimum');assert.ok(before.navTop-before.plotBottom<=150,'unused vertical chart space '+JSON.stringify(before));}
   assert.ok(before.visibleCandles>0&&before.priceHigh>before.priceLow,'real visible closed candles '+width);
   await page.screenshot({path:join(out,'chart-'+width+'-before.png')});
   const rail=page.locator('.pane-slot:not([hidden]) .embedded-terminal .vcd-rail-toggle').first();
   if(await rail.isVisible()){
    await rail.click();await rail.click();
    await page.locator('.app>main').evaluate(el=>el.scrollTo(0,0));
    await page.waitForFunction(({w,h})=>{const p=document.querySelector('.pane-slot:not([hidden]) .embedded-terminal svg[data-vcd-plot=true]');if(!p)return false;const r=p.getBoundingClientRect();return Math.abs(r.width-w)<=4&&Math.abs(r.height-h)<=4},{w:before.plotWidth,h:before.plotHeight},{timeout:10000});
   }
   const after=await measure();
   await page.screenshot({path:join(out,'chart-'+width+'-after-rail.png')});
   console.log('MOBILE_CHART_GEOMETRY '+JSON.stringify({width,height,before,after}));
   if(width===390){
    // Selecting a drawing tool may compact the rail, but explicit hide cancels it.
    const terminal=page.locator('.pane-slot:not([hidden]) .embedded-terminal');
    const railToggle=terminal.locator('.vcd-rail-toggle').first();
    const reopen=terminal.getByRole('button',{name:'Show drawing tools',exact:true});
    if(await reopen.isVisible())await reopen.click();
    if(await railToggle.getAttribute('aria-expanded')!=='true')await railToggle.click();
    const trend=terminal.locator('[data-mobile-drawing-tool="trendline"]');
    await trend.click();
    assert.equal(await trend.getAttribute('aria-pressed'),'true');
    if(await railToggle.getAttribute('aria-expanded')!=='true')await railToggle.click();
    await terminal.getByRole('button',{name:'Hide drawing tools',exact:true}).click();
    await reopen.waitFor();
    assert.equal(await terminal.locator('[data-draft-anchor=true]').count(),0);
    assert.equal(await terminal.locator('[data-draft-preview=true]').count(),0);
    await reopen.click();
    if(await railToggle.getAttribute('aria-expanded')!=='true')await railToggle.click();
    assert.equal(await terminal.locator('[data-mobile-drawing-tool="cursor"]').getAttribute('aria-pressed'),'true');
    assert.equal(await trend.getAttribute('aria-pressed'),'false');
    assert.equal(await terminal.locator('[data-native-chart-primary=true] .v17-price-canvas').getAttribute('data-vcd-rail-pinned'),'false','hidden rail releases its reserved column');
    if(await railToggle.getAttribute('aria-expanded')==='true')await railToggle.click();
    // Original keyboard selection uses real closed candles; no fixture or fabricated passport.
    await plot.focus();await plot.press('Shift+ArrowLeft');
    const inspect=terminal.locator('.v21-ribbon-expand:visible').first();
    await inspect.waitFor({timeout:15000});await inspect.click();
    const passport=terminal.locator('[data-v20-candle-inspector]:visible').first();
    await passport.waitFor();
    const closePassport=passport.getByRole('button',{name:'Close candle passport',exact:true});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Close candle passport');
    const inspectorBounds=await passport.evaluate(el=>{const r=el.getBoundingClientRect(),app=el.closest('.app'),main=app.querySelector(':scope>main').getBoundingClientRect(),nav=app.querySelector(':scope>nav').getBoundingClientRect();return {top:r.top,bottom:r.bottom,min:main.top,max:Math.min(main.bottom,nav.top)}});
    assert.ok(inspectorBounds.top>=inspectorBounds.min-2&&inspectorBounds.bottom<=inspectorBounds.max+2,'candle inspector stays above navigation');
    await closePassport.press('Escape');await passport.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.classList.contains('v21-ribbon-expand'));
    await inspect.click();await passport.waitFor();await closePassport.click();await passport.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.classList.contains('v21-ribbon-expand'));
    console.log('MOBILE_CANDLE_INSPECTOR PASS real closed candle, measured bounds, Escape and explicit close focus');
    // Use a real registry object through the original accessible SVG action.
    const object=page.locator('.pane-slot:not([hidden]) .embedded-terminal [data-object-id][role=button][aria-pressed=false]:visible').first();
    await object.waitFor({timeout:45000});
    await object.focus();await object.press('Enter');
    const point=page.locator('.pane-slot:not([hidden]) [data-point-ask=ready]');
    await point.waitFor({timeout:15000});
    await point.getByRole('button',{name:'Point & Ask',exact:true}).click();
    const sheet=page.locator('.pane-slot[data-copilot-sheet=half][data-sheet-ready=true]');
    await sheet.waitFor();
    assert.equal(await page.locator('.live-dialogue').count(),1,'CoPilot reuses the single AI dialogue');
    for(const [label,size] of [['Peek','peek'],['Full','full'],['Half','half']]){
     await page.locator('.pane-slot[data-copilot-sheet]').getByRole('button',{name:label,exact:true}).click();
     const current=page.locator('.pane-slot[data-copilot-sheet='+size+']');await current.waitFor();
     const bounds=await current.evaluate(e=>{const r=e.getBoundingClientRect(),m=e.closest('.app').querySelector('main').getBoundingClientRect();return {top:r.top,bottom:r.bottom,min:m.top,max:m.bottom}});
     assert.ok(bounds.top>=bounds.min-2&&bounds.bottom<=bounds.max+2,'CoPilot sheet bounds '+JSON.stringify(bounds));
    }
    const ai=page.locator('.pane-slot:not([hidden]) .live-dialogue');
    await ai.waitFor();
    await ai.getByRole('button',{name:'Local drafts',exact:true}).click();
    const draft=ai.locator('.local-draft-tools textarea');
    await draft.waitFor();
    const question=await draft.inputValue();
    assert.match(question,/Binance.US Spot/);
    assert.match(question,/Hyperliquid Perp/);
    assert.match(question,/local reference, not evidence/);
    assert.equal(await ai.locator('.signature-answer').count(),0);
    assert.equal(await ai.locator('.live-composer').count(),0,'guest Point & Ask must remain local');
    console.log('MOBILE_POINT_ASK PASS actual selected registry object, explicit separate-source draft, no AI answer');
   }
   await nav.getByRole('button').nth(0).click();
   await nav.getByRole('button').nth(2).click();
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('.pane-slot:not([hidden]) svg[data-veto-visible-candles]')).some(el=>Number(el.dataset.vetoVisibleCandles)>0),{},{timeout:45000});
  }
 }
 // Native comparison structural gate: original workspace, not duplicated terminal or iframe.
 // The optional Point & Ask test can leave a latent second workspace on narrow screens.
 // Explicitly restore one workspace before comparing widths; never confuse split with grid.
 await page.setViewportSize({width:390,height:844});
 if(await page.locator('html').getAttribute('lang')!=='en')await page.locator('[data-header-action=language]').click();
 await nav.getByRole('button').nth(2).click();
 await page.locator('[data-header-action=settings]').click();
 const secondWorkspace=page.locator('.app-settings').getByLabel('Second workspace',{exact:true});
 await secondWorkspace.waitFor({state:'visible'});
 await secondWorkspace.selectOption('ai');
 await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===1);
 await secondWorkspace.selectOption('');
 await page.locator('.app-settings').getByRole('button',{name:'Close',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===1);
 const multi=page.locator('.pane-slot:not([hidden]) .embedded-terminal');
 const counts=multi.getByRole('group',{name:'Chart count',exact:true});
 await counts.waitFor({timeout:25000});
 await counts.getByRole('button',{name:'4',exact:true}).click();
 const grid=multi.locator('[data-vcd-workspace-grid="4"]');
 await grid.waitFor();
 assert.equal(await grid.locator('[data-vcd-pane-index]').count(),4);
 const activeCharts=grid.getByRole('group',{name:'Active chart',exact:true});
 await activeCharts.getByRole('button').nth(1).click();
 await grid.locator('[data-vcd-pane-index="1"][data-vcd-pane-active="true"]').waitFor();
 assert.equal(await grid.locator('[data-vcd-pane-index]:visible').count(),1,'compact multi-chart uses one focused graph');
 const intervalControl=grid.getByRole('combobox',{name:'Comparison interval',exact:true});
 await intervalControl.waitFor();
 const originalSecond=await grid.locator('[data-vcd-pane-index="2"] [data-comparison-interval]').getAttribute('data-comparison-interval');
 await intervalControl.selectOption('8h');
 await grid.locator('[data-vcd-pane-index="1"] [data-comparison-interval="8h"]').waitFor();
 assert.equal(await grid.locator('[data-vcd-pane-index="2"] [data-comparison-interval]').getAttribute('data-comparison-interval'),originalSecond,'secondary interval must not change its neighbor');
 await activeCharts.getByRole('button').nth(2).click();
 await intervalControl.waitFor();
 assert.equal(await intervalControl.inputValue(),originalSecond);
 await intervalControl.selectOption('4h');
 await activeCharts.getByRole('button').nth(1).click();
 await intervalControl.waitFor();
 assert.equal(await intervalControl.inputValue(),'8h','return to pane retains independent interval');
 await grid.locator('[data-vcd-pane-index="1"] [data-comparison-interval="8h"]').waitFor();
 await page.setViewportSize({width:1280,height:900});
 await page.waitForFunction(()=>document.querySelector('.pane-slot:not([hidden]) .embedded-terminal')?.dataset.chartGridCompact==='false');
 assert.equal(await grid.locator('[data-vcd-pane-index]:visible').count(),4,'wide grid displays four panes');
 assert.equal(await grid.locator('[data-vcd-pane-index="1"] [data-comparison-interval]').getAttribute('data-comparison-interval'),'8h');
 assert.equal(await grid.locator('[data-vcd-pane-index="2"] [data-comparison-interval]').getAttribute('data-comparison-interval'),'4h');
 const themeButton=page.locator('[data-header-action=theme]');
 await themeButton.click();
 await page.waitForFunction(()=>document.querySelector('.pane-slot:not([hidden]) .embedded-terminal [data-vcd-review=true]')?.getAttribute('data-theme')===(document.documentElement.dataset.vetoAppearance));
 assert.equal(await grid.locator('[data-vcd-pane-index]:visible').count(),4);
 await themeButton.click();
 await grid.locator('[data-vcd-pane-index="1"]').getByRole('button',{name:'Expand chart 2',exact:true}).click();
 assert.equal(await grid.locator('[data-vcd-pane-index]:visible').count(),1);
 await grid.locator('[data-vcd-pane-index="1"]').getByRole('button',{name:'Restore chart grid',exact:true}).click();
 await grid.locator('[data-vcd-pane-index="3"]').getByRole('button',{name:'Expand chart 4',exact:true}).click();
 await grid.locator('[data-vcd-pane-index="3"][data-vcd-pane-active="true"]').waitFor();
 await counts.getByRole('button',{name:'2',exact:true}).click();
 const two=multi.locator('[data-vcd-workspace-grid="2"]');
 await two.waitFor();
 await two.locator('[data-vcd-pane-index="0"][data-vcd-pane-active="true"]').waitFor();
 assert.equal(await two.locator('[data-vcd-pane-index]').count(),2);
 assert.equal(await two.locator('[data-vcd-pane-index]:visible').count(),2,'shrinking expanded chart resets grid');
 assert.equal(await two.getAttribute('data-vcd-expanded-pane'),null,'removed pane must not remain expanded');
 await counts.getByRole('button',{name:'1',exact:true}).click();
 await multi.locator('[data-vcd-workspace-grid="2"]').waitFor({state:'detached'});
 await grid.waitFor({state:'detached'});
 await multi.locator('[data-vcd-pane-index="0"][data-vcd-pane-active="true"]').waitFor();
 assert.equal(await multi.locator('[data-chart-comparison-pane]').count(),0);
 assert.equal(await multi.locator('iframe').count(),0);
 console.log('MOBILE_MULTICHART PASS original 1/2/4, focused compact mode, wide grid and expand/restore');
 // Extended research requires a verified real catalog; opt-in only, no fabricated source.
 if(process.env.VETO_MOBILE_CHART_LIVE_QA==='true'){
  const picker=multi.getByRole('button',{name:'All supported timeframes',exact:true});
  const summary=multi.locator('.vcp-timeframe-menu summary').first();
  await summary.waitFor();await summary.click();
  await multi.locator('[data-vcp-research-timeframe="8h"]:visible').click();
  const research=multi.locator('[data-native-extended-research=true][data-vcp-extended-research="8h"]');
  await research.waitFor({timeout:25000});
  assert.equal(await research.getAttribute('data-research-trade-authorized'),'false');
  assert.equal(await multi.locator('[data-mobile-extended-ask=true]').count(),1);
  await page.setViewportSize({width:390,height:844});
  await multi.locator('[data-mobile-extended-ask=true]').click();
  const extendedSheet=page.locator('.pane-slot[data-copilot-sheet=half][data-sheet-ready=true]');await extendedSheet.waitFor();
  await extendedSheet.getByRole('group',{name:'Context mode',exact:true}).getByRole('button',{name:'Independent',exact:true}).waitFor();
  assert.equal(await extendedSheet.getByRole('button',{name:'Independent',exact:true}).getAttribute('aria-pressed'),'true');
  await extendedSheet.getByRole('button',{name:'Close CoPilot',exact:true}).click();await extendedSheet.waitFor({state:'hidden'});
  await research.waitFor();
  assert.equal(await page.locator('.app>nav').count(),1);
  await nav.getByRole('button').nth(3).click();
  await research.waitFor({state:'detached'});
  await nav.getByRole('button').nth(2).click();await research.waitFor({timeout:25000});
  await research.locator('.vcp-timeframe-menu summary').click();
  await research.locator('[data-vcp-timeframe-option="4h"]:visible').click();
  await research.waitFor({state:'detached'});
  await multi.locator('[data-native-chart-command-surface=true]').waitFor({timeout:25000});
  console.log('MOBILE_EXTENDED_TIMEFRAME PASS 8h read-only owner lifecycle and return to 4h');
 }
 // Opt-in actual browser measurements. Never infer a device SLA from headless Chromium.
 if(process.env.VETO_MOBILE_CHART_PERF_QA==='true'){
  const {runChartPerformanceBenchmark}=await import('./chart-performance-benchmark.mjs');
  await runChartPerformanceBenchmark({page,context,browserVersion:browser.version(),out:process.env.VETO_MOBILE_QA_SCREENSHOTS||'qa-mobile-chart-performance'});
  await counts.getByRole('button',{name:'1',exact:true}).click();
 }

 // Opt-in live interaction acceptance: no fake price data or synthetic DOM pointer events.
 if(process.env.VETO_MOBILE_CHART_INTERACTION_QA==='true'){
  const {runChartInteractionQA}=await import('./chart-interaction-qa.mjs');
  await runChartInteractionQA({page,context,nav,browserVersion:browser.version(),out:process.env.VETO_MOBILE_QA_SCREENSHOTS||'qa-mobile-chart-interaction'});
 }
 // P07: guest journal remains empty without real events, exposes filters and opens gated memory.
 await page.setViewportSize({width:390,height:844});
 if(await page.locator('html').getAttribute('lang')!=='en')await page.locator('[data-header-action=language]').click();
 await nav.getByRole('button').nth(3).click();
 const activity=page.locator('.pane-slot:not([hidden]) .activity-product');
 await activity.getByLabel('Activity type',{exact:true}).selectOption('observer');
 await activity.getByLabel('Activity asset',{exact:true}).selectOption('ETH');
 assert.equal(await activity.locator('[data-session-kind=observer]').count(),0,'no synthetic Observer events');
 await activity.getByRole('button',{name:/Decision history/}).click();
 await page.locator('.pane-slot:not([hidden]) #mobile-decision-memory[open]').waitFor();
 assert.equal(await page.locator('.pane-slot:not([hidden]) #mobile-decision-memory .pcc-record').count(),0,'no fabricated owner memory');
 console.log('MOBILE_OBSERVER_ACTIVITY PASS filters, guest absence of synthetic receipts, direct gated memory navigation');
 // Verify the real original valuation UI and internal room transitions.
 await page.setViewportSize({width:390,height:844});
 if(await page.locator('html').getAttribute('lang')!=='en')await page.locator('[data-header-action=language]').click();
 await nav.getByRole('button').nth(1).click();
 await page.getByRole('button',{name:/Global registry/}).click();
 await page.getByRole('heading',{name:'Global Markets',exact:true}).waitFor();
 await page.getByRole('textbox',{name:'Search instruments'}).fill('SPY');
 await page.locator('.global-instrument').filter({hasText:'SPY'}).first().click();
 await page.getByRole('heading',{name:'Instrument profile',exact:true}).waitFor();
 assert.equal(await page.locator('.research-room .veto-invest-filings__valuation').count(),0,'ETF must not receive company DCF');
 await page.locator('.research-room:visible').getByRole('button',{name:'Back',exact:true}).click();
 await page.getByRole('heading',{name:'Global Markets',exact:true}).waitFor();
 await page.getByRole('textbox',{name:'Search instruments'}).fill('AAPL');
 await page.locator('.global-instrument').filter({hasText:'AAPL'}).first().click();
 await page.getByRole('heading',{name:'Valuation lab',exact:true}).waitFor();
 await page.getByLabel('Base unlevered FCF (USD millions)').fill('100');
 await page.getByLabel('Annual FCF growth (%)').fill('0');
 await page.getByLabel('Discount rate (%)').fill('10');
 await page.getByLabel('Perpetual growth (%)').fill('0');
 await page.getByLabel('Net debt (USD millions)').fill('200');
 await page.locator('.veto-invest-sensitivity table').waitFor();
 const valuation=page.locator('.veto-invest-filings__valuation-output');
 assert.match(await valuation.locator('div').nth(0).locator('dd').innerText(),/^\$1B$/);
 assert.match(await valuation.locator('div').nth(1).locator('dd').innerText(),/^\$800M$/);
 assert.match(await page.locator('.veto-invest-sensitivity td[data-base]').innerText(),/^\$1B$/);
 await page.locator('.research-room:visible').getByRole('button',{name:'Back',exact:true}).click();
 await page.getByRole('heading',{name:'Global Markets',exact:true}).waitFor();
 await nav.getByRole('button').nth(4).click();
 await page.locator('.personal-overview').getByRole('button',{name:/Membership/}).click();
 const membership=page.locator('#mobile-membership-detail[open] .membership-hero');
 await membership.waitFor();
 assert.notEqual(await membership.getAttribute('data-membership-state'),'verified','guest must not inherit verified membership');
 assert.equal(await membership.locator('.membership-tier').innerText(),'—');
 assert.equal(await page.locator('.membership-policy-tier').count(),4);
 for(const width of [320,390,720,1280]){
  await page.setViewportSize({width,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'membership viewport '+width);
 }
 await page.setViewportSize({width:390,height:844});
 await page.locator('.personal-workspace').getByRole('button',{name:/Portfolio/}).click();
 await page.getByRole('heading',{name:'Portfolio What-If'}).waitFor();
 await page.locator('.veto-portfolio-what-if__add select').selectOption('AAPL');
 await page.getByLabel('Base allocation (USD)',{exact:true}).fill('1000');
 await page.getByLabel('New allocation (USD)',{exact:true}).fill('1000');
 await page.getByLabel('Assumed price change (%)',{exact:true}).fill('-10');
 const scenarios=page.locator('.veto-portfolio-what-if__comparison').first();
 assert.equal(await scenarios.locator('section').count(),2);
 for(let i=0;i<2;i++){
  assert.match(await scenarios.locator('section').nth(i).locator('dd').nth(2).innerText(),/^-10%$/);
  assert.match(await scenarios.locator('section').nth(i).locator('dd').nth(3).innerText(),/^\$900\.00$/);
 }
 await page.locator('.veto-portfolio-what-if__position-head').first().getByRole('button',{name:'AAPL',exact:true}).click();
 await page.getByRole('heading',{name:'VETO Invest',exact:true}).waitFor();
 assert.match(await page.locator('.research-identity strong').innerText(),/Apple/i);
 await page.locator('.research-room:visible').getByRole('button',{name:'Back',exact:true}).click();
 await page.getByRole('heading',{name:'Portfolio What-If'}).waitFor();
 assert.equal(new URL(page.url()).origin,'http://127.0.0.1:'+port);
 console.log('MOBILE RESEARCH UI PASS: registry, DCF sensitivity, portfolio scenario, internal navigation');
 await page.setViewportSize({width:720,height:800});await nav.getByRole('button').first().click();
 await page.locator('[data-header-action=settings]').click();
 await page.locator('.dual select').selectOption('charts');
 await page.locator('.split-setting input').fill('60');
 await page.locator('.app-settings').getByRole('button',{name:'Close',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===2);
 const measured=async()=>page.locator('.panes.split').evaluate(e=>{const l=e.querySelector('[data-pane-side=left]:not([hidden])'),r=e.querySelector('[data-pane-side=right]:not([hidden])');if(!l||!r)return null;const a=l.getBoundingClientRect(),b=r.getBoundingClientRect();return {left:l.dataset.workspace,right:r.dataset.workspace,leftX:a.x,rightX:b.x,leftWidth:a.width,rightWidth:b.width,width:e.clientWidth,gap:b.left-a.right,leftOverflow:getComputedStyle(l).overflowY,rightOverflow:getComputedStyle(r).overflowY}});
 await page.waitForFunction(()=>document.querySelectorAll('.panes.split>.pane-slot[data-pane-side]:not([hidden])').length===2&&document.querySelectorAll('.panes.split>.pane-slot[hidden][data-pane-side]').length===0);
 const first=await measured();assert.ok(first&&first.leftWidth>=319&&first.rightWidth>=319&&Math.abs(first.leftWidth+first.rightWidth+first.gap-first.width)<=2,'measured split must not overflow: '+JSON.stringify(first));
 assert.equal(first.leftOverflow,'auto');assert.equal(first.rightOverflow,'auto');
 await nav.getByRole('button').nth(2).click();
 await page.waitForFunction(()=>document.querySelector('.app>nav button[aria-current=page]')?.textContent.includes('Charts'));
 const focused=await measured();assert.equal(focused.left,first.left);assert.equal(focused.right,first.right);assert.equal(focused.leftX,first.leftX);assert.equal(focused.rightX,first.rightX);
 await page.setViewportSize({width:1280,height:900});
 await page.waitForFunction(()=>document.querySelector('.embedded-terminal')?.dataset.paneCompact==='true');
 const wide=await measured();assert.ok(wide&&wide.leftWidth>=320&&wide.rightWidth>=320);
 await page.setViewportSize({width:720,height:800});
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('veto-mobile-visual-v1')).split),60);
 await page.setViewportSize({width:360,height:800});
 await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===1);
 await page.setViewportSize({width:720,height:800});
 await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===2);
 const restored=await measured();assert.equal(restored.left,first.left);assert.equal(restored.right,first.right);
 await page.setViewportSize({width:360,height:800});
 await page.waitForFunction(()=>document.querySelectorAll('.pane-slot:not([hidden])').length===1);
 console.log('PWA responsive QA PASS: '+checked+' combinations, modal focus/escape, split preference and fold collapse/restore');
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
 // Real-source geometry is a separate acceptance check. Missing real data never means PASS.
 await page.setViewportSize({width:748,height:850});await nav.getByRole('button').nth(2).click();
 const ownerPlot=page.locator('.pane-slot:not([hidden]) [data-native-chart-primary=true] svg[data-vcd-plot=true]').first();
 if(await ownerPlot.count()){
  const p=await ownerPlot.evaluate(e=>({low:Number(e.getAttribute('data-vcd-price-low')),high:Number(e.getAttribute('data-vcd-price-high')),candles:Number(e.getAttribute('data-veto-visible-candles')),budget:Number(e.getAttribute('data-mobile-plot-budget')),height:e.getBoundingClientRect().height}));
  assert.ok(p.low>0&&p.high>p.low&&p.candles>0,'owner chart requires positive price and visible candles');
  if(p.budget>0)assert.ok(Math.abs(p.height-p.budget)<=3,'plot must use measured native budget');
  console.log('OWNER_FOLD_RENDER '+JSON.stringify(p));
 }else console.log('OWNER_FOLD_RENDER NOT_TESTED_NO_REAL_PLOT');
 console.log('PWA Chromium QA PASS: '+checked+' viewport/theme/language/tab checks; split collapse; real origin-outage shell reload; recovery; '+cached.length+' cached static URLs; no page errors');
 await context.close();
}finally{await browser?.close();server.kill()}
