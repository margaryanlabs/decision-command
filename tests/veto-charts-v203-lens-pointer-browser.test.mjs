/**
 * V203 real Chromium pointer hit-testing regression.
 * Run only after Playwright + Chromium are installed in isolated Charts QA.
 * Does not connect to network, market APIs, a paper bot or real trading.
 */
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";

const css=readFileSync(new URL("../src/components/charts/veto-charts-v197-overlay-arbitration.css",import.meta.url),"utf8");
const fixtureCss=`
html,body{margin:0;padding:0}
.v10-workspace{position:relative;width:100%;height:400px}
.v203-market-canvas{position:absolute;inset:0;background:#141416}
.v10-workspace[data-theme] .v17-lens-overlay{
  position:absolute;z-index:65;left:8px;top:8px;max-width:calc(50% - 13px);
}
.v10-workspace[data-theme] .v17-lens-trigger{
  display:flex;align-items:center;gap:5px;padding:8px 9px;
  min-width:90px;min-height:42px;border:1px solid #777;
}
`;

async function mount(page,open=false){
  await page.setContent(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
  <style>${fixtureCss}\n${css}</style></head><body>
  <div class="v10-workspace" data-theme="dark">
    <div class="v203-market-canvas" id="market" onclick="window.marketClicks++"></div>
    <div class="v17-lens-overlay" data-v46-lens-state="${open?"open":"closed"}">
      <button id="lens" type="button" class="v17-lens-trigger" aria-expanded="${open?"true":"false"}"
        onclick="window.lensClicks++">VETO LENS</button>
    </div>
  </div><script>window.lensClicks=0;window.marketClicks=0;</script>
  </body></html>`);
}

test("V203 Lens closed-state opens on tap and unobstructed chart still receives taps",async t=>{
  const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  t.after(()=>browser.close());
  for(const width of [320,360,390,430,700]){
    const page=await browser.newPage({
      viewport:{width,height:760},
      isMobile:true,hasTouch:true,deviceScaleFactor:1,
    });
    try{
      await mount(page,false);
      const box=await page.locator("#lens").boundingBox();
      assert.ok(box && box.width>=80 && box.height>=42,"Lens button must have real hit area");
      const cx=box.x+box.width/2,cy=box.y+box.height/2;
      assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,{x:cx,y:cy}),
        "lens",`closed Lens must be pointer target at ${width}px`);
      await page.locator("#lens").tap();
      assert.equal(await page.evaluate(()=>window.lensClicks),1,`Lens tap should open at ${width}px`);
      const chartX=width-24;
      assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,
        {x:chartX,y:25}),"market",`chart outside trigger should be target at ${width}px`);
      await page.mouse.click(chartX,25);
      assert.equal(await page.evaluate(()=>window.marketClicks),1,
        `chart tap must not be swallowed at ${width}px`);
      assert.equal(await page.evaluate(()=>window.lensClicks),1,
        `chart tap must not accidentally activate Lens at ${width}px`);
    }finally{await page.close();}
  }
});

test("V203 Lens remains pointer and keyboard accessible when open",async t=>{
  const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:760}});
  await mount(page,true);
  await page.locator("#lens").click();
  await page.locator("#lens").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(()=>window.lensClicks),2);
});
