import assert from "node:assert/strict";
// Real Chromium interaction against the built review app; public market data
// is synthetic, network interception belongs to the existing workstation harness.
export async function runRenaissancePrimaryCanvasQA({open,output,fixtureReceipt}){
 for(const [width,height] of [[1440,960],[390,844],[820,900]]){
  let candidate;
  try{
   candidate=await open(width,height,width<600,true,null,"?professional=1&nativeCanvas=1&nativeInteraction=1","BTC");
   const {page,errors}=candidate;
   const choice=page.locator('[data-vcp-primary-choice="canvas"]');
   await choice.waitFor();
   await choice.click();
   await page.locator('[data-vcp-primary-renderer="canvas"]').waitFor();
   const root=page.locator('[data-vcp-native-preview="ready"][data-vcp-native-interactive="true"]');
   await root.waitFor();
   const plot=root.locator('.vcp-native-follower canvas[style*="z-index: 2"]').first();
   const controls=root.locator('[data-veto-native-range-controls]');
   await controls.waitFor();
   // Pick observed bars using actual pointer input, not a fabricated React event.
   async function pick(fraction){
    await plot.scrollIntoViewIfNeeded();
    const box=await plot.boundingBox();assert.ok(box);
    await plot.click({position:{x:Math.round(box.width*fraction),y:Math.round(box.height*.45)}});
    await controls.getByRole("button",{name:"Candle X-Ray",exact:true}).waitFor();
   }
   await pick(.35);
   await controls.getByRole("button",{name:"Candle X-Ray",exact:true}).click();
   const xray=root.locator("[data-veto-native-candle-xray]");
   await xray.waitFor();
   await xray.locator("[data-veto-historical-forensics]").waitFor();
   await xray.locator("[data-veto-native-candle-geometry]").waitFor();
   await xray.locator("[data-veto-exact-candle-evidence] summary").first().click();
   assert.match(await xray.locator("[data-veto-exact-candle-evidence]").first().innerText(),/OPEN/);
   await controls.locator("[data-veto-native-range-boundary]").click();
   await pick(.65);
   await controls.locator("[data-veto-native-range-boundary]").click();
   await controls.locator("[data-veto-native-range-ask]").waitFor();
   assert.ok(await controls.locator("[data-veto-native-range-ask]").isEnabled());
   await controls.getByRole("button",{name:"Clear",exact:true}).click();
   assert.equal(await controls.locator("[data-veto-native-range-ask]").count(),0);
   await controls.getByRole("button",{name:"Unpin",exact:true}).click();
   assert.equal(await xray.count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);
   await page.screenshot({path:output+"renaissance-primary-canvas-"+width+".png"});
   fixtureReceipt.push({name:"Renaissance primary Canvas X-Ray and A-B",width,height,status:"PASS",source:"synthetic OHLCV"});
  }catch(error){
   fixtureReceipt.push({name:"Renaissance primary Canvas X-Ray and A-B",width,height,status:"FAIL",error:String(error)});
   console.error(error);
  }finally{await candidate?.context.close();}
 }
}
