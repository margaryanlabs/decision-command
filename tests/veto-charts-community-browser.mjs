/** Smoke-check isolated Community UX with real Chromium; no Auth credentials required.
 * Generates desktop/mobile receipts, tests RU/EN, tab navigation, and the honest
 * signed-out publishing boundary. This is NOT a real two-user/RLS test.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const port=4179;
const base=`http://127.0.0.1:${port}`;
const shots="docs/community-preview/screenshots";
mkdirSync(shots,{recursive:true});
const server=spawn("npm",["run","dev","--","--host","127.0.0.1","--port",String(port),"--strictPort"],{
  stdio:["ignore","pipe","pipe"],env:{
    ...process.env,CI:"true",VITE_VETO_CHARTS_PRODUCT_SITE:"true",
    VITE_VETO_CHARTS_SUPABASE_URL:"",VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:"",
  },
});
let logs="";
server.stdout.on("data",chunk=>logs+=chunk.toString().slice(-1000));
server.stderr.on("data",chunk=>logs+=chunk.toString().slice(-1000));
async function waitForServer(){
  const started=Date.now();
  while(Date.now()-started<65000){
    if(server.exitCode!==null)throw Error("Dev server exited: "+logs.slice(-2500));
    try{const response=await fetch(base+"/community");if(response.ok)return;}catch{}
    await new Promise(r=>setTimeout(r,650));
  }
  throw Error("Community dev-server timeout: "+logs.slice(-2500));
}
let browser;
try{
  await waitForServer();
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const desktop=await browser.newPage({viewport:{width:1440,height:900},locale:"en-US",deviceScaleFactor:1});
  const errors=[];
  desktop.on("pageerror",error=>errors.push(error.message));
  await desktop.goto(base+"/community",{waitUntil:"networkidle",timeout:30000});
  await desktop.locator(".vcom-root").waitFor({timeout:15000});
  await desktop.locator(".vcom-idea-card").first().waitFor({timeout:15000});
  assert.ok(await desktop.locator(".vcom-idea-card").count()>=1,"Expected labeled examples in logged-out preview");
  await desktop.locator(".vcom-lang button").first().click();
  await desktop.waitForFunction(()=>document.documentElement.lang==="ru");
  assert.ok((await desktop.locator("h1").first().innerText()).includes("Думай"));
  await desktop.screenshot({path:shots+"/desktop-ru.png",fullPage:true});
  await desktop.locator(".vcom-lang button").last().click();
  await desktop.waitForFunction(()=>document.documentElement.lang==="en");
  await desktop.locator(".vcom-hero-actions .vcom-primary").click();
  await desktop.locator("#vcom-studio-title").waitFor();
  assert.ok((await desktop.locator(".vcom-auth-prompt").count())===1,"Signed-out publish requires account");
  await desktop.keyboard.press("Escape");
  await desktop.locator(".vcom-studio").waitFor({state:"detached",timeout:5000});
  assert.deepEqual(errors,[],"Community had runtime errors");

  const mobile=await browser.newPage({viewport:{width:390,height:844},locale:"ru-RU",deviceScaleFactor:1});
  await mobile.goto(base+"/community",{waitUntil:"networkidle",timeout:30000});
  await mobile.locator(".vcom-root").waitFor();
  await mobile.locator(".vcom-lang button").first().click();
  await mobile.locator('.vcom-tabs-mobile button[role="tab"]').last().click();
  assert.ok((await mobile.locator(".vcom-room").count())>=4,"Rooms mobile tab missing");
  await mobile.locator('.vcom-tabs-mobile button[role="tab"]').first().click();
  await mobile.screenshot({path:shots+"/mobile-ru.png",fullPage:true});
  const horizontalOverflow=await mobile.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);
  assert.equal(horizontalOverflow,false,"Mobile Community causes horizontal overflow");
  console.log("PASS VETO Community: desktop + mobile, RU/EN, route, dialogs, honest auth gate");
}finally{
  await browser?.close();
  server.kill("SIGTERM");
}
