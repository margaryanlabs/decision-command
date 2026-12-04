import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {touchPlan,validObservedViewport,sameTimeWindow} from './chart-interaction-plan.mjs';

const selector='.pane-slot:not([hidden]) .embedded-terminal [data-native-chart-primary=true] svg[data-vcd-plot=true]';
export async function runChartInteractionQA({page,context,nav,out,browserVersion}){
 const report={schema:1,environment:'Chromium CDP touch emulation, observed closed bars, not physical Fold acceptance',browserVersion,startedAt:new Date().toISOString(),status:'RUNNING',cases:[]};
 await mkdir(out,{recursive:true});let cdp;
 const plot=page.locator(selector+':visible').first();
 const read=()=>plot.evaluate(el=>({bars:Number(el.dataset.bars),end:Number(el.dataset.end),snapshot:Number(el.dataset.vcdPerfSnapshot),interval:el.dataset.vcdPerfInterval,low:Number(el.dataset.vcdPriceLow),high:Number(el.dataset.vcdPriceHigh),scale:el.dataset.vcdPriceScale,visible:Number(el.dataset.vetoVisibleCandles),observed:[...el.querySelectorAll('[data-candle-geometry="observed-closed-bars"] path')].some(p=>!!p.getAttribute('d')?.trim())}));
 const wait=async(predicate,label)=>{
  const deadline=Date.now()+45000;
  do{let v;try{v=await read();}catch{}if(validObservedViewport(v)&&predicate(v))return v;await page.waitForTimeout(100);}while(Date.now()<deadline);
  throw Error('INTERACTION_NOT_OBSERVED: '+label);
 };
 const region=async()=>{await plot.scrollIntoViewIfNeeded();return plot.evaluate(el=>{
  const clip=el.querySelector('defs clipPath rect');if(!clip)throw Error('NO_OBSERVED_PLOT_CLIP');const r=clip.getBoundingClientRect();const parent=el.getBoundingClientRect();
  // Clip bounds use the SVG transform, not the full SVG/price/volume axes.
  const x=Number(clip.getAttribute('x')),y=Number(clip.getAttribute('y')),w=Number(clip.getAttribute('width')),h=Number(clip.getAttribute('height')),m=el.getScreenCTM();
  if(!m)throw Error('NO_PLOT_TRANSFORM');
  const a=new DOMPoint(x,y).matrixTransform(m),b=new DOMPoint(x+w,y+h).matrixTransform(m);
  return {left:Math.max(0,parent.left,a.x),right:Math.min(innerWidth,parent.right,b.x),top:Math.max(0,parent.top,a.y),bottom:Math.min(innerHeight,parent.bottom,b.y)};
 });};
 const send=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 const gesture=async(kind)=>{
  const frames=touchPlan(await region(),kind);
  await send('touchStart',frames[0]);
  try{for(const frame of frames.slice(1)){await send('touchMove',frame);await page.waitForTimeout(24);}}
  finally{await send('touchEnd');}
  await page.waitForTimeout(150);
 };
 const run=async(name,fn)=>{const entry={name,status:'RUNNING'};report.cases.push(entry);try{entry.result=await fn();entry.status='PASS';}catch(e){entry.status='BLOCKED';entry.error=String(e.message??e);throw e;}};
 try{
  cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await page.setViewportSize({width:390,height:844});
  await nav.getByRole('button').nth(2).click();
  const terminal=page.locator('.pane-slot:not([hidden]) .embedded-terminal');
  await terminal.getByRole('group',{name:'Chart count',exact:true}).getByRole('button',{name:'1',exact:true}).click();
  const reset=async()=>{await terminal.getByRole('button',{name:'Reset viewport',exact:true}).first().click();return wait(v=>v.scale==='auto','reset AutoScale');};
  await wait(()=>true,'real closed candles');
  await run('horizontal-touch-pan',async()=>{const before=await reset();await gesture('pan');const after=await wait(v=>v.end<before.end&&v.scale==='auto','historical pan without manual scale');return {before,after};});
  await run('horizontal-two-finger-pinch',async()=>{await reset();await plot.press('-');const before=await wait(v=>v.bars>20,'zoomable candle window');await gesture('pinch');const after=await wait(v=>v.bars<before.bars&&v.scale==='auto','pinch zoom without manual scale');return {before,after};});
  await run('manual-scale-and-reset',async()=>{await reset();await plot.press('ArrowUp');const manual=await wait(v=>v.scale==='manual','price scale');const after=await reset();assert.equal(after.scale,'auto');return {manual,after};});
  await run('resize-cancels-stale-pointer',async()=>{
   const before=await reset(),frames=touchPlan(await region(),'pan');
   await send('touchStart',frames[0]);
   try{await page.setViewportSize({width:720,height:800});await page.waitForTimeout(250);await send('touchMove',frames.at(-1));}
   finally{await send('touchEnd');}
   await page.waitForTimeout(250);const after=await wait(()=>true,'fold-sized plot recovery');
   assert.ok(sameTimeWindow(before,after),'source or viewport changed during interrupted gesture');assert.equal(after.scale,'auto');return {before,after};
  });
  await run('workspace-navigation-recovery',async()=>{
   const before=await reset();await nav.getByRole('button').nth(0).click();await nav.getByRole('button').nth(2).click();
   const after=await wait(v=>v.interval===before.interval&&v.snapshot>=before.snapshot,'chart source recovery');
   return {before,after};
  });
  report.status='PASS';
 }catch(e){report.status='BLOCKED';report.error=String(e.message??e);throw e;}
 finally{
  if(cdp){await send('touchCancel').catch(()=>{});await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false}).catch(()=>{});await cdp.detach().catch(()=>{});}
  report.finishedAt=new Date().toISOString();
  await writeFile(join(out,'mobile-chart-interaction.json'),JSON.stringify(report,null,2)+'\n');
 }
}
