import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const target=process.env.VETO_DESIGN_AFTER;
assert.ok(target,"Set VETO_DESIGN_AFTER to an immutable preview URL");
const url=new URL(target);url.searchParams.set("lang","en");
const engine=process.env.VETO_BROWSER_ENGINE??"chromium";
assert.ok(["chromium","webkit"].includes(engine));
const browser=await (engine==="webkit"?webkit:chromium).launch();
const output=new URL("../dist/chart-commercial-journey/",import.meta.url);
await mkdir(output,{recursive:true});
const receipts=[];
const profiles=[["cover",320,700],["fold",820,700],["desktop",1440,900]];
const budgets={asset:[3,15],interval:[2,15],smart:[2,3],intelligence:[1,3],structure:[1,3],evidence:[1,3],decisions:[1,3],scenarios:[1,3],challenge:[1,3],risk:[1,3],watch:[1,3],live:[1,5],replay:[3,5],returnCurrent:[1,5],multiChart:[2,15],workspace:[4,15]};
try{
 for(const [device,width,height] of profiles){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<=900});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  let actions=0,failed=false;
  const root=page.locator('[data-vcd-review="true"]');
  const plot=page.locator("svg[data-bars][data-end]").first();
  const settings=page.locator('[data-vcd-tools="true"]');
  const inspector=page.locator('[data-vcd-inspector="true"]');
  const decisions=page.locator('[data-vcd-group="decisions"]');
  const more=page.locator('[data-vcd-group="more"]');
  const timeline=more.locator("[data-v16-history]");
  const click=async locator=>{actions++;await locator.click();};
  const fill=async(locator,value)=>{actions++;await locator.fill(value);};
  const choose=async(locator,value)=>{actions++;await locator.selectOption(value);};
  const ready=async()=>{await plot.waitFor({state:"visible"});await page.locator('[data-v137-source="READY"]').first().waitFor({state:"attached"});};
  const go=async(name,key)=>click((width<=900?page.locator(".vcd-mobile-dock"):page.locator('[data-vcd-group="'+key+'"]')).getByRole("button",{name,exact:true}));
  const chapter=async(name,key)=>{await click(decisions.getByRole("button",{name,exact:true}));assert.equal(await decisions.locator(".vcd-group-body").getAttribute("data-vcd-decision-chapter"),key);};
  const task=async(id,fn)=>{
   const [maxActions,maxSeconds]=budgets[id];
   if(failed){receipts.push({device,id,status:"BLOCKED_BY_PRIOR_TASK",maxActions,maxSeconds});return;}
   actions=0;const start=performance.now();
   try{await fn();assert.deepEqual(errors,[]);const elapsedMs=Math.round(performance.now()-start);receipts.push({device,id,status:"VERIFIED",actions,elapsedMs,maxActions,maxSeconds,withinBudget:actions<=maxActions&&elapsedMs<=maxSeconds*1000});}
   catch(error){failed=true;receipts.push({device,id,status:"FAILED",actions,elapsedMs:Math.round(performance.now()-start),maxActions,maxSeconds,error:String(error)});await page.screenshot({path:new URL(device+"-"+id+"-failure.png",output).pathname}).catch(()=>{});}
  };
  try{
   await page.goto(url.href,{waitUntil:"domcontentloaded"});await ready();
   await task("asset",async()=>{
    await click(page.locator(".v43-market-picker>summary").first());
    const picker=page.locator(".v43-market-picker[open] .v43-market-popover");
    await fill(picker.getByRole("textbox").first(),"ETH");
    const row=picker.locator('[data-market-coin="ETH"]:not(:disabled)');
    await row.waitFor({state:"visible"});await click(row);
    await picker.waitFor({state:"hidden"});await ready();
   });
   await task("interval",async()=>{
    const menu=page.locator(".vcp-timeframe-menu").first();
    await click(menu.locator("summary"));await click(menu.locator('[data-vcp-timeframe-option="1h"]'));
    assert.equal(await root.getAttribute("data-vcp-active-interval"),"1h");await ready();
   });
   await task("smart",async()=>{
    const direct=page.locator('[data-vcp-mode="smart"]:visible');
    if(await direct.count())await click(direct);else{await click(page.locator('[data-v60-mode-trigger]:visible'));await click(page.locator('[data-v60-option="smart"]:visible'));}
    assert.equal(await root.getAttribute("data-v60-display-mode"),"smart");
   });
   await task("intelligence",async()=>{await go("Intelligence","intelligence");await inspector.waitFor({state:"visible"});});
   await task("structure",async()=>{const tab=inspector.getByRole("tab",{name:"Structure",exact:true});await click(tab);assert.equal(await tab.getAttribute("aria-selected"),"true");});
   await task("evidence",async()=>{const tab=inspector.getByRole("tab",{name:"Evidence",exact:true});await click(tab);assert.equal(await tab.getAttribute("aria-selected"),"true");});
   await task("decisions",async()=>{await go("Decisions","decisions");await decisions.locator(".vcd-group-body").waitFor({state:"visible"});});
   await task("scenarios",async()=>{await chapter("Scenarios","scenarios");await decisions.locator("[data-decision-cockpit]").waitFor({state:"visible"});});
   await task("challenge",async()=>{await chapter("Challenge","challenge");await decisions.locator("[data-vcd-embedded] .v137-chart-hud-panel").waitFor({state:"visible"});});
   await task("risk",async()=>{await chapter("Risk","risk");await decisions.locator("[data-v138-risk-budget]").waitFor({state:"visible"});});
   await task("watch",async()=>{await chapter("Watch","watch");await decisions.locator("[data-v29-watch-setup]").waitFor({state:"visible"});});
   await task("live",async()=>{await go("LIVE","live");await page.locator('[data-vcd-group="live"] .vcd-group-body').waitFor({state:"visible"});});
   await task("replay",async()=>{await go("More","more");await click(timeline.getByRole("button",{name:"Time Machine",exact:true}));await click(timeline.getByRole("button",{name:"Replay",exact:true}));await page.locator("[data-replay-integrity]").waitFor({state:"attached"});});
   await task("returnCurrent",async()=>{await click(timeline.getByRole("button",{name:"Return to current",exact:true}));await page.locator("[data-replay-integrity]").waitFor({state:"detached"});});
   await task("multiChart",async()=>{
    if(width<=900)await click(page.locator(".vcd-mobile-dock").getByRole("button",{name:"Chart",exact:true}));else await go("More","more");
    await choose(page.locator("[data-vcd-layout-selector]:visible"),"2");
    await page.locator('[data-vcd-workspace-grid="2"]').waitFor({state:"visible"});
   });
   await task("workspace",async()=>{
    await go("More","more");await click(more.locator("[data-vcd-workspace-shortcut]"));
    await settings.locator('[data-vcd-workspace-save="saved"]').waitFor({state:"visible"});
    const raw=await page.evaluate(()=>localStorage.getItem("veto-charts-comparison-workspace-v1"));
    assert.equal(JSON.parse(raw).size,2);
    await click(settings.getByRole("button",{name:"Close settings",exact:true}));
    // Reload is one user action; not a cloud sync or named workspace test.
    actions++;await page.reload({waitUntil:"domcontentloaded"});
    await page.locator('[data-vcd-workspace-grid="2"]').waitFor({state:"visible"});
    assert.equal(await page.evaluate(()=>localStorage.getItem("veto-charts-comparison-workspace-v1")),raw);
   });
  }catch(error){receipts.push({device,status:"SETUP_FAILED",error:String(error)});}
  finally{await context.close();}
 }
}finally{
 await browser.close();
 await writeFile(new URL(engine+"-journey.json",output),JSON.stringify({engine,target,expected:profiles.length*Object.keys(budgets).length,completed:receipts.filter(r=>r.status==="VERIFIED").length,measurement:"Scripted UI interactions; fill/select each counted as one action; elapsed includes automation and readiness waits, not user decision time. Watch and Risk are read-only entry checks, not submission or trade.",budgets:"Proposed internal targets, not measured industry benchmarks.",physicalDevice:false,receipts},null,2));
}
if(receipts.filter(r=>r.status==="VERIFIED").length!==profiles.length*Object.keys(budgets).length||receipts.some(r=>r.withinBudget===false))process.exitCode=1;
