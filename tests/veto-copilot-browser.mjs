import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";

const widths=[320,360,375,390,393,414,430,600,700,820,1024,1280,1440,1920];
const rootSelector='[data-vcd-review="true"]';
const plotSelector='.vcd-workspace-primary svg[data-vcd-plot="true"]';
const expected=widths.flatMap(width=>["en","ru"].flatMap(lang=>["dark","light"].map(theme=>({width,lang,theme}))));
/** Controlled browser acceptance: no real account/API and no physical device claims. */
export async function runCopilotBrowserQA({open,output,fixtureReceipt}){
 const rows=[];
 const record=(row)=>{rows.push(row);fixtureReceipt.push(row);console.log("COPILOT_BROWSER "+JSON.stringify(row));};
 for(const spec of expected){
  const {width,lang,theme}=spec;
  let opened;
  const label=(en,ru)=>lang==="ru"?ru:en;
  try{
   opened=await open(width,width<=430?844:900,width<=900,true,null,"?professional=1&qaError=1&lang="+lang,"BTC");
   const {page,errors}=opened, root=page.locator(rootSelector).first(),plot=page.locator(plotSelector).first();
   await root.waitFor({state:"visible"});await plot.waitFor({state:"visible"});
   await page.locator('[data-v137-source="READY"]').first().waitFor({state:"attached"});
   await root.locator('[data-v166-sources] [data-source-state="verified"]')
     .filter({hasText:"Hyperliquid Perpetual"}).first().waitFor({state:"attached"});
   if(await root.getAttribute("data-theme")!==theme){
    await page.locator('button[aria-controls="v16-advanced-controls"]:visible').first().click();
    const settings=page.locator('[data-vcd-tools="true"].is-expanded');
    await settings.locator('[data-vcd-settings-tab="appearance"]').click();
    await settings.locator('[data-vcd-settings-page="appearance"]').getByRole("group",{name:label("Theme","Тема"),exact:true}).getByRole("button",{name:theme==="dark"?label("Dark","Тёмная"):label("Light","Светлая"),exact:true}).click();
    await settings.locator(".vcd-tools-heading").getByRole("button",{name:/Close settings|Закрыть настройки/}).click();
   }
   await page.waitForFunction(({selector,theme})=>document.querySelector(selector)?.getAttribute("data-theme")===theme,{selector:rootSelector,theme});
   await plot.focus();await plot.press("Shift+ArrowLeft");
   const ribbon=page.locator("[data-v21-candle-ribbon]:visible").first();
   await ribbon.waitFor({state:"visible"});
   const close=Number(await ribbon.getAttribute("data-close-time"));assert.ok(Number.isSafeInteger(close)&&close>0);
   const point=ribbon.locator("[data-veto-point-ask]");
   await point.waitFor({state:"visible"});
   assert.equal(await point.isEnabled(),true,"Point & Ask must be enabled for verified fixture");
   assert.equal(Number(await ribbon.getAttribute("data-close-time")),close,"Selected candle changed before click");
   await point.click();
   const panel=page.locator("#v11-intelligence-inspector.is-open");
   const modes=panel.locator("[data-veto-copilot-mode]");
   const evidence=modes.locator("[data-veto-point-evidence]");
   await panel.waitFor({state:"visible"});
   assert.equal(await panel.getAttribute("data-v46-tab"),"ask","Point & Ask opened the wrong tab");
   await panel.locator('details[data-vsi-tool-group="ai"][open]').waitFor({state:"visible"});
   await modes.waitFor({state:"visible"});
   await evidence.waitFor({state:"visible"});
   assert.equal(await modes.getAttribute("data-veto-copilot-mode"),"FOLLOW");
   assert.ok((await evidence.innerText()).includes(new Date(close).toISOString()));
   assert.equal(await evidence.locator("dl dd").count(),5);
   await evidence.getByRole("button",{name:label("Explain this candle","Объяснить эту свечу"),exact:true}).click();
   await evidence.locator("p[role=status]").waitFor();
   assert.equal(await modes.getByRole("button",{name:/Request reference|Запросить обзор/}).count(),0);
   await modes.getByRole("button",{name:label("Pin","Закрепить"),exact:true}).click();
   assert.equal(await modes.getAttribute("data-veto-copilot-mode"),"PIN");
   assert.ok((await evidence.innerText()).includes(new Date(close).toISOString()));
   await modes.getByRole("button",{name:label("Follow","Следовать"),exact:true}).click();
   assert.equal(await modes.getAttribute("data-veto-copilot-mode"),"FOLLOW");
   if(width<=900){
    const sizes=panel.locator(".vcd-intelligence-sizes");
    assert.equal(await panel.locator(".v12-sheet-handle").count(),0,"legacy overlay must not mount in recovery");
    assert.equal(await sizes.getByRole("button").count(),3);
    for(const [stop,name] of [["peek",label("Peek","Кратко")],["half",label("Half","Половина")],["full",label("Full","Полностью")]]){
     await sizes.getByRole("button",{name,exact:true}).click();
     assert.equal(await panel.getAttribute("data-sheet-size"),stop);
     assert.equal(await sizes.getByRole("button",{name,exact:true}).getAttribute("aria-pressed"),"true");
     assert.equal(await sizes.locator('button[aria-pressed="true"]').count(),1);
    }
   }
   const quick=panel.locator('details[data-vsi-tool-group="quick"]');
   await quick.locator("summary").click();
   assert.equal(await quick.getAttribute("open"),"");
   const actionQuestion=quick.getByRole("button",{name:label("Enable Fibonacci","Включи Fibonacci"),exact:true});
   await actionQuestion.click();
   const action=panel.locator(".v10-transcript [data-veto-copilot-action]").last();
   await action.getByRole("button",{name:/Preview|Предпросмотр/}).click();
   await action.getByRole("button",{name:label("Cancel","Отмена"),exact:true}).click();
   assert.equal(await action.getByRole("button",{name:label("Apply","Применить"),exact:true}).count(),0);
   const geometry=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(geometry.scroll<=geometry.width+1,JSON.stringify(geometry));assert.deepEqual(errors,[]);
   if([320,820,1440].includes(width))await page.screenshot({path:output+"copilot-"+width+"-"+lang+"-"+theme+".png"});
   await panel.locator(".v10-panel-close").click();await modes.waitFor({state:"detached"});
   record({...spec,status:"PASS",source:"synthetic_fixture",physicalDevice:false,close,geometry});
  }catch(error){
   const state=await opened?.page.evaluate(()=>{
    const inspector=document.querySelector("#v11-intelligence-inspector");
    const ribbon=document.querySelector("[data-v21-candle-ribbon]");
    return {
     url:location.pathname+location.search,
     qaError:document.querySelector("[data-qa-error-details]")?.textContent?.slice(0,500)??null,
     alert:document.querySelector("main[role=alert]")?.textContent?.slice(0,300)??null,
     panelOpen:inspector?.classList.contains("is-open")??false,
     panelTab:inspector?.getAttribute("data-v46-tab")??null,
     contextMode:inspector?.querySelector("[data-veto-copilot-mode]")?.getAttribute("data-veto-copilot-mode")??null,
     candleClose:ribbon?.getAttribute("data-close-time")??null,
     pointActionAvailable:!!ribbon?.querySelector("[data-veto-point-ask]:not([disabled])"),
     sourceState:document.querySelector("[data-v137-source]")?.getAttribute("data-v137-source")??null,
     chartScope:document.querySelector("[data-vcd-review=true]")?.getAttribute("data-vcd-active-interval")??null,
     evidenceAttached:!!inspector?.querySelector("[data-veto-point-evidence]")
    };
   }).catch(()=>null);
   record({...spec,status:"FAIL",source:"synthetic_fixture",physicalDevice:false,error:String(error),
     state,pageErrors:opened?.errors.slice(0,4).map(message=>message.slice(0,200))??[]});
  }
  finally{await opened?.context.close();}
 }
 const receipt={engine:"chromium",physicalDevice:false,source:"synthetic_fixture",expected:expected.length,passed:rows.filter(r=>r.status==="PASS").length,rows};
 await writeFile(output+"copilot-browser.json",JSON.stringify(receipt,null,2));
 assert.equal(receipt.passed,receipt.expected,"CoPilot device matrix failed or incomplete");
}
