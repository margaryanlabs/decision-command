import assert from "node:assert/strict";

/** Real Chromium interactions on the exact locally built review bundle.
 * Existing workstation harness provides controlled closed OHLCV and a
 * separate real-market transport; no account, trade, or production writes. */
export async function runFinalRecoveryQA({open,output,fixtureReceipt,fixtureOnly=false}){
 const profiles=[["cover",320,700],["mobile360",360,800],["mobile375",375,812],["mobile390",390,844],["mobile393",393,852],["mobile414",414,896],["mobile430",430,932],["tablet600",600,960],["tablet700",700,1000],["foldOpen",820,700],["foldLandscape",844,390],["desktop1024",1024,768],["desktop1280",1280,800],["desktop1440",1440,900],["desktop1920",1920,1080],["desktop2560",2560,1440]];
 const query="?professional=1&lang=en";
 const rootSelector='[data-vcd-review="true"]';
 const plotSelector='.vcd-workspace-primary svg[data-vcd-plot="true"]';
 const record=async(name,fn,metadata={})=>{
  try{const evidence=await fn();const row={name,status:"PASS",...metadata,...evidence};fixtureReceipt.push(row);console.log("FINAL_QA "+JSON.stringify(row));}
  catch(error){const row={name,status:"FAIL",...metadata,error:String(error)};fixtureReceipt.push(row);console.error("FINAL_QA "+JSON.stringify(row));}
 };
 const safeCapture=async(page,name)=>{await page.screenshot({path:output+name+".png"});};
 const rootOf=page=>page.locator(rootSelector).first();
 const plotOf=page=>page.locator(plotSelector).first();
 const appearance=async page=>{
  const settings=page.locator('[data-vcd-tools="true"].is-expanded');
  if(!await settings.count())await page.locator('button[aria-controls="v16-advanced-controls"]:visible').first().click();
  await settings.locator('[data-vcd-settings-tab="appearance"]').click();
  const panel=settings.locator('[data-vcd-settings-page="appearance"]');
  await panel.waitFor({state:"visible"});return panel;
 };
 const closeSettings=async page=>page.locator('[data-vcd-tools="true"].is-expanded .vcd-tools-heading').getByRole("button",{name:/Close settings|Закрыть настройки/}).click();
 const ready=async(page)=>{await rootOf(page).waitFor({state:"visible"});await plotOf(page).waitFor({state:"visible"});await page.locator('[data-v137-source="READY"]').first().waitFor({state:"attached"});};
 const state=async(plot)=>plot.evaluate(node=>({bars:Number(node.getAttribute("data-bars")),end:Number(node.getAttribute("data-end")),low:Number(node.getAttribute("data-vcd-price-low")),high:Number(node.getAttribute("data-vcd-price-high")),scale:node.getAttribute("data-vcd-price-scale")}));
 const drag=async(page,plot,dx,dy)=>{await plot.scrollIntoViewIfNeeded();const b=await plot.boundingBox();assert.ok(b);const x=b.x+b.width*.48,y=b.y+b.height*.43;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:10});await page.mouse.up();};
 // Targeted interaction journey first, so an early visual-matrix failure
 // cannot conceal a functional gesture regression.
 let desktop;
 try{
  desktop=await open(1440,900,false,true,null,query);
  const {page,errors}=desktop;await ready(page);
  const plot=plotOf(page);
  const reset=()=>page.getByRole("button",{name:"Reset viewport",exact:true}).first().click();
  await record("vertical free pan and AutoScale",async()=>{
   await reset();const before=await state(plot);await drag(page,plot,0,48);
   await page.waitForFunction(sel=>document.querySelector(sel)?.getAttribute("data-vcd-price-scale")==="manual",plotSelector);
   const after=await state(plot);assert.equal(after.bars,before.bars);assert.equal(after.end,before.end);assert.ok(after.low!==before.low&&after.high!==before.high);
   await reset();assert.equal((await state(plot)).scale,"auto");return {before,after};
  },{source:"fixture",physicalDevice:false});
  await record("horizontal free pan",async()=>{
   await reset();const before=await state(plot);await drag(page,plot,75,0);
   await page.waitForFunction(({selector,end})=>Number(document.querySelector(selector)?.getAttribute("data-end"))!==end,{selector:plotSelector,end:before.end});
   const after=await state(plot);assert.ok(after.end<before.end);assert.equal(after.scale,"auto");await reset();return {before,after};
  },{source:"fixture",physicalDevice:false});
  await record("QRE-005 price-axis horizontal drift preserves AutoScale",async()=>{
   await reset();await plot.scrollIntoViewIfNeeded();
   const before=await state(plot);assert.equal(before.scale,"auto");
   const axis=await plot.evaluate(node=>{
    const vb=node.viewBox.baseVal,matrix=node.getScreenCTM();
    const left=Number(node.getAttribute("data-vcd-price-axis-start"));
    const top=Number(node.getAttribute("data-vcd-price-axis-top"));
    const bottom=Number(node.getAttribute("data-vcd-price-axis-bottom"));
    if(!matrix||!(left<vb.width&&bottom>top))throw new Error("Price-axis geometry unavailable");
    const p=node.createSVGPoint();
    const point=(x,y)=>{p.x=x;p.y=y;const s=p.matrixTransform(matrix);return {x:s.x,y:s.y};};
    const y=top+(bottom-top)*.45;
    return {start:point(left+(vb.width-left)*.2,y),end:point(left+(vb.width-left)*.8,y),vertical:point(left+(vb.width-left)*.2,y-32)};
   });
   assert.ok(axis.end.x-axis.start.x>6);
   await safeCapture(page,"qre005-candidate-axis-before");
   await page.mouse.move(axis.start.x,axis.start.y);
   await page.mouse.down();await page.mouse.move(axis.end.x,axis.end.y,{steps:10});await page.mouse.up();
   assert.deepEqual(await state(plot),before,"horizontal price-axis gesture must not detach AutoScale");
   await safeCapture(page,"qre005-candidate-axis-after-horizontal");
   await page.mouse.move(axis.start.x,axis.start.y);
   await page.mouse.down();await page.mouse.move(axis.vertical.x,axis.vertical.y,{steps:10});await page.mouse.up();
   await page.waitForFunction(sel=>document.querySelector(sel)?.getAttribute("data-vcd-price-scale")==="manual",plotSelector);
   assert.equal((await state(plot)).end,before.end);
   await reset();assert.equal((await state(plot)).scale,"auto");
   return {before,afterReset:await state(plot),captureScope:"candidate fixture before/after gesture; not original owner video"};
  },{source:"fixture",physicalDevice:false});
  await record("highlight modes preserve observed candles",async()=>{
   await reset();const before=await state(plot);
   assert.equal(await plot.getAttribute("data-vcd-perf-highlight"),"smart","new browser defaults to Smart");
   assert.equal(await page.locator(".v10-canvas-foot [data-vcd-highlight-mode],.v10-canvas-foot [data-vcd-reveal-action]").count(),0);
   const panel=await appearance(page);const control=panel.locator("[data-vcd-highlight-settings]");
   for(const mode of ["off","subtle","smart","pro","off"]){
    const choice=control.locator('[data-vcd-highlight-choice="'+mode+'"]');await choice.click();assert.equal(await choice.getAttribute("aria-pressed"),"true");
    await page.waitForFunction(({selector,mode})=>document.querySelector(selector)?.getAttribute("data-vcd-perf-highlight")===mode,{selector:plotSelector,mode});
    const after=await state(plot);assert.equal(after.bars,before.bars);assert.equal(after.end,before.end);
   }
   await closeSettings(page);await page.reload({waitUntil:"load"});await ready(page);
   assert.equal(await plot.getAttribute("data-vcd-perf-highlight"),"off","explicit Off survives reload");
   const again=await appearance(page);await again.locator('[data-vcd-highlight-choice="smart"]').click();await closeSettings(page);
   return {modes:["off","subtle","smart","pro"],default:"smart",explicitOffPersisted:true};
  },{source:"fixture",physicalDevice:false});
  await record("Clean Smart Pro and market search",async()=>{
   const trigger=page.locator("[data-v60-mode-trigger]:visible").first();for(const mode of ["clean","smart","pro"]){
    if(await trigger.count()){await trigger.click();await page.locator('[data-v60-option="'+mode+'"]').click();assert.equal(await trigger.getAttribute("data-v60-active-mode"),mode);}
    else{const button=page.locator('[data-vcp-mode="'+mode+'"]:visible').first();await button.click();assert.equal(await button.getAttribute("aria-pressed"),"true");}
   }
   await page.locator(".v43-market-picker>summary").first().click();
   const picker=page.locator(".v43-market-picker[open] .v43-market-popover");await picker.waitFor({state:"visible"});await picker.getByRole("textbox").first().fill("ETH");
   await picker.locator('[data-market-coin="ETH"]:not(:disabled)').waitFor({state:"visible"});
   await page.keyboard.press("Escape");await picker.waitFor({state:"hidden"});
   return {search:"ETH",modes:["clean","smart","pro"]};
  },{source:"fixture",physicalDevice:false});
  await record("Multi-Chart 1/2/4 and secondary plot",async()=>{
   const control=page.locator("[data-vcd-layout-selector]").first();
   try{
   for(const count of [2,4]){await control.selectOption(String(count));await page.waitForFunction(n=>document.querySelectorAll('[data-vcd-secondary-renderer="svg"]').length===n-1,count);assert.equal(await page.locator('[data-chart-comparison-pane]').count(),count-1);}
   const secondary=page.locator('[data-chart-comparison-pane][data-vcd-pane-index="1"]');
   await secondary.locator('[data-vcd-pane-drawing-manager]').click();
   const manager=secondary.locator('[data-vcd-pane-drawings]');
   await manager.waitFor({state:"visible"});
   await page.waitForFunction(()=>document.querySelector('[data-chart-comparison-pane][data-vcd-pane-index="1"] [data-vcd-pane-drawings]')?.open===true).catch(error=>{throw new Error("Secondary drawing manager did not open after activation: "+String(error));});
   assert.equal(await secondary.getAttribute("data-vcd-pane-active"),"true");
   await page.locator('.vcd-workspace-tabs button').first().click();
   await manager.waitFor({state:"detached"});
   return {layouts:[1,2,4,1],secondaryDrawingManager:true};
   }finally{
    await control.selectOption("1");
    await page.waitForFunction(()=>document.querySelectorAll('[data-chart-comparison-pane]').length===0);
    await reset();
   }
  },{source:"fixture",physicalDevice:false});
  await record("AutoAnalysis context and single selected candle readout",async()=>{
   const plot=plotOf(page);await reset();
   const menu=page.locator(".vcd-workspace-primary .vcd-autoanalysis-menu").first();
   await menu.locator("summary").click();
   const reveal=menu.locator("[data-vcd-reveal-action]");
   await reveal.waitFor({state:"visible"});
   if(await reveal.isEnabled()){
    await reveal.click();await page.waitForFunction(sel=>document.querySelector(sel)?.getAttribute("data-vcd-analysis-reveal")==="active",plotSelector);
    await page.waitForFunction(sel=>!document.querySelector(sel)?.hasAttribute("data-vcd-analysis-reveal"),plotSelector);
   }else{await page.keyboard.press("Escape");}
   assert.equal(await menu.getAttribute("open"),null);
   await plot.focus();await plot.press("Shift+ArrowLeft");
   const ribbon=page.locator(".vcd-workspace-primary .vcd-plot-context [data-v21-candle-ribbon]");
   await ribbon.waitFor({state:"visible"});
   assert.equal(await page.locator(".vcd-workspace-primary [data-v21-candle-ribbon]").count(),1);
   assert.equal(await page.locator(".vcd-workspace-primary .vcd-ohlcv").isVisible(),false);
   await ribbon.getByRole("button",{name:"Inspect",exact:true}).click();
   await page.locator(".vcd-workspace-primary [data-v20-candle-inspector]").waitFor({state:"visible"});
   assert.equal(await ribbon.locator(".v21-ribbon-metrics").count(),0);
   await ribbon.getByRole("button",{name:"Unpin candle",exact:true}).click();
   await ribbon.waitFor({state:"detached"});
   assert.equal(await page.locator(".vcd-workspace-primary [data-v20-candle-inspector]").count(),0);
   assert.equal(await page.locator(".vcd-workspace-primary .vcd-ohlcv").isVisible(),true);
   return {singleReadout:true,inspectorClosed:true,revealMenu:"tested"};
  },{source:"fixture",physicalDevice:false});
  await record("desktop unhandled runtime errors",async()=>{assert.deepEqual(errors,[]);return {pageErrors:errors};},{source:"fixture",physicalDevice:false});
 }catch(error){await record("desktop startup",()=>{throw error;},{source:"fixture",physicalDevice:false});}finally{await desktop?.context.close();}
 // Chromium CDP supplies real browser touch events, not fabricated DOM pointer
 // events. This is emulation only, never a physical Fold receipt.
 let mobile;
 try{
  mobile=await open(390,844,true,true,null,query);
  const {page}=mobile;await ready(page);const plot=plotOf(page);
  await record("independent vertical touch pinch",async()=>{
   await page.getByRole("button",{name:"Reset viewport",exact:true}).first().click();await plot.scrollIntoViewIfNeeded();const b=await plot.boundingBox();assert.ok(b);
   const before=await state(plot);const c=await mobile.context.newCDPSession(page);
   const x=b.x+b.width*.48,y=b.y+b.height*.43;
   const send=(type,points)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:points});
   try{await send("touchStart",[{x,y:y-28,id:1},{x,y:y+28,id:2}]);await send("touchMove",[{x,y:y-56,id:1},{x,y:y+56,id:2}]);await page.waitForFunction(sel=>document.querySelector(sel)?.getAttribute("data-vcd-price-scale")==="manual",plotSelector);await send("touchEnd",[]);}finally{await c.detach();}
   const after=await state(plot);assert.equal(after.bars,before.bars);assert.equal(after.end,before.end);assert.ok(after.high-after.low<before.high-before.low);return {before,after};
  },{source:"fixture",physicalDevice:false});
 }catch(error){await record("mobile startup",()=>{throw error;},{source:"fixture",physicalDevice:false});}finally{await mobile?.context.close();}
 for(const [device,width,height] of profiles){
  let opened;
  try{
   opened=await open(width,height,width<=900,true,null,query);
   const {page,errors}=opened;
   for(const lang of ["en","ru"]){
    if(lang==="ru"){await page.goto("http://127.0.0.1:4310/veto-charts?professional=1&lang=ru",{waitUntil:"load"});}
    for(const theme of ["dark","light"]){
     await record("responsive theme/language",async()=>{
      await ready(page);const root=rootOf(page);
      if(await root.getAttribute("data-theme")!==theme){
       const panel=await appearance(page);
       await panel.getByRole("group",{name:lang==="ru"?"Тема":"Theme",exact:true}).getByRole("button",{name:theme==="dark"?(lang==="ru"?"Тёмная":"Dark"):(lang==="ru"?"Светлая":"Light"),exact:true}).click();
       await closeSettings(page);
       await page.waitForFunction(({selector,theme})=>document.querySelector(selector)?.getAttribute("data-theme")===theme,{selector:rootSelector,theme});
      }
      const geometry=await plotOf(page).evaluate(node=>({innerWidth,scrollWidth:document.documentElement.scrollWidth,plotWidth:node.getBoundingClientRect().width,bars:Number(node.getAttribute("data-bars")),bullColor:getComputedStyle(node).getPropertyValue("--v19-ink-bull").trim().toUpperCase()}));
      assert.ok(geometry.scrollWidth<=geometry.innerWidth+1,JSON.stringify(geometry));assert.ok(geometry.plotWidth>=Math.min(240,width*.65));assert.ok(geometry.bars>0);assert.equal(geometry.bullColor,theme==="dark"?"#00B894":"#08765C");
      assert.equal(await page.locator(".v10-canvas-foot [data-vcd-highlight-mode],.v10-canvas-foot [data-vcd-reveal-action]").count(),0);
      const panel=await appearance(page);const control=panel.locator("[data-vcd-highlight-settings] [role=group]");assert.equal(await control.getAttribute("aria-label"),lang==="ru"?"Интенсивность подсветки":"Highlight intensity");
      assert.equal(await control.locator("button").count(),4);await closeSettings(page);
      assert.deepEqual(errors,[]);
      if(["cover","foldOpen","desktop1440"].includes(device))await safeCapture(page,device+"-"+lang+"-"+theme);
      return geometry;
     },{device,width,height,lang,theme,source:"fixture",physicalDevice:false});
    }
   }
  }catch(error){await record("responsive startup",()=>{throw error;},{device,width,height,source:"fixture",physicalDevice:false});}
  finally{await opened?.context.close();}
 }
 // Verify the actual extended research journey separately from the normal matrix.
 if(fixtureOnly)for(const [device,width,height] of [["cover",320,700],["foldOpen",820,700],["desktop1440",1440,900]]){
  let opened;
  try{
   opened=await open(width,height,width<=900,true,null,query);
   const {page,errors}=opened;
   await record("QRE extended 8H drawing journey",async()=>{
    await ready(page);
    const menu=page.locator(".vcp-timeframe-menu").first();
    await menu.locator("summary").click();
    await menu.locator('[data-vcp-research-timeframe="8h"]').click();
    const research=page.locator('[data-vcp-extended-research="8h"]');
    await research.waitFor({state:"visible"});
    await research.locator('[data-vcp-extended-state="ready"]').waitFor({timeout:25000});
    assert.equal(await research.getAttribute("data-research-trade-authorized"),"false");
    assert.equal(await page.locator("[data-v18-market]:visible").count(),1);
    assert.equal(await page.locator("[data-vcp-timeframes]:visible").count(),1);
    assert.equal(await research.locator('[data-vcp-timeframe="8h"]').getAttribute("aria-pressed"),"true");
    const plot=research.locator('svg[data-bars][data-end]').first();
    await plot.waitFor({state:"visible"});
    assert.equal((Number(await plot.getAttribute("data-end"))+1)%28800000,0);
    await research.locator('[data-vcd-research-section="intelligence"]').click();
    const panel=research.locator('[data-vcd-extended-panel="intelligence"]');
    await panel.waitFor({state:"visible"});
    await panel.getByRole("button",{name:"Close panel",exact:true}).click();
    await panel.waitFor({state:"hidden"});
    await research.locator('[data-vcp-research-settings]').click();
    const settings=research.locator('[data-vcp-research-settings-dialog]');
    await settings.waitFor({state:"visible"});
    await settings.locator('[data-vcp-research-drawings] summary').click();
    await settings.locator('[data-vcp-research-drawings] select').selectOption("horizontal");
    await settings.waitFor({state:"hidden"});
    await plot.scrollIntoViewIfNeeded();
    const point=await plot.evaluate(node=>{
     const p=node.createSVGPoint(),m=node.getScreenCTM();
     p.x=Number(node.getAttribute("data-vcd-price-axis-start"))*.45;
     p.y=(Number(node.getAttribute("data-vcd-price-axis-top"))+Number(node.getAttribute("data-vcd-price-axis-bottom")))/2;
     const q=p.matrixTransform(m);return {x:q.x,y:q.y};
    });
    await page.mouse.click(point.x,point.y);
    await research.locator('[data-manual-line="horizontal"]').first().waitFor({state:"attached"});
    const drawingKey="veto-chart-research-drawings-v1:HYPE:8h";
    const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??"[]"),drawingKey);
    assert.equal(saved.length,1);assert.equal(saved[0].interval,"8h");assert.equal(saved[0].symbol,"HYPE");
    await research.locator('[data-vcp-research-settings]').click();
    await settings.waitFor({state:"visible"});
    const drawings=settings.locator('[data-vcp-research-drawings]');
    if(!await drawings.evaluate(node=>node.open))await drawings.locator("summary").click();
    await drawings.getByRole("button",{name:"Undo",exact:true}).click();
    assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??"[]").length,drawingKey),0);
    await drawings.getByRole("button",{name:"Redo",exact:true}).click();
    assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??"[]"),drawingKey),saved);
    await page.keyboard.press("Escape");await settings.waitFor({state:"hidden"});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await safeCapture(page,"qre008-"+device+"-8h");
    const researchMenu=research.locator(".vcp-timeframe-menu");
    await researchMenu.locator("summary").click();
    await researchMenu.locator('[data-vcp-timeframe-option="4h"]').click();
    await ready(page);
    assert.equal(await page.locator('[data-vcp-extended-research]').count(),0);
    assert.deepEqual(errors,[]);
    return {intervals:["4h","8h","4h"],drawingUndoRedo:true,oneHeader:true};
   },{device,width,height,source:"fixture",physicalDevice:false});
  }catch(error){await record("QRE extended 8H startup",()=>{throw error;},{device,width,height,source:"fixture",physicalDevice:false});}
  finally{await opened?.context.close();}
 }
 // Diagnostic timings are fixture rAF measurements, never physical-device FPS.
 if(fixtureOnly)for(const layout of [1,4]){
  let opened;
  try{
   opened=await open(820,700,true,true,null,query+"&perf=1&renderer=batch");
   const {page,errors,context}=opened;
   await record("QRE frame cadence",async()=>{
    await ready(page);
    const panel=await appearance(page);
    await panel.locator('[data-vcd-highlight-choice="off"]').click();
    await closeSettings(page);
    const control=page.locator("[data-vcd-layout-selector]").first();
    await control.selectOption(String(layout));
    await page.waitForFunction(n=>document.querySelectorAll('[data-vcd-secondary-renderer="svg"]').length===n-1,layout);
    const plot=plotOf(page),hud=page.locator('[data-v79-perf-hud="true"]');
    await hud.waitFor({state:"visible"});
    await page.waitForFunction(sel=>{const node=document.querySelector(sel);return !!node?.getAttribute("data-vcd-perf-scope")&&node.getAttribute("data-vcd-perf-highlight")==="off";},plotSelector);
    const reset=()=>page.getByRole("button",{name:"Reset viewport",exact:true}).first().click();
    const c=await context.newCDPSession(page);
    const send=(type,points)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:points});
    let baseline=null;
    try{
     for(let i=0;i<5;i++){
      await reset();
      await plot.scrollIntoViewIfNeeded();
      // Avoid the fixed diagnostic overlay, price axis and volume strip.
      const route=await plot.evaluate(node=>{
       const m=node.getScreenCTM(),right=Number(node.getAttribute("data-vcd-price-axis-start")),top=Number(node.getAttribute("data-vcd-price-axis-top")),bottom=Number(node.getAttribute("data-vcd-price-axis-bottom"));
       const pt=node.createSVGPoint();
       const at=(x,y)=>{pt.x=x;pt.y=y;const p=pt.matrixTransform(m);return {x:p.x,y:p.y};};
       for(const yf of [.55,.35,.7])for(const xf of [.12,.22,.32]){
        const from=at(right*xf,top+(bottom-top)*yf),to=at(right*(xf+.22),top+(bottom-top)*yf);
        if(to.x-from.x<25)continue;
        if([0,.25,.5,.75,1].every(t=>node.contains(document.elementFromPoint(from.x+(to.x-from.x)*t,from.y))))return {from,to};
       }
       throw Error("No unobstructed diagnostic gesture path");
      });
      const identity=await plot.evaluate(node=>["data-vcd-perf-scope","data-vcd-perf-snapshot","data-vcd-perf-history","data-vcd-perf-interval","data-vcd-perf-scale","data-v19-chart-theme","data-bars","data-end","viewBox"].map(k=>node.getAttribute(k)));
      if(baseline===null)baseline=identity;else assert.deepEqual(identity,baseline,"Diagnostic cohort changed");
      await send("touchStart",[{...route.from,id:1}]);
      try{
       for(let step=1;step<=16;step++){
        await send("touchMove",[{x:route.from.x+(route.to.x-route.from.x)*step/16,y:route.from.y,id:1}]);
        await page.waitForTimeout(35); // intentional input cadence; not an idle FPS test
       }
      }finally{await send("touchEnd",[]);}
      await page.waitForFunction(n=>Number(document.querySelector('[data-v79-perf-hud]')?.getAttribute("data-v80-gesture-samples"))===n,i+1,{timeout:10000});
     }
    }finally{await c.detach();}
    const measurement=JSON.parse(await hud.getAttribute("data-vcd-perf-session")??"null");
    assert.equal(measurement.gestures,5);
    assert.ok(measurement.frameCount>=20&&measurement.touchSamples>=5);
    for(const key of ["medianFps","medianP95FrameMs","worstP95FrameMs","medianP95InputToRafMs","longFramePct"])assert.ok(Number.isFinite(measurement[key])&&measurement[key]>=0,key);
    assert.ok(measurement.medianFps>0&&measurement.longFramePct<=100);
    assert.deepEqual(errors,[]);
    await safeCapture(page,"qre-perf-fold-"+layout);
    return {layout,measurement,renderer:"batch",highlight:"off",scope:"headless Chromium rAF and input-to-next-rAF; not GPU FPS or touch-to-photon",performanceAcceptance:"MEASURED_NOT_GRADED"};
   },{device:"foldOpen",width:820,height:700,layout,source:"fixture",physicalDevice:false});
  }catch(error){await record("QRE frame cadence startup",()=>{throw error;},{layout,source:"fixture",physicalDevice:false});}
  finally{await opened?.context.close();}
 }
 // Offline fixture mode never claims real-source acceptance.
 if(fixtureOnly){console.log("FINAL_QA_REAL_SOURCE_NOT_RUN offline_fixture_only");return;}
 // Separate read-only real-source smoke; network failure is explicit.
 let real;
 try{
  real=await open(1440,900,false,false,null,query);await ready(real.page);
  await record("real market startup",async()=>{const visible=await state(plotOf(real.page));assert.ok(visible.end>0&&visible.bars>0);assert.deepEqual(real.errors,[]);return visible;},{source:"Hyperliquid REST",physicalDevice:false});
 }catch(error){await record("real market startup",()=>{throw error;},{source:"Hyperliquid REST",physicalDevice:false});}finally{await real?.context.close();}
}
