import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {chromium} from "playwright";

const before=process.env.VETO_DESIGN_BEFORE ?? "https://b26477ad.veto-chart-professional-review.pages.dev/veto-charts?professional=1&lang=en";
const after=process.env.VETO_DESIGN_AFTER;
assert.ok(after,"Set VETO_DESIGN_AFTER to an immutable owner review URL");
const output=new URL("../dist/chart-design-evidence/"+(process.env.VETO_BROWSER_ENGINE??"chromium")+"/",import.meta.url).pathname;
await mkdir(output,{recursive:true});
const {webkit}=await import("playwright");
const engine=process.env.VETO_BROWSER_ENGINE??"chromium";
assert.ok(["chromium","webkit"].includes(engine),"Unsupported browser engine");
const browser=await (engine==="webkit"?webkit:chromium).launch(engine==="chromium"&&process.env.VETO_BROWSER_EXECUTABLE?{executablePath:process.env.VETO_BROWSER_EXECUTABLE}:{});
const receipts=[];
const localeReceipts=[];
const profiles=[["desktop",1440,900],["desktop-wide",1920,1080],["desktop-ultrawide",2560,1440],["mobile",390,844],["fold-cover",320,700],["fold-open",820,700],["fold-landscape",844,390],["narrow-360",360,800],["iphone-375",375,812],["iphone-393",393,852],["iphone-414",414,896],["mobile-430",430,932],["tablet-600",600,960],["tablet-700",700,1000],["desktop-1024",1024,768],["desktop-1280",1280,800]];
const requestedProfiles=process.env.VETO_DEVICE_PROFILES?.split(",").map(name=>name.trim()).filter(Boolean);
const selectedProfiles=requestedProfiles?profiles.filter(([name])=>requestedProfiles.includes(name)):profiles;
assert.ok(selectedProfiles.length>0&&(!requestedProfiles||selectedProfiles.length===new Set(requestedProfiles).size),"Unknown device profile");
const englishUrl=value=>{const url=new URL(value);url.searchParams.set("lang","en");return url.href;};
async function checkDecisionScroll(page,device){
  const body=page.locator('[data-vcd-group="decisions"] .vcd-group-body');
  await body.waitFor({state:"visible"});
  assert.equal(await page.locator('[data-replay-integrity]').count(),0,"Expected ordinary market mode");
  await page.locator('[data-v137-source="READY"]').first().waitFor({state:"attached"});
  const chapters=body.getByRole("group",{name:"Decision chapters"});
  await chapters.getByRole("button",{name:"Watch",exact:true}).click();
  await body.locator('[data-v29-watch-setup]').waitFor({state:"visible"});
  const geometry=await body.evaluate(node=>{
    node.scrollTop=node.scrollHeight;
    const r=node.getBoundingClientRect();
    const dock=document.querySelector(".vcd-mobile-dock");
    const dockTop=dock&&getComputedStyle(dock).display!=="none"?dock.getBoundingClientRect().top:innerHeight;
    return {top:r.top,bottom:r.bottom,dockTop,scrollTop:node.scrollTop,scrollHeight:node.scrollHeight,clientHeight:node.clientHeight};
  });
  assert.ok(geometry.scrollHeight-geometry.clientHeight-geometry.scrollTop<=2,device+" Decisions bottom unreachable");
  if(!device.startsWith("desktop"))assert.ok(geometry.bottom<=geometry.dockTop+1,device+" Decisions overlaps navigation");
  await page.screenshot({path:output+device+"-decisions-bottom.png"});
  // Capture the actual decision surfaces, not a separate design mock.
  const chapterPlot=page.locator("svg[data-bars][data-end]").first();
  const beforeChapter={bars:await chapterPlot.getAttribute("data-bars"),end:await chapterPlot.getAttribute("data-end")};
  for(const [name,chapter,selector] of [["cockpit","Scenarios","[data-decision-cockpit]"],["challenge","Challenge","[data-vcd-embedded] .v137-chart-hud-panel"],["risk","Risk","[data-v138-risk-budget]"],["watch","Watch","[data-v29-watch-setup]"],["evidence","Evidence",".vcd-decision-evidence"]]){
    await chapters.getByRole("button",{name:chapter,exact:true}).click();
    assert.equal(await chapters.getByRole("button",{name:chapter,exact:true}).getAttribute("aria-pressed"),"true");
    assert.equal(await chapterPlot.getAttribute("data-bars"),beforeChapter.bars);
    assert.equal(await chapterPlot.getAttribute("data-end"),beforeChapter.end);
    const surface=body.locator(selector).first();
    if(await surface.isVisible()){
      await surface.scrollIntoViewIfNeeded();
      await page.screenshot({path:output+device+"-"+name+".png"});
    }
  }
  await chapters.getByRole("button",{name:"Scenarios",exact:true}).click();
  return geometry;
}
try{
  for(const [device,width,height] of selectedProfiles){
    for(const [variant,url] of [["before",before],["after",after]]){
      const context=await browser.newContext({viewport:{width,height},hasTouch:!device.startsWith("desktop"),deviceScaleFactor:1});
      const page=await context.newPage();
      const errors=[];page.on("pageerror",error=>errors.push(String(error)));
      try {
        await page.goto(englishUrl(url),{waitUntil:"domcontentloaded"});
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
          await page.emulateMedia({reducedMotion:"reduce"});
          assert.equal(await page.locator(".vcd-rail-toggle").evaluate(node=>getComputedStyle(node).transitionDuration),"0s");
          await page.emulateMedia({reducedMotion:"no-preference"});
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
            const footer=node.closest(".v10-canvas")?.querySelector(".v10-canvas-foot");
            const footerBottom=footer?.getBoundingClientRect().bottom??box.bottom;
            const column=node.closest(".v10-chart-column");
            return {top:box.top,bottom:box.bottom,dockTop,footerBottom,unusedBelowFooter:dockTop-footerBottom,columnPadding:column?parseFloat(getComputedStyle(column).paddingBottom):null};
          });
          assert.ok(fit.top>=0&&fit.bottom<=fit.dockTop+1,device+" chart intersects viewport or dock: "+JSON.stringify(fit));
          if(!device.startsWith("desktop")){
            assert.equal(fit.columnPadding,0,device+" duplicate bottom reservation");
            assert.ok(fit.unusedBelowFooter<=24,device+" unused chart viewport: "+JSON.stringify(fit));
          }
          const stable=await plot.evaluate(node=>{window.__designPlot=node;return {bars:node.getAttribute("data-bars"),end:node.getAttribute("data-end")};});
          const tfMenu=page.locator(".vcp-timeframe-menu").first();
          await tfMenu.locator("summary").click();
          await tfMenu.locator(".vcp-timeframe-popover").waitFor({state:"visible"});
          assert.equal(await tfMenu.locator("[data-vcp-timeframe-favorite]:visible").count(),0);
          await page.screenshot({path:output+device+"-timeframes.png"});
          await tfMenu.locator("[data-vcp-edit-timeframe-favorites]").click();
          assert.equal(await tfMenu.locator("[data-vcp-timeframe-favorite]:visible").count(),5);
          await page.screenshot({path:output+device+"-timeframe-favorites.png"});
          await page.keyboard.press("Escape");
          await tfMenu.locator(".vcp-timeframe-popover").waitFor({state:"hidden"});
          const assetTrigger=page.locator('.v43-market-picker>summary').first();
          const originalOverflow=await page.evaluate(()=>document.body.style.overflow);
          await tfMenu.locator("summary").click();
          assert.equal(await page.locator('[data-vcd-review]').getAttribute("data-vcd-overlay"),"timeframe");
          await assetTrigger.click();
          await tfMenu.locator(".vcp-timeframe-popover").waitFor({state:"hidden"});
          const asset=page.locator('.v43-market-picker[open] .v43-market-popover');
          await asset.waitFor({state:"visible"});
          assert.equal(await page.locator('[data-vcd-review]').getAttribute("data-vcd-overlay"),"asset");
          assert.equal(await page.locator('.v10-more-menu:visible').count(),0);
          await page.screenshot({path:output+device+"-asset-search.png"});
          assert.equal(await page.evaluate(()=>document.body.style.overflow),"hidden");
          const assetInput=asset.getByRole("textbox").first();
          await assetInput.waitFor({state:"visible"});
          const coverage=asset.locator("[data-catalog-verified-total]");
          await coverage.waitFor({state:"visible"});
          await coverage.locator("summary").click();
          const sourceCounts=await coverage.locator("[data-source-count]").evaluateAll(nodes=>nodes.map(node=>Number(node.getAttribute("data-source-count"))));
          assert.equal(sourceCounts.length,5);
          assert.equal(sourceCounts.reduce((sum,n)=>sum+n,0),Number(await coverage.getAttribute("data-catalog-verified-total")));
          await coverage.locator("summary").click();
          const assertCatalogFlow=async()=>{
            const layout=await asset.evaluate(node=>{
              const list=node.querySelector(".v43-market-results");
              const rows=[...list.querySelectorAll(".v43-market-row")].map(row=>row.getBoundingClientRect());
              const tail=[...node.querySelectorAll(".vcd-catalog-pagination,.v151-hip3-disclaimer,.v43-market-footer")].map(el=>el.getBoundingClientRect());
              const rect=list.getBoundingClientRect();
              return {rows:rows.length,ordered:rows.every((r,i)=>i===0||r.top>=rows[i-1].bottom-1),listContainsRows:rows.every(r=>r.top>=rect.top-1&&r.bottom<=rect.bottom+1),tailAfterRows:tail.every((r,i)=>r.top>=(i===0?rect.bottom:tail[i-1].bottom)-1),scrollOwner:getComputedStyle(node).overflowY,listOverflow:getComputedStyle(list).overflowY};
            });
            assert.ok(layout.ordered&&layout.listContainsRows&&layout.tailAfterRows,device+" overlapping catalog rows/footer: "+JSON.stringify(layout));
            assert.equal(layout.scrollOwner,"auto");
            assert.equal(layout.listOverflow,"visible");
          };
          await assertCatalogFlow();
          const pagination=asset.locator(".vcd-catalog-pagination");
          if(await pagination.isVisible()){
            const first=await asset.locator("[data-market-coin]").first().getAttribute("data-market-coin");
            await pagination.getByRole("button",{name:"Next",exact:true}).click();
            assert.notEqual(await asset.locator("[data-market-coin]").first().getAttribute("data-market-coin"),first);
            await assertCatalogFlow();
            await pagination.getByRole("button",{name:"Previous",exact:true}).click();
            assert.equal(await asset.locator("[data-market-coin]").first().getAttribute("data-market-coin"),first);
          }
          const lastAsset=asset.locator(".v43-market-row").last();
          await lastAsset.waitFor({state:"attached"});
          await lastAsset.scrollIntoViewIfNeeded();
          assert.ok(await lastAsset.evaluate(node=>{const r=node.getBoundingClientRect(),p=node.closest(".v43-market-popover").getBoundingClientRect();return r.bottom<=p.bottom+1&&r.top>=p.top-1;}),"Last asset row is clipped");
          assert.equal(await asset.locator("img.vcd-exchange-mark").count(),0);
          await assetInput.focus();
          await page.keyboard.press("Shift+Tab");
          assert.ok(await asset.evaluate(node=>node.contains(document.activeElement)),"Asset focus escaped dialog");
          if(!device.startsWith("desktop")){
            // Reduced layout viewport is a deterministic keyboard-sized
            // geometry proxy, not proof of native Android IME behavior.
            await page.setViewportSize({width,height:Math.max(320,Math.round(height*.6))});
            await page.waitForFunction(()=>document.querySelector('[data-vcd-review]')?.style.getPropertyValue("--vcd-visual-height")===String(window.visualViewport?.height??innerHeight)+"px");
            const keyboardFit=await asset.evaluate(node=>{const r=node.getBoundingClientRect(),v=window.visualViewport;return r.top>=0&&r.bottom<=(v?.offsetTop??0)+(v?.height??innerHeight)+1;});
            assert.ok(keyboardFit,"Asset exceeds reduced visual viewport");
            await page.screenshot({path:output+device+"-asset-reduced-viewport.png"});
            await page.setViewportSize({width,height});
          }
          await page.keyboard.press("Escape");
          await asset.waitFor({state:"hidden"});
          assert.ok(await assetTrigger.evaluate(node=>document.activeElement===node),"Asset Search did not return focus");
          assert.equal(await page.evaluate(()=>document.body.style.overflow),originalOverflow,"Asset scroll lock leaked");
          if(!device.startsWith("desktop")){
            await page.locator('.vcd-mobile-dock').getByRole("button",{name:"More",exact:true}).click();
            const directory=page.locator('[data-vcd-group="more"] [data-vcd-more-directory]');
            assert.equal(await page.locator(".vcd-more-directory>section").count(),2);
            await directory.click();
            await page.locator('.v10-more-menu').waitFor({state:"visible"});
            assert.equal(await directory.getAttribute("aria-expanded"),"true");
            await page.keyboard.press("Escape");
            await page.locator(".v10-more-menu").waitFor({state:"hidden"});
            await page.waitForFunction(()=>document.activeElement?.hasAttribute("data-vcd-more-directory"));
            assert.equal(await directory.getAttribute("aria-expanded"),"false");
            await directory.click();
            await page.locator('.v10-more-menu').waitFor({state:"visible"});
            await page.screenshot({path:output+device+"-more.png"});
            await page.locator('.v10-more-menu').getByRole("button",{name:"Asset search",exact:true}).click();
            await asset.waitFor({state:"visible"});
            assert.equal(await page.locator('.v10-more-menu:visible').count(),0,"Asset and More overlap");
            await page.keyboard.press("Escape");await asset.waitFor({state:"hidden"});
            await page.locator('.vcd-mobile-dock').getByRole("button",{name:"Chart",exact:true}).click();
          }
          const settings=page.locator('[data-vcd-tools="true"]');
          const tools=page.locator("[data-vcd-market]").getByRole("button",{name:"Chart settings",exact:true});
          assert.equal(await tools.count(),1);
          assert.equal(await page.locator(".vcd-drawing-rail").getByRole("button",{name:"All tools",exact:true}).count(),0);
          const railToggle=page.locator(".vcd-rail-toggle");
          const railWasExpanded=await railToggle.getAttribute("aria-expanded")==="true";
          if(railWasExpanded)await railToggle.click();
          assert.equal(await page.locator(".vcd-drawing-rail button:visible").count(),1);
          await page.screenshot({path:output+device+"-rail-collapsed.png"});
          await railToggle.click();
          await page.screenshot({path:output+device+"-rail-expanded.png"});
          assert.equal(await plot.getAttribute("data-bars"),stable.bars);
          assert.equal(await plot.getAttribute("data-end"),stable.end);
          const beforeHidden=await plot.boundingBox();
          await page.locator(".vcd-rail-hide").click();
          await page.locator(".vcd-drawing-rail").waitFor({state:"hidden"});
          assert.equal(await page.locator(".v17-price-canvas[data-vcd-rail-mode=hidden]").count(),1);
          assert.equal(await plot.getAttribute("data-bars"),stable.bars);
          assert.equal(await plot.getAttribute("data-end"),stable.end);
          await page.waitForTimeout(200);
          assert.ok((await plot.boundingBox()).width>=beforeHidden.width-1,"Hidden toolbar narrowed chart");
          await page.screenshot({path:output+device+"-rail-hidden.png"});
          await page.locator(".vcd-rail-reopen").click();
          await railToggle.waitFor({state:"visible"});
          if(railWasExpanded)await railToggle.click();
          assert.equal(await plot.getAttribute("data-end"),stable.end);
          const initial=await plot.boundingBox();
          await tools.click();await settings.waitFor({state:"visible"});
          assert.equal(await settings.evaluate(node=>getComputedStyle(node).position),"fixed");
          await page.waitForTimeout(250);
          const expanded=await plot.boundingBox();
          assert.ok(initial&&expanded&&Math.abs(initial.y-expanded.y)<=1&&Math.abs(initial.height-expanded.height)<=1,"Settings displaced SVG");
          const chooseCategory=async category=>{
            const back=settings.getByRole("button",{name:"Back to categories",exact:true});
            if(await back.isVisible())await back.click();
            await settings.locator('[data-vcd-settings-tab="'+category+'"]').click();
          };
          for(const category of ["appearance","scales","indicators","layers","drawings","layout","navigation","workspace","export"]){
            await chooseCategory(category);
            await settings.locator('[data-vcd-settings-page="'+category+'"]:visible').first().waitFor({state:"visible"});
            await page.screenshot({path:output+device+"-settings-"+category+".png"});
          }
          await chooseCategory("scales");
          if(width<=900){
            await page.waitForFunction(()=>document.activeElement?.classList.contains("vcd-settings-back"));
            await page.keyboard.press("Escape");
            await page.waitForFunction(()=>document.activeElement?.getAttribute("data-vcd-settings-tab")==="scales");
            assert.equal(await settings.getAttribute("data-vcd-settings-detail"),"false");
            await chooseCategory("scales");
          }
          const priceGrid=settings.getByRole("checkbox",{name:"Horizontal price grid"});
          await priceGrid.uncheck();assert.equal(await plot.locator('[data-vcd-grid-line="price"]').count(),0);
          await priceGrid.check();assert.ok(await plot.locator('[data-vcd-grid-line="price"]').count()>0);
          await chooseCategory("layout");
          await settings.locator('[data-chart-workspace-layout]').waitFor({state:"visible"});
          await page.screenshot({path:output+device+"-settings.png"});
          await chooseCategory("indicators");
          const indicators=settings.locator(".veto-chart-studies").filter({has:page.locator("form")}).first();
          await indicators.locator("summary").click();
          await indicators.locator("form").waitFor({state:"visible"});
          assert.ok(await indicators.evaluate(node=>node.scrollWidth<=node.clientWidth+1),"Indicators overflow");
          await page.screenshot({path:output+device+"-indicators.png"});
          await chooseCategory("layers");
          await settings.locator(".v10-layer-menu>summary").click();
          assert.ok(await settings.evaluate(node=>node.scrollWidth<=node.clientWidth+1),"Settings overflow");
          await page.screenshot({path:output+device+"-layers.png"});
          await settings.getByRole("button",{name:"Close settings",exact:true}).click();
          await settings.waitFor({state:"hidden"});
          for(const n of [2,4]){
            const layoutSelector=page.locator('[data-vcd-layout-selector]');
            await layoutSelector.waitFor({state:"visible"});
            await layoutSelector.selectOption(String(n));
            const grid=page.locator('[data-vcd-workspace-grid="'+n+'"]');
            await grid.waitFor({state:"visible"});
            assert.equal(await grid.locator('[data-vcd-pane-index]').count(),n);
            assert.equal(await grid.locator('[data-vcd-secondary-renderer="svg"]').count(),n-1);
            assert.equal(await grid.locator('[data-vcd-secondary-renderer="svg"][data-trade-authorized="false"]').count(),n-1);
            assert.equal(await grid.locator('[data-vcd-pane-index]:visible').count(),width<600?1:n);
            const sync=grid.locator("[data-vcd-workspace-sync]");
            assert.equal(await sync.count(),1);
            assert.equal(await sync.locator("[data-comparison-align]").isVisible(),false);
            const beforeSync={bars:await plot.getAttribute("data-bars"),end:await plot.getAttribute("data-end")};
            await sync.locator("summary").click();
            assert.equal(await sync.locator("[data-comparison-align]").isVisible(),true);
            assert.equal(await sync.locator("[data-comparison-align-latest]").count(),1);
            await sync.locator("summary").click();
            assert.equal(await sync.locator("[data-comparison-align]").isVisible(),false);
            assert.equal(await plot.getAttribute("data-bars"),beforeSync.bars);
            assert.equal(await plot.getAttribute("data-end"),beforeSync.end);
            if(width>=600&&n===4){
              const geometry=await grid.locator('[data-vcd-pane-index]:visible').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();const plot=node.querySelector("svg.v10-chart,.v10-feed-empty");return {x:r.x,y:r.y,width:r.width,plotHeight:plot?.getBoundingClientRect().height??null}}));
              assert.equal(geometry.length,4);
              assert.ok(Math.abs(geometry[0].y-geometry[1].y)<=2&&Math.abs(geometry[2].y-geometry[3].y)<=2,device+" grid rows");
              assert.ok(Math.abs(geometry[0].x-geometry[2].x)<=2&&Math.abs(geometry[1].x-geometry[3].x)<=2,device+" grid columns");
              const heights=geometry.map(item=>item.plotHeight);
              assert.ok(heights.every(h=>h!==null&&h>0),device+" missing plot or explicit empty state");
              assert.ok(Math.max(...heights)-Math.min(...heights)<=2,device+" inconsistent plot heights");
            }
            await page.screenshot({path:output+device+"-multichart-"+n+".png"});
            assert.equal(await grid.locator("[data-vcd-active-pane-controls]").count(),0);
            await grid.locator(".vcd-workspace-tabs button").last().click();
            const controls=grid.locator("[data-vcd-active-pane-controls]");
            await controls.waitFor({state:"visible"});
            assert.equal(await controls.count(),1);
            assert.equal(await grid.locator(".vc-chart-comparison-pane>header").count(),0);
            const study=controls.getByRole("combobox",{name:"Pane study"});
            const originalStudy=await study.inputValue();
            await study.selectOption(originalStudy==="ema20"?"sma50":"ema20");
            const chosenStudy=await study.inputValue();
            await grid.locator(".vcd-workspace-tabs button").first().click();
            await controls.waitFor({state:"hidden"});
            await grid.locator(".vcd-workspace-tabs button").last().click();
            assert.equal(await study.inputValue(),chosenStudy);
            await study.selectOption(originalStudy);
            const active=grid.locator('[data-vcd-pane-active="true"]');
            assert.equal(await active.count(),1);
            await active.locator(".vcd-workspace-pane-head button").click();
            assert.equal(await grid.locator('[data-vcd-pane-index]:visible').count(),1);
            await page.screenshot({path:output+device+"-multichart-"+n+"-expanded.png"});
            await active.locator(".vcd-workspace-pane-head button").click();
            assert.equal(await grid.locator('[data-vcd-pane-index]:visible').count(),width<600?1:n);
          }
          await tools.click();await chooseCategory("layout");
          await settings.locator('[data-chart-workspace-layout]').selectOption("1");
          await settings.getByRole("button",{name:"Close settings",exact:true}).click();
          await page.locator("[data-vcd-workspace-grid]").waitFor({state:"hidden"});
          assert.equal(await plot.getAttribute("data-bars"),stable.bars);
          assert.equal(await plot.getAttribute("data-end"),stable.end);
          await page.screenshot({path:output+device+"-multichart-1.png"});
          if(!device.startsWith("desktop")){
            const dock=page.locator(".vcd-mobile-dock");
            await dock.getByRole("button",{name:"Intelligence",exact:true}).click();
            const inspector=page.locator('[data-vcd-inspector="true"]');
            await inspector.waitFor({state:"visible"});
            assert.equal(await inspector.getAttribute("aria-modal"),null);
            for(const size of ["Peek","Full","Half"]){
              await inspector.getByRole("button",{name:size,exact:true}).click();
              assert.equal(await inspector.getAttribute("data-sheet-size"),size.toLowerCase());
              await page.screenshot({path:output+device+"-"+size.toLowerCase()+".png"});
            }
            for(const name of ["Overview","Structure","Context","Evidence","Ask VETO"]){
              await inspector.getByRole("tab",{name,exact:true}).click();
              assert.equal(await inspector.getByRole("tab",{name,exact:true}).getAttribute("aria-selected"),"true");
              assert.equal(await page.locator(".v10-panel.is-open").count(),1);
              await page.screenshot({path:output+device+"-intelligence-"+name.replaceAll(" ","-")+".png"});
            }
            await inspector.getByRole("button",{name:"Return to chart",exact:true}).click();
            await inspector.waitFor({state:"hidden"});
            assert.equal(await page.locator("[data-vcd-review]").getAttribute("data-vcd-section"),"chart");
            await dock.getByRole("button",{name:"Intelligence",exact:true}).click();
            await inspector.getByRole("tab",{name:"Context",exact:true}).click();
            await inspector.locator("[data-vcd-context-target] [data-veto-lens]").waitFor({state:"visible"});
            for(const label of ["Decisions","LIVE","More","Chart"]){
              await dock.getByRole("button",{name:label,exact:true}).click();
              if(label!=="Chart")await page.locator('[data-vcd-group="'+label.toLowerCase()+'"]').waitFor({state:"visible"});
              if(label==="Decisions"){
                await page.locator('[data-decision-cockpit] .vdc-body').waitFor({state:"visible"});
                const chapters=page.locator(".vcd-decision-chapters");
                await chapters.getByRole("button",{name:"Risk",exact:true}).click();
                await page.locator('[data-vcd-embedded] .v137-chart-hud-panel').waitFor({state:"visible"});
                assert.equal(await page.locator('[data-v138-risk-budget]').first().getAttribute("open"),"");
                await chapters.getByRole("button",{name:"Watch",exact:true}).click();
                await page.locator('[data-vcd-group="decisions"] [data-v29-watch-setup]').waitFor({state:"visible"});
                assert.equal(await page.locator('[data-v29-watch-setup]').count(),1);
                assert.equal(await page.locator('.v10-panel.is-open').count(),0);
                await checkDecisionScroll(page,device);
                if(device==="fold-open"){
                  for(const [w,h] of [[844,390],[320,700],[820,700]]){
                    await page.setViewportSize({width:w,height:h});await page.waitForTimeout(350);
                    assert.equal(await page.locator("[data-vcd-review]").getAttribute("data-vcd-section"),"decisions");
                    assert.ok(await plot.evaluate(node=>node===window.__designPlot),"Rotation remounted SVG");
                    assert.equal(await plot.getAttribute("data-bars"),stable.bars,"Rotation changed saved visible bars");
                    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);
                    await page.screenshot({path:output+device+"-rotation-"+w+"x"+h+".png"});
                  }
                }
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
            await checkDecisionScroll(page,device);
            await decisions.getByRole("button",{name:"Decisions",exact:true}).click();
          }
          // Enter through the visible More section, not a hidden timeline.
          const liveSection=page.locator('[data-vcd-group="live"]');
          const liveButton=device.startsWith("desktop")?liveSection.getByRole("button",{name:"LIVE",exact:true}):page.locator(".vcd-mobile-dock").getByRole("button",{name:"LIVE",exact:true});
          await liveButton.click();
          await liveSection.locator(".vcd-group-body").waitFor({state:"visible"});
          await page.screenshot({path:output+device+"-live.png"});
          if(device.startsWith("desktop"))await liveButton.click();
          else await page.locator(".vcd-mobile-dock").getByRole("button",{name:"Chart",exact:true}).click();
          const moreSection=page.locator('[data-vcd-group="more"]');
          const moreButton=device.startsWith("desktop")?moreSection.getByRole("button",{name:"More",exact:true}):page.locator(".vcd-mobile-dock").getByRole("button",{name:"More",exact:true});
          await moreButton.click();
          const timeline=moreSection.locator("[data-v16-history]");
          await timeline.waitFor({state:"visible"});
          await timeline.getByRole("button",{name:"Time Machine",exact:true}).click();
          await page.screenshot({path:output+device+"-time-machine.png"});
          const replayButton=timeline.getByRole("button",{name:"Replay",exact:true});
          await replayButton.waitFor({state:"visible"});
          assert.ok(await replayButton.isEnabled(),"Replay unavailable on verified current source");
          await replayButton.click();
          await page.locator("[data-replay-integrity]").waitFor({state:"attached"});
          const capsule=timeline.locator("[data-v23-time-capsule]");
          await capsule.waitFor({state:"visible"});
          assert.ok(Number(await capsule.getAttribute("data-cursor-time"))>0);
          assert.ok(Number(await capsule.getAttribute("data-cursor-bars"))>0);
          await page.screenshot({path:output+device+"-replay.png"});
          await timeline.getByRole("button",{name:"Return to current",exact:true}).click();
          await page.locator("[data-replay-integrity]").waitFor({state:"detached"});
          await timeline.getByRole("button",{name:"Replay",exact:true}).waitFor({state:"visible"});
          await page.screenshot({path:output+device+"-return-current.png"});
          if(device.startsWith("desktop"))await moreButton.click();
          else await page.locator(".vcd-mobile-dock").getByRole("button",{name:"Chart",exact:true}).click();
          assert.ok(await plot.evaluate(node=>node===window.__designPlot),"chart remounted");
          assert.equal(await plot.getAttribute("data-bars"),stable.bars,"viewport count changed");
          // Current close may naturally advance while live. No assertion that freezes market time.
          assert.deepEqual(errors,[]);
          if(["desktop","fold-cover","fold-open"].includes(device)){
            // Research intervals reuse the terminal settings controller; verify
            // actual top-layer behavior rather than inferring from source.
            const menu=page.locator(".vcp-timeframe-menu").first();
            await menu.locator("summary").click();
            await menu.locator('[data-vcp-research-timeframe="2h"]').click();
            const research=page.locator('[data-vcp-extended-research="2h"]');
            await research.waitFor({state:"visible"});
            assert.equal(await research.getAttribute("data-research-trade-authorized"),"false");
            await research.locator('[data-vcp-extended-state="ready"]').waitFor({timeout:25000});
            const researchPlot=research.locator('svg[data-bars][data-end]').first();
            await researchPlot.waitFor({state:"visible"});
            const plotHeight=await researchPlot.evaluate(node=>node.getBoundingClientRect().height);
            const barCount=await researchPlot.getAttribute("data-bars");
            // Re-selecting the active 2H must not replace the chart or reset a frozen replay.
            await researchPlot.evaluate(node=>{window.__researchPlot=node;});
            const replayStart=research.locator('[data-vcp-research-replay-start]');
            await replayStart.click();
            const replayControls=research.locator('[data-vcp-extended-replay]');
            await replayControls.waitFor({state:"visible"});
            const replayCursor=await replayControls.locator('input[type="range"]').inputValue();
            await research.locator('[data-vcp-timeframe="2h"]').click();
            assert.equal(await replayControls.locator('input[type="range"]').inputValue(),replayCursor);
            assert.ok(await researchPlot.evaluate(node=>node===window.__researchPlot),"Active interval replaced the plot");
            await replayControls.getByRole("button",{name:"Exit Replay",exact:true}).click();
            await replayControls.waitFor({state:"hidden"});
            const trigger=research.locator('[data-vcp-research-settings]');
            const bodyOverflow=await page.evaluate(()=>document.body.style.overflow);
            await trigger.click();
            const settings=research.locator('[data-vcp-research-settings-dialog]');
            await settings.waitFor({state:"visible"});
            assert.equal(await settings.evaluate(node=>node.matches(":modal")),true);
            assert.equal(await page.locator('[data-vcd-research-controls]').getAttribute("data-vcd-overlay"),"settings");
            assert.equal(await researchPlot.evaluate(node=>node.getBoundingClientRect().height),plotHeight);
            assert.equal(await researchPlot.getAttribute("data-bars"),barCount);
            await settings.locator('[data-vcp-research-grid] summary').click();
            const grid=settings.locator('[data-vcp-research-grid] input').first();
            const initialGrid=await grid.isChecked();
            await grid.setChecked(!initialGrid);
            await grid.setChecked(initialGrid);
            await page.screenshot({path:output+device+"-research-2h-settings.png"});
            await page.keyboard.press("Escape");
            await settings.waitFor({state:"hidden"});
            assert.equal(await page.evaluate(()=>document.body.style.overflow),bodyOverflow);
            assert.equal(await page.locator('[data-vcd-research-controls]').getAttribute("data-vcd-overlay"),"none");
            await page.screenshot({path:output+device+"-research-2h-chart.png"});
            await research.getByRole("button",{name:"Return to terminal",exact:true}).click();
            await page.locator('[data-vcd-review="true"]').waitFor({state:"visible"});

          }
          // Resize in the same context, with no reload: preserve the observed chart window.
          if(device==="fold-open"){
            await page.goto(englishUrl(url),{waitUntil:"domcontentloaded"});
            await plot.waitFor({state:"visible",timeout:25000});
            await page.locator('[data-v137-source="READY"]').first().waitFor({state:"attached",timeout:25000});
            const beforeResize={bars:await plot.getAttribute("data-bars"),end:await plot.getAttribute("data-end")};
            for(const [w,h] of [[844,390],[320,700],[820,700]]){
              await page.setViewportSize({width:w,height:h});
              await page.waitForFunction(()=>document.querySelector('[data-vcd-review]')?.style.getPropertyValue("--vcd-visual-height")===String(window.visualViewport?.height??innerHeight)+"px");
              assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);
              assert.equal(await plot.getAttribute("data-bars"),beforeResize.bars);
              assert.equal(await plot.getAttribute("data-end"),beforeResize.end);
              await page.screenshot({path:output+device+"-transition-"+w+"x"+h+".png"});
            }
          }
          // Every viewport gets both languages and themes, not only research devices.
          for(const lang of ["en","ru"]){
              const localized=new URL(url);localized.searchParams.set("lang",lang);
              await page.goto(localized.href,{waitUntil:"domcontentloaded"});
              await plot.waitFor({state:"visible",timeout:25000});
              await page.locator('[data-v137-source="READY"]').first().waitFor({state:"attached",timeout:25000});
              const workspace=page.locator('[data-vcd-review="true"]');
              const sectionButton=device.startsWith("desktop")?page.locator('[data-vcd-group="decisions"]').getByRole("button",{name:lang==="ru"?"Решения":"Decisions",exact:true}):page.locator(".vcd-mobile-dock").getByRole("button",{name:lang==="ru"?"Решения":"Decisions",exact:true});
              await sectionButton.waitFor({state:"visible"});
              for(const theme of ["dark","light"]){
                const viewBeforeTheme={bars:await plot.getAttribute("data-bars"),end:await plot.getAttribute("data-end")};
                if(await workspace.getAttribute("data-theme")!==theme)await page.locator("[data-v43-theme-toggle]").click();
                assert.equal(await workspace.getAttribute("data-theme"),theme);
                assert.equal(await plot.getAttribute("data-bars"),viewBeforeTheme.bars);
                assert.equal(await plot.getAttribute("data-end"),viewBeforeTheme.end);
                const ink=await workspace.evaluate(node=>{const style=getComputedStyle(node);return {plot:style.getPropertyValue("--v19-ink-plot-background").trim().toUpperCase(),text:style.getPropertyValue("--v19-ink-dark-text").trim().toUpperCase(),badge:style.getPropertyValue("--v19-ink-last-close-badge").trim().toUpperCase()};});
                assert.equal(ink.plot,theme==="light"?"#FFFFFF":"#0A0A0C");
                assert.equal(ink.text,theme==="light"?"#18181B":"#F5F5F6");
                assert.equal(ink.badge,theme==="light"?"#E4E4E7":"#27272A");
                assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
                await page.screenshot({path:output+device+"-"+lang+"-"+theme+".png"});
                const sections=[];
                for(const [key,en,ru] of [["intelligence","Intelligence","Аналитика"],["decisions","Decisions","Решения"],["live","LIVE","LIVE"],["more","More","Ещё"]]){
                  const group=page.locator('[data-vcd-group="'+key+'"]');
                  const trigger=(width>900?group:page.locator(".vcd-mobile-dock")).getByRole("button",{name:lang==="ru"?ru:en,exact:true});
                  await trigger.click();
                  const body=key==="intelligence"?page.locator('[data-vcd-inspector="true"].is-open'):group.locator(".vcd-group-body");
                  await body.waitFor({state:"visible"});
                  const fit=await body.evaluate(node=>{const r=node.getBoundingClientRect();const dock=document.querySelector(".vcd-mobile-dock");const dockTop=dock&&getComputedStyle(dock).display!=="none"?dock.getBoundingClientRect().top:innerHeight;return {width:r.width,scrollWidth:node.scrollWidth,clientWidth:node.clientWidth,top:r.top,bottom:r.bottom,dockTop};});
                  assert.ok(fit.scrollWidth<=fit.clientWidth+1,`${device}/${lang}/${theme}/${key} horizontal overflow`);
                  if(width<=900)assert.ok(fit.top>=0&&fit.bottom<=fit.dockTop+1,`${device}/${lang}/${theme}/${key} viewport overlap`);
                  await page.screenshot({path:output+device+"-"+lang+"-"+theme+"-"+key+".png"});
                  sections.push({key,...fit});
                  if(width>900)await trigger.click();else await page.locator(".vcd-mobile-dock").getByRole("button",{name:lang==="ru"?"График":"Chart",exact:true}).click();
                }
                assert.equal(await plot.getAttribute("data-bars"),viewBeforeTheme.bars);
                assert.equal(await plot.getAttribute("data-end"),viewBeforeTheme.end);
                assert.deepEqual(errors,[]);
                localeReceipts.push({device,width,height,lang,theme,engine,documentWidth:await page.evaluate(()=>document.documentElement.scrollWidth),sections});
              }
            }
        }
        receipts.push({device,variant,geometry,errors});
      }finally{await context.close()}
    }
  }
}finally{
  await writeFile(output+"receipts.json",JSON.stringify(receipts,null,2));
  await writeFile(output+"locale-theme-receipts.json",JSON.stringify({engine,after,expected:selectedProfiles.length*4,completed:localeReceipts.length,physicalDevice:false,receipts:localeReceipts},null,2));
  await browser.close();
}
