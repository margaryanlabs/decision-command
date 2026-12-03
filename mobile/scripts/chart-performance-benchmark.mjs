import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {frameMetrics,performanceSampleReady} from './chart-performance-metrics.mjs';

const selector='.pane-slot:not([hidden]) .embedded-terminal svg[data-vcd-plot=true]';
async function readPlots(page){
 return page.locator(selector).evaluateAll(nodes=>nodes.filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility==='visible';}).map(el=>{
  const r=el.getBoundingClientRect();
  return {width:r.width,height:r.height,candles:Number(el.dataset.vetoVisibleCandles),close:Number(el.dataset.vcdPerfSnapshot),interval:el.dataset.vcdPerfInterval??null,observed:Array.from(el.querySelectorAll('[data-candle-geometry="observed-closed-bars"] path')).some(p=>Boolean(p.getAttribute('d')?.trim()))};
 }));
}
async function sampleFrames(page,action){
 await page.evaluate(()=>{
  const s={timestamps:[],id:0};
  window.__vetoQaFrames=s;
  const tick=t=>{s.timestamps.push(t);s.id=requestAnimationFrame(tick);};
  s.id=requestAnimationFrame(tick);
 });
 try{await action();}finally{
  // Even an interrupted input sequence must stop the recorder.
  var timestamps=await page.evaluate(()=>{const s=window.__vetoQaFrames;cancelAnimationFrame(s.id);delete window.__vetoQaFrames;return s.timestamps;});
 }
 return frameMetrics(timestamps);
}
async function memory(cdp){
 if(!cdp)return null;
 try{const {metrics}=await cdp.send('Performance.getMetrics');const m=new Map(metrics.map(x=>[x.name,x.value]));return {jsHeapUsedBytes:m.get('JSHeapUsedSize')??null,domNodes:m.get('Nodes')??null,documents:m.get('Documents')??null};}catch{return null;}
}
export async function runChartPerformanceBenchmark({page,context,browserVersion,out}){
 const report={schema:1,environment:'headless Chromium; CSS viewport emulation; real closed candle geometry; not physical device acceptance',browserVersion,startedAt:new Date().toISOString(),status:'RUNNING',cases:[]};
 await mkdir(out,{recursive:true});
 let cdp=null;
 try{
  try{cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');}catch{cdp=null;}
  const terminal=page.locator('.pane-slot:not([hidden]) .embedded-terminal');
  const counts=terminal.getByRole('group',{name:'Chart count',exact:true});
  for(const [width,height] of [[320,800],[390,844],[720,800],[1280,900],[1920,900]]){
   await page.setViewportSize({width,height});
   await page.waitForFunction(()=>['true','false'].includes(document.querySelector('.pane-slot:not([hidden]) .embedded-terminal')?.dataset.chartGridCompact));
   for(const count of [1,2,4]){
    const entry={width,height,count,status:'RUNNING'};report.cases.push(entry);
    const start=performance.now();
    await counts.getByRole('button',{name:String(count),exact:true}).click();
    await page.waitForFunction(({count})=>{const root=document.querySelector('.pane-slot:not([hidden]) .embedded-terminal');return root&&root.querySelectorAll('[data-vcd-pane-index]').length===count&&(count===1||!!root.querySelector('[data-vcd-workspace-grid="'+count+'"]'));},{count},{timeout:15000});
    entry.layoutMs=performance.now()-start;
    entry.compact=(await terminal.getAttribute('data-chart-grid-compact'))==='true';
    if(width<=390)assert.equal(entry.compact,true,'compact cover layout');
    if(width>=1280)assert.equal(entry.compact,false,'wide layout');
    const expected=entry.compact?1:count;
    const deadline=performance.now()+45000;
    do{entry.plots=await readPlots(page);if(performanceSampleReady(entry.plots,expected))break;await page.waitForTimeout(250);}while(performance.now()<deadline);
    assert.ok(performanceSampleReady(entry.plots,expected),'missing observed geometry for '+width+'px / '+count+' panes');
    entry.readyMs=performance.now()-start;
    const plot=page.locator(selector+':visible').first();await plot.scrollIntoViewIfNeeded();
    const box=await plot.boundingBox();assert.ok(box,'visible chart plot');
    const left=Math.max(0,box.x)+12,right=Math.min(width,box.x+box.width)-16;
    const top=Math.max(0,box.y)+16,bottom=Math.min(height,box.y+box.height)-24;
    assert.ok(right-left>40&&bottom-top>40,'chart plot has usable on-screen area');
    entry.before=await memory(cdp);
    entry.idle=await sampleFrames(page,()=>page.waitForTimeout(1000));
    entry.pointerSweep=await sampleFrames(page,async()=>{
     for(let i=0;i<60;i++){const x=left+(right-left)*(i%30)/29;await page.mouse.move(x,top+(bottom-top)*.45);await page.waitForTimeout(16);}
    });
    entry.after=await memory(cdp);
    entry.status='MEASURED';console.log('MOBILE_CHART_PERF '+JSON.stringify(entry));
   }
  }
  report.status='MEASURED';
 }catch(error){report.status='BLOCKED';report.error=String(error?.message??error);const current=report.cases.at(-1);if(current?.status==='RUNNING')current.status='BLOCKED';throw error;}
 finally{
  report.finishedAt=new Date().toISOString();
  await writeFile(join(out,'mobile-chart-performance.json'),JSON.stringify(report,null,2)+'\n');
  await cdp?.detach().catch(()=>{});
 }
 return report;
}
