import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {chromium} from "playwright";

const before=process.env.VETO_DESIGN_BEFORE ?? "https://1ccb1c61.veto-chart-professional-review.pages.dev/veto-charts?professional=1&lang=en";
const after=process.env.VETO_DESIGN_AFTER;
assert.ok(after,"Set VETO_DESIGN_AFTER to an immutable owner review URL");
const output=new URL("../dist/chart-design-evidence/",import.meta.url).pathname;
await mkdir(output,{recursive:true});
const browser=await chromium.launch(process.env.VETO_BROWSER_EXECUTABLE?{executablePath:process.env.VETO_BROWSER_EXECUTABLE}:{});
const receipts=[];
try{
  for(const [device,width,height] of [["desktop",1440,900],["desktop-wide",1920,1080],["mobile",390,844],["fold-cover",320,700],["fold-open",820,700],["fold-landscape",844,390]]){
    for(const [variant,url] of [["before",before],["after",after]]){
      const context=await browser.newContext({viewport:{width,height},hasTouch:!device.startsWith("desktop"),deviceScaleFactor:1});
      const page=await context.newPage();
      const errors=[];page.on("pageerror",error=>errors.push(String(error)));
      try {
        await page.goto(url,{waitUntil:"domcontentloaded"});
        const plot=page.locator("svg[data-bars][data-end]").first();
        await plot.waitFor({state:"visible",timeout:25000});
        await page.locator('[data-v137-source="READY"]').first().waitFor({state:"attached",timeout:25000});
        await page.waitForTimeout(450);
        const geometry=await page.evaluate(()=>{
          const svg=document.querySelector("svg[data-bars][data-end]");
          const r=svg.getBoundingClientRect();
          return {width:innerWidth,height:innerHeight,visualHeight:visualViewport?.height??innerHeight,plotShare:r.height/(visualViewport?.height??innerHeight),documentWidth:document.documentElement.scrollWidth,plotTop:r.top,plotBottom:r.bottom,plotWidth:r.width,plotHeight:r.height,documentHeight:document.documentElement.scrollHeight};
        });
        await page.screenshot({path:output+device+"-"+variant+".png"});
        assert.equal(geometry.documentWidth,width,device+" "+variant+" overflow");
        if(variant==="after"){
          assert.equal(await page.locator("[data-vcd-review=true]").count(),1);
          assert.equal(await page.locator("[data-vcp-primary-controls]").count(),0);
          assert.equal(await page.locator("[data-vcp-engine-comparison]").count(),0);
          assert.equal(await page.locator(".v18-chart-caption").count(),0);
          assert.equal(await page.locator("[data-vcd-primary-drawing=true]").count(),1);
          assert.equal(await page.locator(".v85-mobile-tools").count(),0);
          assert.equal(await page.locator(".vcd-ohlcv:visible").count(),1);
          if(device==="fold-open")assert.ok(geometry.plotShare>=.55,"Fold plot share below 55%: "+JSON.stringify(geometry));
          await page.waitForTimeout(400);
          const fit=await plot.evaluate(node=>{
            const box=node.getBoundingClientRect();
            const dock=document.querySelector(".vcd-mobile-dock");
            const dockTop=dock&&getComputedStyle(dock).display!=="none"?dock.getBoundingClientRect().top:innerHeight;
            return {top:box.top,bottom:box.bottom,dockTop};
          });
          assert.ok(fit.top>=0&&fit.bottom<=fit.dockTop+1,device+" chart intersects viewport or dock: "+JSON.stringify(fit));
          const stable=await plot.evaluate(node=>{window.__designPlot=node;return {bars:node.getAttribute("data-bars"),end:node.getAttribute("data-end")};});
          if(!device.startsWith("desktop")){
            const dock=page.locator(".vcd-mobile-dock");
            await dock.getByRole("button",{name:"Intelligence",exact:true}).click();
            const intelligence=page.locator('[data-vcd-group="intelligence"]');
            await intelligence.waitFor({state:"visible"});
            for(const size of ["Peek","Full","Half"]){
              await intelligence.getByRole("button",{name:size,exact:true}).click();
              assert.equal(await page.locator("[data-vcd-review]").getAttribute("data-vcd-size"),size.toLowerCase());
              await page.screenshot({path:output+device+"-"+size.toLowerCase()+".png"});
            }
            for(const label of ["Decisions","LIVE","More","Chart"]){
              await dock.getByRole("button",{name:label,exact:true}).click();
              if(label!=="Chart")await page.locator('[data-vcd-group="'+label.toLowerCase()+'"]').waitFor({state:"visible"});
              if(label==="Decisions"){
                await page.locator('[data-decision-cockpit] .vdc-body').waitFor({state:"visible"});
                await page.locator('[data-vcd-embedded] .v137-chart-hud-panel').waitFor({state:"visible"});
                assert.equal(await page.locator('[data-v138-risk-budget]').first().getAttribute("open"),"");
                await page.screenshot({path:output+device+"-decisions.png"});
              }
            }
          } else {
            const rail=page.locator(".vcd-drawing-rail");
            await rail.waitFor({state:"visible"});
            assert.ok(await rail.evaluate(node=>getComputedStyle(node).flexDirection==="column"),"Desktop drawing rail must be vertical");
            const divider=page.locator(".vcp-dock-divider");
            await divider.waitFor({state:"visible"});
            const original=Number(await divider.getAttribute("aria-valuenow"));
            await divider.focus();await page.keyboard.press("ArrowLeft");
            assert.notEqual(Number(await divider.getAttribute("aria-valuenow")),original,"Lens width did not respond");
            await page.keyboard.press("ArrowRight");
            await page.screenshot({path:output+device+"-lens.png"});
            const decisions=page.locator('[data-vcd-group="decisions"]');
            await decisions.getByRole("button",{name:"Decisions",exact:true}).click();
            await decisions.locator(".vcd-group-body").waitFor({state:"visible"});
            await decisions.getByRole("button",{name:"Decisions",exact:true}).click();
          }
          assert.ok(await plot.evaluate(node=>node===window.__designPlot),"chart remounted");
          assert.equal(await plot.getAttribute("data-bars"),stable.bars,"viewport count changed");
          // Current close may naturally advance while live. No assertion that freezes market time.
          assert.deepEqual(errors,[]);
        }
        receipts.push({device,variant,geometry,errors});
      }finally{await context.close()}
    }
  }
}finally{
  await writeFile(output+"receipts.json",JSON.stringify(receipts,null,2));
  await browser.close();
}
