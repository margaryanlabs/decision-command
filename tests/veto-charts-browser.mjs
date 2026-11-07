import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,process.env.VETO_CHARTS_QA_OUTPUT ?? 'docs/charts-v10');fs.mkdirSync(out,{recursive:true});
const fixture=path.join(root,'tests/fixtures/charts-hyperliquid-btc-4h.json');
const raw=JSON.parse(fs.readFileSync(fixture));
const capturedAt=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/charts-hyperliquid-request.json'))).req.endTime;
const results=[];const errors=[];
const server=spawn(process.execPath,[path.join(root,'.output/server/index.mjs')],{cwd:root,env:{...process.env,PORT:'4315',HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
const serverLogs=[];server.stderr.on('data',d=>serverLogs.push(String(d)));
const pause=ms=>new Promise(r=>setTimeout(r,ms));await pause(900);
const browser=await chromium.launch({...(process.env.VETO_CHROMIUM_EXECUTABLE?{executablePath:process.env.VETO_CHROMIUM_EXECUTABLE}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-software-rasterizer','--no-zygote','--use-gl=disabled']});
async function pageFor(width=1440,height=1000,mode='ready',mobile=false){
 const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,...(mobile?{userAgent:'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36'}:{})});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({now})=>{Date.now=()=>now;localStorage.setItem('veto-locale','ru');},{now:mode==='stale'?capturedAt+14400000*10:capturedAt});
 await page.route('https://api.hyperliquid.xyz/info',async r=>{
  const body=r.request().postDataJSON();
  if(mode==='error')return r.abort();
  if(body.type!=='candleSnapshot'||body.req.coin!=='BTC'||body.req.interval!=='4h')return r.fulfill({status:503,body:'QA has only a verified BTC/4h capture'});
  return mode==='insufficient'?r.fulfill({contentType:'application/json',body:JSON.stringify(raw.slice(-12))}):r.fulfill({contentType:'application/json',path:fixture});
 });
 await page.goto('http://127.0.0.1:4315/veto-charts',{waitUntil:'domcontentloaded',timeout:30000});
 if(mode==='ready'||mode==='stale')await page.locator('.v10-chart').waitFor();
 else await page.locator('.v10-integrity-banner').waitFor();
 return {page,context};
}
async function check(name,fn){try{await fn();results.push({name,status:'PASS'});console.log('PASS',name);}catch(e){results.push({name,status:'FAIL',error:e.message});console.log('FAIL',name,e.message);throw e;}}
async function openResearchSpace(page, name) {
 const menu=page.locator('.v11-research-menu');
 await menu.locator('summary').click();
 await menu.getByRole('button',{name,exact:true}).click();
}
async function panIntoHistory(page, chart) {
 const end=Number(await chart.getAttribute('data-end'));
 await chart.focus();
 // Empty future slots are navigable and are consumed before real history.
 for(let i=0;i<6 && Number(await chart.getAttribute('data-end'))===end;i++)
  await chart.press('ArrowLeft');
 assert.ok(Number(await chart.getAttribute('data-end'))<end);
}
let holder;
try{
 holder=await pageFor();const p=holder.page;
 await check('BTC 4H closed source and bounded intelligence',async()=>{
  assert.equal(await p.locator('.v10-panel .v10-status').textContent(),'READY');
  const count=await p.locator('.v10-auto-object').count();
  assert.ok(count >= 1 && count <= 4, 'offscreen events do not waste chart pixels');
  assert.equal(+(await p.locator('.v10-chart').getAttribute('data-object-count')),count);
  assert.match(await p.locator('.v10-last-price').innerText(),/ЗАКРЫТАЯ СВЕЧА/);
});
 await check('crosshair OHLCV and zoom/pan keep finite overlays',async()=>{const canvas=p.locator('.v10-chart');const before=+(await canvas.getAttribute('data-bars'));await p.getByRole('button',{name:'Увеличить масштаб',exact:true}).click();assert.ok(+(await canvas.getAttribute('data-bars'))<before);const end=+(await canvas.getAttribute('data-end'));await panIntoHistory(p,canvas);
 const currentEnd=+(await canvas.getAttribute('data-end'));
 assert.equal(await canvas.locator('[data-object-id]').evaluateAll((nodes,cutoff)=>nodes.every(n=>Number(n.getAttribute('data-confirmed-at'))<=cutoff),currentEnd),true,'future-confirmed objects cannot be drawn over an earlier viewport');
 assert.ok(!(await canvas.innerHTML()).match(/NaN|Infinity/));assert.match(await p.locator('[data-viewport-provenance="current-snapshot"]').innerText(),/автоматические объекты рассчитаны по текущему полному срезу/);
 const pannedDownload=p.waitForEvent('download');
 await p.getByRole('button',{name:'Экспорт доказательств',exact:true}).click();
 const pannedEvidence=JSON.parse(fs.readFileSync(await (await pannedDownload).path()));
 assert.equal(pannedEvidence.viewport.mode,'PANNED_CURRENT_ANALYSIS');
 assert.ok(pannedEvidence.viewport.lastVisibleCloseTime<pannedEvidence.asOf);
 assert.equal(pannedEvidence.viewport.analysisAsOf,pannedEvidence.asOf);
 await canvas.hover({position:{x:200,y:200}});assert.match(await p.locator('.v10-ohlcv').innerText(),/RVOL20/);
 const zoomedBars=await canvas.getAttribute('data-bars');
 await p.getByRole('button',{name:'К последней закрытой свече, сохранив масштаб',exact:true}).click();
 assert.equal(await canvas.getAttribute('data-bars'),zoomedBars,
   'last closed candle navigation preserves the user zoom');
 assert.equal(await p.locator('[data-viewport-provenance="current-snapshot"]').count(),0);
 await p.getByRole('button',{name:'Сбросить положение',exact:true}).click();});
 await check('crosshair follows latest pointer frame and clears on leave',async()=>{
  const canvas=p.locator('.v10-chart');
  await p.getByRole('button',{name:'Сбросить положение',exact:true}).click();
  const rect=await canvas.boundingBox();
  await p.mouse.move(rect.x+rect.width*.2,rect.y+160);
  for(const fraction of [.3,.45,.6,.75])
    await p.mouse.move(rect.x+rect.width*fraction,rect.y+170,{steps:2});
  await p.waitForFunction(() =>
    document.querySelector('.v10-ohlcv > span:first-child')?.textContent?.includes('UTC'));
  const observed=await p.locator('.v10-ohlcv > span:first-child').innerText();
  assert.match(observed,/UTC/,'the latest hovered candle must provide time evidence');
  await p.mouse.move(rect.x-20,rect.y-20);
  await p.waitForFunction(() =>
    document.querySelector('.v10-ohlcv > span:first-child')?.textContent?.trim()==='OHLCV');
  assert.equal((await p.locator('.v10-ohlcv > span:first-child').innerText()).trim(),'OHLCV',
    'a queued crosshair frame must not reappear after leaving the SVG');
 });
 await check('desktop Ctrl-wheel zoom retains the candle under the mouse',async()=>{
  const canvas=p.locator('.v10-chart');
  await p.getByRole('button',{name:'Сбросить положение',exact:true}).click();
  const beforeCount=Number(await canvas.getAttribute('data-bars'));
  const beforeTime=Number(await canvas.getAttribute('data-end'));
  const initialEnd=raw.findIndex(bar=>bar.T===beforeTime);
  assert.ok(initialEnd>=0);
  const rect=await canvas.boundingBox(),width=await canvas.evaluate(svg=>svg.viewBox.baseVal.width);
  const clientX=rect.x+rect.width*.6;
  const fraction=Math.max(0,Math.min(1,
    ((clientX-rect.x)*width/rect.width-24)/(width-116)));
  const beforeFuture=Number(await canvas.locator('[data-v13-future-space]').getAttribute('data-future-bars'));
  const focus=Math.min(initialEnd,initialEnd-beforeCount+1+Math.floor(fraction*(beforeCount+beforeFuture)));
  await p.keyboard.down('Control');
  try{
   await p.mouse.move(clientX,rect.y+200);
   await p.mouse.wheel(0,-400);
  }finally{await p.keyboard.up('Control');}
  const afterCount=Number(await canvas.getAttribute('data-bars'));
  const afterClose=Number(await canvas.getAttribute('data-end'));
  const afterEnd=raw.findIndex(bar=>bar.T===afterClose);
  assert.ok(afterCount<beforeCount,'Ctrl-wheel should zoom the chart');
  assert.ok(afterEnd>=0,'wheel must never render beyond observed history');
  const afterFuture=Number(await canvas.locator('[data-v13-future-space]').count()
   ? await canvas.locator('[data-v13-future-space]').getAttribute('data-future-bars') : 0);
  const mapped=(focus-(afterEnd-afterCount+1)+.5)/(afterCount+afterFuture);
  assert.ok(Math.abs(mapped-fraction)<=2/(afterCount+afterFuture),
    'time under mouse should stay in approximately the same screen position');
  await p.getByRole('button',{name:'Сбросить положение',exact:true}).click();
 });
 await check('manual drawing create/edit/delete/undo/redo is separate',async()=>{
  await p.getByRole('navigation',{name:'Режимы рабочего пространства',exact:true}).getByRole('button',{name:'График',exact:true}).click();await p.getByRole('button',{name:'Ручной уровень',exact:true}).click();await p.locator('.v10-chart').click({position:{x:300,y:180}});assert.equal(await p.locator('[data-drawing-id]').count(),1);
  await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await p.locator('[data-drawing-id]').count(),0);await p.getByRole('button',{name:'Redo',exact:true}).click();assert.equal(await p.locator('[data-drawing-id]').count(),1);
  await p.getByRole('textbox',{name:'Цена опоры 1',exact:true}).count().then(async n=>{if(!n)await p.getByRole('spinbutton',{name:'Цена опоры 1',exact:true}).fill('79200');});
  await p.locator('.v10-drawing-editor button[type=submit]').click();await p.getByRole('button',{name:'Удалить рисунок',exact:true}).click();assert.equal(await p.locator('[data-drawing-id]').count(),0);await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await p.locator('[data-drawing-id]').count(),1);
  await p.locator('[data-drawing-id]').first().press('Space');assert.equal(await p.locator('[data-drawing-id]').first().getAttribute('aria-pressed'),'true','manual drawing keyboard selection exposes state');await p.getByRole('button',{name:'Закрыть редактор',exact:true}).click();await p.getByRole('button',{name:'Ручная трендовая',exact:true}).click();await p.locator('.v10-chart').click({position:{x:350,y:190}});await p.locator('.v10-chart').click({position:{x:550,y:220}});assert.equal(await p.locator('[data-drawing-id]').count(),2);
  await p.getByRole('button',{name:'Закрыть редактор',exact:true}).click();await p.getByRole('button',{name:'Аналитика',exact:true}).click();await p.getByRole('button',{name:'Сбросить положение',exact:true}).click();
 });
 await check('Fibonacci toggles without clearing other layers',async()=>{await p.locator('.v10-layer-menu summary').click();await p.getByLabel('Fibonacci',{exact:true}).check();assert.equal(await p.locator('[data-kind=fibonacci]').count(),1);assert.equal(await p.getByLabel('Зоны S/R',{exact:true}).isChecked(),true);assert.equal(await p.getByLabel('Трендовые',{exact:true}).isChecked(),true);
 const sharedLabels=await p.locator('[data-price-label-id]').evaluateAll(nodes=>nodes.map(node=>({
   id:node.getAttribute('data-price-label-id'),
   y:Number(node.getAttribute('data-price-label-y')),
   realY:Number(node.getAttribute('data-real-price-y')),
 })));
 assert.ok(sharedLabels.every(label=>Number.isFinite(label.y)&&Number.isFinite(label.realY)));
 for(let i=0;i<sharedLabels.length;i++)for(let j=i+1;j<sharedLabels.length;j++)
   assert.ok(Math.abs(sharedLabels[i].y-sharedLabels[j].y)>=19,
     'Fibonacci and S/R badges must use one nonoverlapping vertical layout');
 assert.ok(await p.locator('[data-fib-price-label]').count()<=7,
   'Fibonacci ratio labels must stay bounded');
 await p.getByLabel('Fibonacci',{exact:true}).uncheck();assert.equal(await p.locator('[data-kind=fibonacci]').count(),0);await p.locator('.v10-layer-menu summary').click();});
 await check('on-chart object selection retains view and shows a grounded why-this-line lens',async()=>{
  const canvas=p.locator('.v10-chart');
  const end=await canvas.getAttribute('data-end');
  const bars=await canvas.getAttribute('data-bars');
  const line=canvas.locator('[data-kind=trendline]').first();
  assert.equal(await line.count(),1,'trendline evidence is present on the chart');
  await line.press('Enter');
  assert.equal(await canvas.getAttribute('data-end'),end,'choosing the visible line must not jump to history');
  assert.equal(await canvas.getAttribute('data-bars'),bars,'choosing evidence must not zoom automatically');
  const lens=p.locator('[data-selected-evidence=trendline]');
  await lens.waitFor();
  assert.match(await lens.innerText(),/Линия через два подтверждённых swing/);
  assert.match(await lens.innerText(),/не вероятность сделки/);
  assert.equal(await lens.getByRole('button',{name:'Почему?',exact:true}).count(),1);
  await lens.getByRole('button',{name:'Почему?',exact:true}).click();
  assert.equal(await p.getByRole('tab',{name:'Доказательства',exact:true}).getAttribute('aria-selected'),'true');
  await lens.getByRole('button',{name:'Снять выбор объекта',exact:true}).click();
  assert.equal(await p.locator('[data-selected-evidence]').count(),0);
 });
 await check('trendline selection exposes exact anchors and contextual answer citations',async()=>{
  await p.getByRole('tab',{name:'Структура',exact:true}).click();await p.locator('[data-evidence-row=trendline]').first().click();assert.equal(await p.getByRole('tab',{name:'Доказательства',exact:true}).getAttribute('aria-selected'),'true');assert.equal(await p.locator('.v10-anchor-row').count(),2);assert.equal(await p.locator('[data-kind=trendline][aria-pressed=true]').count(),1);
  await p.getByRole('button',{name:'Спросить об объекте',exact:true}).click();await p.getByRole('button',{name:'Почему это построение?',exact:true}).click();assert.match(await p.locator('.v10-transcript').innerText(),/Доказательства/i);assert.match(await p.locator('.v10-transcript').innerText(),/LLM не подключена/);assert.ok(await p.locator('.v10-citation').count()>0);await p.getByRole('button',{name:'Выполнить действие на графике',exact:true}).click();
 });
 await check('conditional chart overlay and local watch remain separate from observed data',async()=>{
  await p.getByRole('tab',{name:'Сценарии',exact:true}).click();await p.getByRole('button',{name:'Показать условие на графике',exact:true}).first().click();assert.equal(await p.locator('[data-conditional-scenario]').count(),1);
  const scenarioCanvas=p.locator('.v10-chart');await panIntoHistory(p,scenarioCanvas);
  assert.equal(await p.locator('[data-conditional-scenario]').count(),0,'present-day scenario must not be drawn onto earlier panned candles');
  await p.getByRole('button',{name:'Сбросить положение',exact:true}).click();
  assert.equal(await p.locator('[data-conditional-scenario]').count(),1);
  await p.getByRole('button',{name:'Начать наблюдение',exact:true}).click();assert.equal(await p.locator('.v6-watch-item').count(),1);assert.match(await p.locator('.v6-watch-item').innerText(),/НАБЛЮДЕНИЕ/);
  await p.getByRole('tab',{name:'Обзор',exact:true}).click();assert.equal(await p.locator('.v6-watch-item').count(),1,'watch must stay mounted off-tab');assert.equal(await p.locator('.v6-watch-item').isVisible(),false,'off-tab watch UI must be hidden');await p.getByRole('tab',{name:'Сценарии',exact:true}).click();assert.equal(await p.locator('.v6-watch-item').count(),1);
 });
 await check('switching BTC to ETH and back resets drawing draft and old scenario without losing BTC data',async()=>{
  const market=p.getByRole('group',{name:'Актив'});
  const btc=market.getByRole('button',{name:'BTC',exact:true});
  const eth=market.getByRole('button',{name:'ETH',exact:true});
  await p.getByRole('button',{name:'Ручная трендовая',exact:true}).click();
  await p.locator('.v10-chart').click({position:{x:320,y:210}});
  assert.equal(await p.locator('[data-draft-anchor]').count(),1);
  await eth.click();
  assert.equal(await eth.getAttribute('aria-pressed'),'true');
  await p.locator('[data-source-state=error]').waitFor();
  assert.equal(await p.locator('[data-drawing-id]').count(),0,
    'BTC drawings must not appear on the ETH workspace');
  await btc.click();
  await p.locator('.v10-chart').waitFor();
  assert.equal(await btc.getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('[data-draft-anchor]').count(),0,
    'first anchor of an incomplete trendline cannot leak back across markets');
  assert.equal(await p.locator('[data-conditional-scenario]').count(),0,
    'selected scenario must not survive a market change');
  assert.equal(await p.locator('[data-drawing-id]').count(),2,
    'BTC-specific stored drawings must remain intact after a failed ETH fetch');
  assert.equal(await p.locator('.v6-watch-item').count(),1,
    'local BTC Watch must remain available when BTC becomes active again');
  assert.equal(await p.getByRole('button',{name:'Выбор / сдвиг',exact:true}).getAttribute('aria-pressed'),'true');
 });
 await check('BOS inspector opens confirmation candle and excludes future event one bar before',async()=>{
  await p.getByRole('tab',{name:'Структура',exact:true}).click();await p.locator('[data-evidence-row=structure_event]').first().click();const eventId=await p.locator('[data-kind=structure_event][aria-pressed=true]').getAttribute('data-object-id');
  const rendered=p.locator('[data-kind=structure_event][aria-pressed=true] .v10-structure-break');
  assert.equal(await rendered.count(),1,'an inspector-focused BOS/SHIFT has anchored chart geometry');
  const proof=p.locator('[data-structure-proof]');
  assert.equal(await proof.count(),1,'Inspector must expose two observed causal anchors');
  assert.match(await proof.innerText(),/ПОДТВЕРЖДЁННЫЙ SWING/);
  assert.match(await proof.innerText(),/ЗАКРЫТИЕ ЗА ГРАНИЦЕЙ/);
  assert.match(await proof.innerText(),/не прогноз|не подтверждённый разворот/);
  assert.ok(Number.isSafeInteger(Number(await rendered.getAttribute('data-structure-event-time'))));
  const download= p.waitForEvent('download');await p.getByRole('button',{name:'Экспорт доказательств',exact:true}).click();const d=await download;const file=await d.path();const payload=JSON.parse(fs.readFileSync(file));const event=payload.objects.find(o=>o.id===eventId);assert.ok(event);
  assert.equal(Number(await rendered.getAttribute('data-structure-event-time')),event.confirmedAt);
  assert.equal(Number(await rendered.getAttribute('data-structure-boundary')),event.anchors[0].price);
  assert.equal(Number(await rendered.getAttribute('data-structure-close')),event.price);
  await p.getByRole('button',{name:'К моменту формирования',exact:true}).click();assert.match(await p.locator('.v10-integrity-banner').innerText(),/Историческая реконструкция/);assert.equal(+(await p.locator('.v10-chart').getAttribute('data-end')),event.confirmedAt);
  // Manual lines created in the current session must neither be shown on the
  // reconstructed chart nor exported as if they existed at that old instant.
  assert.equal(await p.locator('[data-drawing-id]').count(),0);
  const historicalDownload=p.waitForEvent('download');
  await p.getByRole('button',{name:'Экспорт доказательств',exact:true}).click();
  const historicalFile=await (await historicalDownload).path();
  const historicalEvidence=JSON.parse(fs.readFileSync(historicalFile));
  assert.equal(historicalEvidence.reconstruction,true);
  assert.equal(historicalEvidence.viewport.mode,'POINT_IN_TIME_REPLAY');
  assert.ok(historicalEvidence.viewport.lastVisibleCloseTime<=historicalEvidence.asOf);
  assert.deepEqual(historicalEvidence.manualObjects,[]);
  assert.equal(historicalEvidence.manualObjectsVisibility,'EXCLUDED_FROM_REPLAY');
  // Undo/Redo must be inactive when their drawings are hidden in Replay.
  assert.equal(await p.getByRole('button',{name:'Undo',exact:true}).isEnabled(),false);
  assert.equal(await p.getByRole('button',{name:'Redo',exact:true}).isEnabled(),false);
  const storedBeforeReplayShortcut=await p.evaluate(()=>localStorage.getItem('veto-charts-user-drawings-v10'));
  await p.keyboard.press('Control+z');await pause(100);
  assert.equal(await p.evaluate(()=>localStorage.getItem('veto-charts-user-drawings-v10')),
    storedBeforeReplayShortcut,'Replay keyboard shortcuts must not modify hidden drawings');
  await openResearchSpace(p,'Market Memory');
  assert.equal(await p.getByRole('button',{name:'Сохранить наблюдение',exact:true}).isEnabled(),false);
  assert.match(await p.locator('.v10-memory').innerText(),/реконструкция прошлого/i);
  await p.getByRole('navigation',{name:'Режимы рабочего пространства',exact:true}).getByRole('button',{name:'Аналитика',exact:true}).click();
  const range=p.getByRole('slider',{name:'Исторический курсор'});await range.focus();await range.press('ArrowLeft');assert.ok(+(await p.locator('.v10-chart').getAttribute('data-end'))<event.confirmedAt);assert.ok(!(await p.locator('[data-object-id]').evaluateAll(es=>es.map(e=>e.getAttribute('data-object-id')))).includes(eventId));
 });
 await check('tab changes preserve point-in-time context and stale AI actions remain disabled',async()=>{const end=await p.locator('.v10-chart').getAttribute('data-end');for(const name of ['Обзор','Структура','Сценарии','Ask VETO']){await p.getByRole('tab',{name,exact:true}).click();if(name==='Сценарии')assert.equal(await p.getByRole('button',{name:'Начать наблюдение',exact:true}).isEnabled(),false);assert.equal(await p.locator('.v10-chart').getAttribute('data-end'),end);}assert.ok(await p.locator('.v10-stale-answer').count()>0);});
 await check('Replay changes invalidate previously selected current-slice scenario',async()=>{
  await p.getByRole('button',{name:'К текущему срезу',exact:true}).click();
  await p.getByRole('tab',{name:'Сценарии',exact:true}).click();
  await p.getByRole('button',{name:'Показать условие на графике',exact:true}).first().click();
  assert.equal(await p.locator('[data-conditional-scenario]').count(),1);
  await p.getByRole('button',{name:'Replay',exact:true}).click();
  assert.equal(await p.locator('[data-conditional-scenario]').count(),0);
  await p.getByRole('button',{name:'К текущему срезу',exact:true}).click();
  assert.equal(await p.locator('[data-conditional-scenario]').count(),0,
    'a current-slice scenario must not silently reactivate after Replay');
 });
 await check('same-closeTime OHLCV correction retires selected scenario without fake new candles',async()=>{
  await p.getByRole('tab',{name:'Сценарии',exact:true}).click();
  await p.getByRole('button',{name:'Показать условие на графике',exact:true}).first().click();
  assert.equal(await p.locator('[data-conditional-scenario]').count(),1);
  const oldContext=await p.locator('.v10-panel').getAttribute('data-context-key');
  // Test fixture only: simulate a source correction to an ALREADY CLOSED bar
  // while retaining exactly the same candle timestamp and market identity.
  const corrected=raw.map((bar,i)=>i===raw.length-2
    ? {...bar,v:String(Number(bar.v)+17)}
    : bar);
  const correctionHandler=async route=>{
    const body=route.request().postDataJSON();
    if(body.type==='candleSnapshot'&&body.req.coin==='BTC'&&body.req.interval==='4h')
      await route.fulfill({contentType:'application/json',body:JSON.stringify(corrected)});
    else await route.fulfill({status:503,body:'No verified alternate-market fixture'});
  };
  await p.route('https://api.hyperliquid.xyz/info',correctionHandler);
  try{
    await p.getByRole('button',{name:'Обновить источник',exact:true}).click();
    await p.waitForFunction(old=>document.querySelector('.v10-panel')?.getAttribute('data-context-key')!==old,
      oldContext,{timeout:12000});
    assert.equal(await p.locator('[data-conditional-scenario]').count(),0,
      'a selected conditional scenario cannot silently survive corrected OHLCV data');
    assert.equal(+(await p.locator('.v10-chart').getAttribute('data-end')),raw.at(-2).T,
      'a correction must not invent a new candle or new close timestamp');
  }finally{
    await p.unroute('https://api.hyperliquid.xyz/info',correctionHandler);
  }
 });
 await holder.context.close();holder=null;
 {
  const studyHolder=await pageFor();holder=studyHolder;
  try {
   await check('BOS event study compares only its before/confirmation reconstructed prefixes',async()=>{
    const studyPage=studyHolder.page;
    await studyPage.getByRole('tab',{name:'Структура',exact:true}).click();
    await studyPage.locator('[data-evidence-row=structure_event]').first().click();
    const eventId=await studyPage.locator('[data-kind=structure_event][aria-pressed=true]')
      .getAttribute('data-object-id');
    assert.ok(eventId);
    await studyPage.locator('.v10-structure-study-actions')
      .getByRole('button',{name:'До события',exact:true}).click();
    const banner=studyPage.locator('[data-event-study]');
    await banner.waitFor();
    const compare=banner.locator('[data-comparison=READY]');
    await compare.waitFor();
    assert.equal(await compare.evaluate(node=>node.open),false,
      'comparison defaults collapsed to keep the chart visually dominant');
    assert.match(await compare.locator('summary').innerText(),/11 показателей/);
    await compare.locator('summary').click();
    assert.equal(await compare.evaluate(node=>node.open),true);
    assert.equal(await compare.locator('thead th').count(),3);
    assert.equal(await compare.locator('tbody tr').count(),11);
    assert.match(await compare.innerText(),/записанные тогда прогнозы/);
    const fixedHistoricalComparison=await compare.innerText();
    assert.equal(await banner.getAttribute('data-event-study-phase'),'BEFORE');
    assert.match(await banner.innerText(),/задним числом/);
    assert.match(await banner.locator('.v10-event-study-metrics').innerText(),
      /Ещё не наблюдалось/);
    const historicalTime=+(await studyPage.locator('.v10-chart').getAttribute('data-end'));
    const beforeDownload=studyPage.waitForEvent('download');
    await studyPage.getByRole('button',{name:'Экспорт доказательств',exact:true}).click();
    const beforePayload=JSON.parse(fs.readFileSync(await (await beforeDownload).path()));
    assert.equal(beforePayload.reconstruction,true);
    assert.equal(beforePayload.analysis.lastCloseTime,historicalTime);
    assert.ok(!beforePayload.objects.some(o=>o.id===eventId));
    assert.ok(beforePayload.candles.every(c=>c.closeTime<=historicalTime));
    const comparisonDownload=studyPage.waitForEvent('download');
    await compare.getByRole('button',{name:'Экспорт ретроспективного сравнения · JSON'}).click();
    const comparisonPayload=JSON.parse(fs.readFileSync(await (await comparisonDownload).path()));
    assert.equal(comparisonPayload.schema,'veto-charts/event-study-comparison/1');
    assert.equal(comparisonPayload.recordedForecast,false);
    assert.equal(comparisonPayload.retrospective,true);
    assert.equal(comparisonPayload.serverSigned,false);
    assert.ok(Number.isFinite(comparisonPayload.atConfirmation.volume));
    assert.ok(Number.isFinite(comparisonPayload.atConfirmation.relativeVolume20));
    assert.ok(comparisonPayload.eventImpulsePreAtr!=null);
    assert.equal(comparisonPayload.objectId,eventId);
    assert.equal(comparisonPayload.before.closeTime,historicalTime);
    assert.equal(comparisonPayload.before.selectedEventObserved,false);
    assert.equal(comparisonPayload.atConfirmation.selectedEventObserved,true);
    await banner.getByRole('button',{name:'На подтверждении',exact:true}).click();
    assert.equal(await banner.getAttribute('data-event-study-phase'),'AT');
    assert.equal(await compare.innerText(),fixedHistoricalComparison,
      'fixed retrospective columns must not change when only the active cursor moves');
    assert.match(await banner.locator('.v10-event-study-metrics').innerText(),
      /Наблюдалось/);
    const eventTime=+(await studyPage.locator('.v10-chart').getAttribute('data-end'));
    assert.ok(eventTime>historicalTime,'confirmation follows the prior closed candle');
    const afterDownload=studyPage.waitForEvent('download');
    await studyPage.getByRole('button',{name:'Экспорт доказательств',exact:true}).click();
    const afterPayload=JSON.parse(fs.readFileSync(await (await afterDownload).path()));
    assert.ok(afterPayload.objects.some(o=>o.id===eventId));
    assert.equal(afterPayload.analysis.lastCloseTime,eventTime);
    assert.ok(afterPayload.candles.every(c=>c.closeTime<=eventTime));
    assert.ok(afterPayload.candles.length===beforePayload.candles.length+1);
    await studyPage.getByRole('button',{name:'К текущему срезу',exact:true}).click();
    assert.equal(await studyPage.locator('[data-event-study]').count(),0);
   });
  } finally { await studyHolder.context.close();holder=null; }
 }
 for(const width of [360,390,768,1440,1920]){
  const h=await pageFor(width,width<900?844:1080,'ready',width<900);holder=h;
  await check(`responsive ${width}px no horizontal overflow`,async()=>{const dimensions=await h.page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(dimensions.scroll<=dimensions.width+1,JSON.stringify(dimensions));const box=await h.page.locator('.v10-chart').boundingBox();assert.ok(box.width<=width);
   // Whole-page overflow checks miss child text clipped by an overflow-hidden parent.
   // Inspect financial price and source metadata bounds independently.
   const priceBounds=await h.page.locator('.v10-last-price').evaluate(node=>{
     const parent=node.getBoundingClientRect();
     return [...node.children].every(child=>{
       const rect=child.getBoundingClientRect();
       return rect.left>=Math.max(0,parent.left)-1 && rect.right<=Math.min(innerWidth,parent.right)+1;
     });
   });
   assert.ok(priceBounds,'Last closed candle price or metadata clipped at '+width+'px');
   const labels=await h.page.locator('[data-price-label-id]').evaluateAll(nodes=>nodes.map(node=>({
     id:node.getAttribute('data-price-label-id'),
     y:Number(node.getAttribute('data-price-label-y')),
     realY:Number(node.getAttribute('data-real-price-y')),
   })));
   assert.ok(labels.every(label=>Number.isFinite(label.y) && Number.isFinite(label.realY)));
   for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++)
     assert.ok(Math.abs(labels[i].y-labels[j].y)>=19,
       'S/R or Fibonacci price label collision at '+width+'px');
   const collisionBoxes=await h.page.locator('.v10-chart').evaluate(svg=>{
     const asBox=(r)=>({
       x:Number(r.getAttribute('x')),y:Number(r.getAttribute('y')),
       width:Number(r.getAttribute('width')),height:Number(r.getAttribute('height'))
     });
     const price=[...svg.querySelectorAll('[data-price-label-id]')].map(group=>
       group.querySelector('rect')).filter(Boolean).map(asBox);
     const structure=[...svg.querySelectorAll('rect[data-structure-label]')].map(asBox);
     return {price,structure,viewWidth:svg.viewBox.baseVal.width,viewHeight:svg.viewBox.baseVal.height};
   });
   const intersects=(a,b)=>a.x<b.x+b.width+3&&a.x+a.width+3>b.x&&
     a.y<b.y+b.height+3&&a.y+a.height+3>b.y;
   for(const badge of collisionBoxes.structure){
     assert.ok(Object.values(badge).every(Number.isFinite));
     assert.ok(badge.x>=0&&badge.y>=0&&
       badge.x+badge.width<=collisionBoxes.viewWidth&&
       badge.y+badge.height<=collisionBoxes.viewHeight,
       'structure label stays inside rendered plot at '+width+'px');
     assert.ok(collisionBoxes.price.every(price=>!intersects(badge,price)),
       'BOS/SHIFT badge must not cover S/R or Fibonacci price label at '+width+'px');
   }
   for(let i=0;i<collisionBoxes.structure.length;i++)
     for(let j=i+1;j<collisionBoxes.structure.length;j++)
       assert.ok(!intersects(collisionBoxes.structure[i],collisionBoxes.structure[j]),
         'BOS/SHIFT badges must not cover each other at '+width+'px');
   await h.page.screenshot({path:path.join(out,`desktop-${width}.png`),fullPage:true});});
  if(width===390){
   await check('Android emulation pinch/pan and context sheet keyboard return',async()=>{
    const page=h.page,canvas=page.locator('.v10-chart'),box=await canvas.boundingBox(),cdp=await h.context.newCDPSession(page);const y=box.y+150,x=box.x+box.width*.45;const before=+(await canvas.getAttribute('data-bars'));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x-40,y,id:1},{x:x+40,y,id:2}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-70,y,id:1},{x:x+70,y,id:2}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(120);assert.ok(+(await canvas.getAttribute('data-bars'))<before,'pinch did not zoom');
    const end=+(await canvas.getAttribute('data-end'));await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x-30,y,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+65,y,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(120);assert.ok(+(await canvas.getAttribute('data-end'))<end,'touch pan did not shift');
    const preserved=await canvas.getAttribute('data-end');await page.locator('.v10-mobile-dock').getByRole('button',{name:'Анализ',exact:true}).tap();await page.locator('.v10-panel.is-open').waitFor();assert.equal(await page.locator('.v10-panel.is-open').count(),1);await page.screenshot({path:path.join(out,'mobile-analysis.png'),fullPage:true});
    await page.locator('.v10-mobile-dock').getByRole('button',{name:'Ask VETO',exact:true}).tap();const closeBefore=await page.locator('.v10-panel-close').boundingBox();await page.getByRole('textbox',{name:'Вопрос о графике'}).focus();assert.equal(await page.locator('.v10-panel').getAttribute('data-keyboard-open'),'false');assert.equal(await page.locator('.v10-mobile-dock').isVisible(),true,'focus alone is not a system keyboard');assert.deepEqual(await page.locator('.v10-panel-close').boundingBox(),closeBefore,'focus must not move the close target');await page.locator('.v10-panel-close').click();await page.locator('.v10-panel.is-open').waitFor({state:'hidden'});assert.equal(await page.locator('.v10-mobile-dock').isVisible(),true);assert.equal(await canvas.getAttribute('data-end'),preserved);
    await page.screenshot({path:path.join(out,'mobile-390.png'),fullPage:true});
   });
   await check('Android pinch preserves candle beneath moving midpoint',async()=>{
     const page=h.page,canvas=page.locator('.v10-chart');
     await page.getByRole('button',{name:'Сбросить положение',exact:true}).click();
     const beforeCount=Number(await canvas.getAttribute('data-bars'));
     const beforeClose=Number(await canvas.getAttribute('data-end'));
     const index=raw.findIndex(bar=>bar.T===beforeClose);
     assert.ok(index>=beforeCount-1,'original viewport must be anchored in captured exchange rows');
     const rect=await canvas.boundingBox(),vb=await canvas.evaluate(svg=>svg.viewBox.baseVal.width);
     const center=rect.x+rect.width*.45,y=rect.y+150;
     const coordinate=x=>(x-rect.x)*vb/rect.width;
     const origin=Math.max(0,Math.min(1,(coordinate(center)-10)/(vb-86)));
     const target=Math.max(0,Math.min(1,(coordinate(center+25)-10)/(vb-86)));
     const beforeFuture=Number(await canvas.locator('[data-v13-future-space]').getAttribute('data-future-bars'));
     const focus=Math.min(index,index-beforeCount+1+Math.floor(origin*(beforeCount+beforeFuture)));
     const cdp=await h.context.newCDPSession(page);
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
       {x:center-34,y,id:1},{x:center+34,y,id:2}]});
     await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[
       {x:center-35,y,id:1},{x:center+85,y,id:2}]});
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     const afterCount=Number(await canvas.getAttribute('data-bars'));
     const afterClose=Number(await canvas.getAttribute('data-end'));
     const afterEnd=raw.findIndex(bar=>bar.T===afterClose);
     assert.ok(afterCount<beforeCount,'the pinch should zoom in');
     assert.ok(afterEnd>=0,'the pinch must stay on captured closed candles');
     const afterFuture=Number(await canvas.locator('[data-v13-future-space]').count()?await canvas.locator('[data-v13-future-space]').getAttribute('data-future-bars'):0);
     const afterFocus=(focus-(afterEnd-afterCount+1)+.5)/(afterCount+afterFuture);
     assert.ok(Math.abs(afterFocus-target)<=2/(afterCount+afterFuture),
       'the original candle should stay near the moving two-finger midpoint');
   });
   await check('Android pinch cannot turn remaining finger into an unintended pan',async()=>{
    const page=h.page,canvas=page.locator('.v10-chart');
    await page.getByRole('button',{name:'Сбросить положение',exact:true}).click();
    const box=await canvas.boundingBox(),x=box.x+box.width*.5,y=box.y+150;
    const cdp=await h.context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
      {x:x-35,y,id:1},{x:x+35,y,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[
      {x:x-60,y,id:1},{x:x+60,y,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[
      {x:x-60,y,id:1}]});
    const afterPinch=await canvas.getAttribute('data-end');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[
      {x:x+45,y,id:1}]});
    assert.equal(await canvas.getAttribute('data-end'),afterPinch,
      'remaining touch after pinch must not pan historical candles');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await pause(120);
    await page.getByRole('button',{name:'Сбросить положение',exact:true}).click();
    const start=Number(await canvas.getAttribute('data-end'));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
      {x:x-30,y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[
      {x:x+65,y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.ok(Number(await canvas.getAttribute('data-end'))<start,
      'new independent one-finger pan must still work');
   });
   await check('Android rapid pan commits final frame and cancellation does not replay stale viewport',async()=>{
    const page=h.page,canvas=page.locator('.v10-chart');
    await page.getByRole('button',{name:'Сбросить положение',exact:true}).click();
    const rect=await canvas.boundingBox(),x=rect.x+rect.width*.50,y=rect.y+160;
    const before=Number(await canvas.getAttribute('data-end'));
    const cdp=await h.context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
      touchPoints:[{x:x-95,y,id:1}]});
    for(const offset of [-75,-50,-12,35,95])
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',
        touchPoints:[{x:x+offset,y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const final=Number(await canvas.getAttribute('data-end'));
    assert.ok(final<before, 'final pan viewport must commit on touch end, not one frame late');
    await pause(100);
    assert.equal(Number(await canvas.getAttribute('data-end')),final,
      'no queued viewport update may replay after final touch position');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
      touchPoints:[{x:x-45,y,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',
      touchPoints:[{x:x+75,y,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    const cancelled=Number(await canvas.getAttribute('data-end'));
    await pause(100);
    assert.equal(Number(await canvas.getAttribute('data-end')),cancelled,
      'cancelled touch stream must not emit delayed viewport commits');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
      touchPoints:[{x:x-35,y,id:3}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',
      touchPoints:[{x:x+65,y,id:3}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.ok(Number.isFinite(Number(await canvas.getAttribute('data-end'))),
      'fresh pointer stream must work after touchCancel');
   });
   await check('mobile tap selects evidence inline without covering the chart',async()=>{
    const page=h.page,canvas=page.locator('.v10-chart');
    await page.getByRole('button',{name:'Сбросить положение',exact:true}).click();
    const previousEnd=await canvas.getAttribute('data-end');
    const previousBars=await canvas.getAttribute('data-bars');
    const line=canvas.locator('[data-kind=trendline]').first();
    assert.equal(await line.count(),1);
    await line.press('Enter');
    assert.equal(await canvas.getAttribute('data-end'),previousEnd);
    assert.equal(await canvas.getAttribute('data-bars'),previousBars);
    assert.equal(await page.locator('.v10-panel.is-open').count(),0,
      'selection must not obscure the mobile chart');
    const explanation=page.locator('[data-selected-evidence=trendline]');
    await explanation.waitFor();
    await explanation.getByRole('button',{name:'Почему?',exact:true}).click();
    await page.locator('.v10-panel.is-open').waitFor();
    assert.equal(await page.getByRole('tab',{name:'Доказательства',exact:true}).getAttribute('aria-selected'),'true');
    await page.locator('.v10-panel-close').click();
    await page.locator('.v10-panel.is-open').waitFor({state:'hidden'});
   });
  }
  await h.context.close();holder=null;
 }
 for(const mode of ['stale','insufficient','error']){const h=await pageFor(390,844,mode,true);holder=h;await check(`${mode} source abstains without synthetic objects`,async()=>{await h.page.locator('.v10-integrity-banner').waitFor();await pause(200);assert.equal(await h.page.locator('[data-object-id]').count(),0);assert.equal(await h.page.getByRole('button',{name:'Экспорт доказательств',exact:true}).isEnabled(),false);await h.page.screenshot({path:path.join(out,`mobile-${mode}.png`),fullPage:true});});await h.context.close();holder=null;}
 for(const layout of ['rail','dock','minimal']){const h=await pageFor();holder=h;await h.page.goto('http://127.0.0.1:4315/veto-charts?layout='+layout,{waitUntil:'domcontentloaded'});await h.page.locator('.v10-chart').waitFor();await h.page.screenshot({path:path.join(out,`variant-${layout}.png`),fullPage:true});await h.context.close();holder=null;}
 // Corrupt local browser state must not be wiped by eager hydration effects.
 {
  const h=await pageFor();holder=h;
  await h.page.evaluate(()=>localStorage.setItem('veto-charts-user-drawings-v10','{broken-json'));
  await h.page.reload({waitUntil:'domcontentloaded'});
  await check('malformed drawing storage is preserved for recovery rather than overwritten',async()=>{
   await h.page.locator('.v10-chart').waitFor();
   await pause(150);
   assert.equal(await h.page.evaluate(()=>localStorage.getItem('veto-charts-user-drawings-v10')),'{broken-json');
   assert.match(await h.page.locator('.v10-statusbar').innerText(),/Локальное сохранение недоступно/);
   assert.equal(await h.page.getByRole('button',{name:'Ручной уровень',exact:true}).isEnabled(),false);
   const original=await h.page.evaluate(()=>localStorage.getItem('veto-charts-user-drawings-v10'));
   await h.page.keyboard.press('Control+z');await pause(100);
   assert.equal(await h.page.evaluate(()=>localStorage.getItem('veto-charts-user-drawings-v10')),original);
  });
  await h.context.close();holder=null;
 }
 {
  const h=await pageFor();holder=h;
  await h.page.evaluate(()=>localStorage.setItem('veto-charts-scenario-watches-v1','{"not":"a list"}'));
  await h.page.reload({waitUntil:'domcontentloaded'});
  await h.page.locator('.v10-chart').waitFor();
  await h.page.getByRole('tab',{name:'Сценарии',exact:true}).click();
  await check('malformed watch storage is not overwritten or accepted as empty',async()=>{
   await pause(150);
   assert.equal(await h.page.evaluate(()=>localStorage.getItem('veto-charts-scenario-watches-v1')),'{"not":"a list"}');
   assert.equal(await h.page.getByRole('button',{name:'Начать наблюдение',exact:true}).isEnabled(),false);
   const event=h.page.waitForEvent('download');
   await h.page.getByRole('button',{name:'Скачать исходные наблюдения',exact:true}).click();
   const downloaded=await event;
   assert.equal(fs.readFileSync(await downloaded.path(),'utf8'),'{"not":"a list"}');
  });
  await h.context.close();holder=null;
 }
 // Valid JSON with invalid entries must also be preserved (schema migrations
 // cannot silently discard browser-local research or drawings).
 {
  const h=await pageFor();holder=h;
  const malformed='[{"origin":"USER","id":"legacy-drawing","symbol":"BTC","interval":"4h","points":[]}]';
  await h.page.evaluate(v=>localStorage.setItem('veto-charts-user-drawings-v10',v),malformed);
  await h.page.reload({waitUntil:'domcontentloaded'});
  await check('schema-invalid drawing array is preserved for explicit recovery',async()=>{
   await h.page.locator('.v10-chart').waitFor();await pause(150);
   assert.equal(await h.page.evaluate(()=>localStorage.getItem('veto-charts-user-drawings-v10')),malformed);
  });
  await h.context.close();holder=null;
 }
 {
  const h=await pageFor();holder=h;
  const malformed='[{"id":"old-watch","symbol":"BTC","interval":"4h","status":"CONFIRMED"}]';
  await h.page.evaluate(v=>localStorage.setItem('veto-charts-scenario-watches-v1',v),malformed);
  await h.page.reload({waitUntil:'domcontentloaded'});
  await h.page.locator('.v10-chart').waitFor();
  await h.page.getByRole('tab',{name:'Сценарии',exact:true}).click();
  await check('schema-invalid watch array is preserved instead of silently filtered',async()=>{
   await pause(150);
   assert.equal(await h.page.evaluate(()=>localStorage.getItem('veto-charts-scenario-watches-v1')),malformed);
   assert.equal(await h.page.getByRole('button',{name:'Начать наблюдение',exact:true}).isEnabled(),false);
  });
  await h.context.close();holder=null;
 }
 // An old persisted viewport can refer to bars no longer available from the
 // bounded exchange snapshot. Do not show future OHLCV or trap the user there.
 {
  const h=await pageFor();holder=h;
  const historicalBeforeData=raw[0].T-1;
  await h.page.evaluate(time=>localStorage.setItem('veto-charts-workspace-v10',JSON.stringify({
   symbol:'BTC',interval:'4h',views:{'BTC:4h':{
    mode:'intelligence',layers:['levels','trendlines','structure'],selectedId:null,
    viewport:{count:40,endTime:time}
   }}
  })),historicalBeforeData);
  await h.page.reload({waitUntil:'domcontentloaded'});
  await check('out-of-range historical viewport abstains and Reset recovers chart',async()=>{
   // Wait for the exchange fixture to load; the initial "loading" placeholder
   // shares the same container but must not be mistaken for the final state.
   await h.page.getByText('Дата раньше доступных свечей',{exact:true}).waitFor();
   assert.match(await h.page.locator('.v10-feed-empty').innerText(),/Дата раньше доступных свечей/);
   assert.equal(await h.page.locator('.v10-chart').count(),0);
   assert.equal(await h.page.locator('.v10-ohlcv').innerText(),'OHLCV');
   const reset=h.page.getByRole('button',{name:'Сбросить положение',exact:true});
   assert.equal(await reset.isEnabled(),true);
   await reset.click();
   await h.page.locator('.v10-chart').waitFor();
   assert.equal(+(await h.page.locator('.v10-chart').getAttribute('data-end')),raw.at(-2).T);
  });
  await h.context.close();holder=null;
 }
 // Browser-local drawings must remain operable when older anchor candles
 // fall out of the bounded provider response. Try the actual 390px UI.
 {
  const h=await pageFor(390,844,'ready',true);holder=h;
  const older=raw[0].T-14_400_000*2;
  const recent=raw[120].T;
  const drawings=[
   {id:'old-level',origin:'USER',symbol:'BTC',interval:'4h',kind:'horizontal',points:[{time:older,price:+raw[120].c}]},
   {id:'old-trend',origin:'USER',symbol:'BTC',interval:'4h',kind:'trendline',points:[{time:older,price:+raw[119].c},{time:recent,price:+raw[120].c}]},
  ];
  await h.page.evaluate(items=>localStorage.setItem('veto-charts-user-drawings-v10',JSON.stringify(items)),drawings);
  await h.page.reload({waitUntil:'domcontentloaded'});
  await check('mobile user drawing recovery preserves old horizontal level and manages hidden trendline',async()=>{
   await h.page.locator('.v10-chart').waitFor();
   assert.equal(await h.page.locator('[data-drawing-id="old-level"]').count(),1,
    'price level must survive after its source candle expires');
   assert.equal(await h.page.locator('[data-drawing-id="old-trend"]').count(),0,
    'trendline must not invent coordinates for missing anchor');
   assert.match(await h.page.locator('.v10-hidden-drawings-note').innerText(),/1 трендовых вне истории/);
   await h.page.locator('.v10-user-drawings-menu summary').click();
   assert.equal(await h.page.locator('[data-drawing-row]').count(),2);
   assert.equal(await h.page.locator('[data-drawing-row="old-trend"]').getAttribute('data-missing-anchor'),'true');
   const bounds=await h.page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(bounds.scroll<=bounds.width+1,'drawings dropdown must stay inside phone screen: '+JSON.stringify(bounds));
   await h.page.getByRole('button',{name:'Редактировать old-trend'}).click();
   assert.equal(await h.page.locator('.v10-user-drawings-menu').getAttribute('open'),null);
   assert.ok(await h.page.locator('.v10-drawing-editor').isVisible());
   await h.page.locator('.v10-user-drawings-menu summary').click();
   await h.page.getByRole('button',{name:'Удалить old-trend'}).click();
   assert.equal(await h.page.locator('[data-drawing-row="old-trend"]').count(),0);
   assert.equal(await h.page.locator('[data-drawing-id="old-level"]').count(),1);
   await h.page.waitForFunction(() => {
    const value=JSON.parse(localStorage.getItem('veto-charts-user-drawings-v10')||'[]');
    return value.length===1 && value[0].id==='old-level';
   });
   const stored=JSON.parse(await h.page.evaluate(()=>localStorage.getItem('veto-charts-user-drawings-v10')));
   assert.deepEqual(stored.map(d=>d.id),['old-level']);
  });
  await h.context.close();holder=null;
 }
 // Duplicate IDs and excessive drawings per market must not silently
 // replace the archive after hydration.
 {
  const h=await pageFor();holder=h;
  const old={id:'same-id',origin:'USER',symbol:'BTC',interval:'4h',
    kind:'horizontal',points:[{time:raw[50].T,price:+raw[50].c}]};
  const duplicate=JSON.stringify([old,old]);
  await h.page.evaluate(data=>localStorage.setItem('veto-charts-user-drawings-v10',data),duplicate);
  await h.page.reload({waitUntil:'domcontentloaded'});
  await check('duplicate stored drawing IDs preserve raw archive and block unsafe editor',async()=>{
   await h.page.locator('.v10-chart').waitFor();await pause(120);
   assert.equal(await h.page.evaluate(()=>localStorage.getItem('veto-charts-user-drawings-v10')),duplicate);
   assert.equal(await h.page.getByRole('button',{name:'Ручная трендовая',exact:true}).isEnabled(),false);
  });
  await h.context.close();holder=null;
 }
 // A future schema or corrupt observation must never be filtered away and
 // overwritten when Market Memory creates its next local snapshot.
 {
  const h=await pageFor();holder=h;
  const original='[{"id":"future-format","note":"LOCAL_ONLY","symbol":"BTC","interval":"4h","capturedAt":1,"lastClosedAt":2}]';
  await h.page.evaluate(v=>localStorage.setItem('veto-charts-local-observations-v1',v),original);
  await h.page.reload({waitUntil:'domcontentloaded'});
  await h.page.locator('.v10-chart').waitFor();
  await openResearchSpace(h.page,'Market Memory');
  await check('incompatible Market Memory archive is preserved and editing fails closed',async()=>{
   assert.equal(await h.page.getByRole('button',{name:'Сохранить наблюдение',exact:true}).isEnabled(),false);
   assert.match(await h.page.getByRole('alert').innerText(),/несовместимые записи/);
   const backupDownload=h.page.waitForEvent('download');
   await h.page.getByRole('button',{name:'Скачать исходный архив',exact:true}).click();
   const backup=await backupDownload;
   assert.equal(fs.readFileSync(await backup.path(),'utf8'),original,
     'browser recovery must export the original unfiltered source bytes');
   assert.equal(await h.page.evaluate(()=>localStorage.getItem('veto-charts-local-observations-v1')),original);
  });
  await h.context.close();holder=null;
 }
 {
  const h=await pageFor();holder=h;
  await openResearchSpace(h.page,'Market Memory');
  await check('valid local observation records real save time and survives reload',async()=>{
   await h.page.getByRole('button',{name:'Сохранить наблюдение',exact:true}).click();
   const original=await h.page.evaluate(()=>localStorage.getItem('veto-charts-local-observations-v1'));
   const data=JSON.parse(original);
   assert.equal(data.length,1);
   assert.equal(data[0].symbol,'BTC');
   assert.ok(data[0].capturedAt>=data[0].lastClosedAt);
   assert.equal(data[0].note,'LOCAL_ONLY');
   await h.page.reload({waitUntil:'domcontentloaded'});
   await h.page.locator('.v10-chart').waitFor();
   await openResearchSpace(h.page,'Market Memory');
   assert.equal(await h.page.evaluate(()=>localStorage.getItem('veto-charts-local-observations-v1')),original);
   assert.match(await h.page.locator('.v10-memory').innerText(),/Сохранено:/);
  });
  await h.context.close();holder=null;
 }
 // Duplicate IDs are not a valid Watch archive; never double-count events.
 {
  const h=await pageFor();holder=h;
  const now=capturedAt;
  const anchor=raw.at(-2).T;
  const valid={
    id:'duplicate-watch',symbol:'BTC',interval:'4h',levelKind:'resistance',
    threshold:Number(raw.at(-2).c),confirmationBars:2,
    createdAt:now,anchorCloseTime:anchor,lastEvaluatedAt:anchor,
    consecutiveCloses:0,confirmingBars:[],status:'WATCHING',
    confirmedAt:null,source:'LOCAL_ONLY',
  };
  const original=JSON.stringify([valid,{...valid}]);
  await h.page.evaluate(v=>localStorage.setItem('veto-charts-scenario-watches-v1',v),original);
  await h.page.reload({waitUntil:'domcontentloaded'});
  await h.page.locator('.v10-chart').waitFor();
  await h.page.getByRole('tab',{name:'Сценарии',exact:true}).click();
  await check('duplicate Scenario Watch IDs fail closed without destroying original archive',async()=>{
   assert.equal(await h.page.getByRole('button',{name:'Начать наблюдение',exact:true}).isEnabled(),false);
   assert.equal(await h.page.evaluate(()=>localStorage.getItem('veto-charts-scenario-watches-v1')),original);
   const download=h.page.waitForEvent('download');
   await h.page.getByRole('button',{name:'Скачать исходные наблюдения',exact:true}).click();
   assert.equal(fs.readFileSync(await (await download).path(),'utf8'),original);
  });
  await h.context.close();holder=null;
 }
 assert.deepEqual(errors,[]);results.push({name:'no browser runtime errors',status:'PASS'});
} catch(e){if(holder)await holder.page.screenshot({path:path.join(out,'qa-failure.png'),fullPage:true});process.exitCode=1;console.error(e.stack);}
finally{fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify({target:'built React/Nitro /veto-charts',source:'recorded real Hyperliquid BTC/4h fixture, clock pinned to capture; no product fallback',capturedAt,android:'Chromium Android emulation, not physical hardware',results,errors},null,2));await browser.close();server.kill();}
