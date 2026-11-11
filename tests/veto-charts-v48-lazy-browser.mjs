import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const url = "http://127.0.0.1:4342";
const req = JSON.parse(readFileSync(root + "tests/fixtures/charts-hyperliquid-request.json", "utf8"));
const btc = readFileSync(root + "tests/fixtures/charts-hyperliquid-btc-4h.json", "utf8");
const server = spawn(process.execPath, [root + "node_modules/vite/bin/vite.js",
  "preview","--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4342","--strictPort"], {cwd:root,stdio:["ignore","pipe","pipe"]});
let browser;
const errors=[];
server.stderr.on("data", value => errors.push(String(value)));
try {
  let ready=false;
  for(let attempt=0;attempt<90;attempt++){
    try{ready=(await fetch(url)).ok;}catch{/* startup */}
    if(ready)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(ready,"V48 QA requires real built preview: "+errors.join(""));
  browser=await chromium.launch({
    executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],
  });
  const context=await browser.newContext({
    viewport:{width:390,height:920},isMobile:true,hasTouch:true,
    reducedMotion:"reduce",acceptDownloads:true,
  });
  await context.addInitScript(capture=>{
    Date.now=()=>capture;
    localStorage.setItem("veto-locale","ru");
    localStorage.setItem("veto-terminal-v19-theme","dark");
    localStorage.setItem("veto-charts-workspace-v10",JSON.stringify({
      symbol:"BTC",interval:"4h",views:{"BTC:4h":{
        mode:"intelligence",layers:["levels","structure"],
        viewport:{count:84,endTime:null,futureBars:18},selectedId:null,
      }},
    }));
  },req.req.endTime);
  let exchangeRequests=0;
  await context.route("https://api.hyperliquid.xyz/info",route=>{
    exchangeRequests++;
    const body=route.request().postDataJSON();
    if(body?.type==="meta")return route.fulfill({contentType:"application/json",
      body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))})});
    if(body?.type==="spotMeta")return route.fulfill({contentType:"application/json",
      body:JSON.stringify({tokens:[],universe:[]})});
    if(body?.type==="candleSnapshot"&&body.req.coin==="BTC"&&body.req.interval==="4h")
      return route.fulfill({contentType:"application/json",body:btc});
    return route.fulfill({status:503,body:"Outside pinned QA fixture"});
  });
  const page=await context.newPage();
  const pageErrors=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  await page.goto(url+"/privacy/");
  await page.getByRole("heading",{name:"Политика конфиденциальности"}).waitFor();
  assert.equal(exchangeRequests,0,"Privacy route must not start chart market data");
  const initialChunks=await page.evaluate(()=>
    performance.getEntriesByType("resource").map(item=>item.name));
  assert.ok(initialChunks.some(uri=>uri.includes("veto-charts-legal-")),
    "Legal content must be its own downloaded JS chunk");
  assert.ok(!initialChunks.some(uri=>uri.includes("veto-charts-experience-")),
    "A privacy-only visitor must not download chart runtime");
  assert.ok(!initialChunks.some(uri=>uri.includes("veto-charts-market-radar-")),
    "A privacy-only visitor must not download market radar");

  await page.goto(url+"/veto-charts/");
  await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:16000});
  assert.ok(exchangeRequests>0,"Real source requests start only on chart route");
  const chart=page.locator(".v10-chart");
  const barCount=await chart.getAttribute("data-bars");
  assert.ok(Number(barCount)>0,"The chart is actual sourced OHLCV, not demo");
  const visibleChunks=await page.evaluate(()=>
    performance.getEntriesByType("resource").map(item=>item.name));
  assert.ok(visibleChunks.some(uri=>uri.includes("veto-charts-experience-")),
    "Chart runtime must be loaded as its own route chunk");
  assert.ok(!visibleChunks.some(uri=>uri.includes("/supabase-")),
    "V49: chart alone must not download Supabase Auth before explicit server interaction");
  const dock=page.locator(".v10-mobile-dock");
  // A normal chart question is local/rule-backed; no server/Auth code required.
  await dock.getByRole("button",{name:"Ask VETO"}).click();
  const askPanel=page.locator('.v10-panel.is-open[data-v46-tab="ask"]');
  await askPanel.waitFor();
  await page.getByRole("textbox",{name:"Вопрос о графике"}).fill("Почему эта линия?");
  await askPanel.locator(".v10-composer button").click();
  await page.waitForTimeout(200);
  assert.ok(!(await page.evaluate(() => performance.getEntriesByType("resource")
    .some(item=>item.name.includes("/supabase-")))),
    "Ordinary Ask VETO must answer without eagerly fetching 200kB Auth SDK");
  await askPanel.locator(".v10-panel-close").click();
  async function openModule(label,space,chunk) {
    await dock.getByRole("button",{name:"Ещё"}).click();
    await page.locator(".v10-more-menu").getByRole("button",{name:label}).click();
    const panel=page.locator('.v10-panel.is-open[data-v46-space="'+space+'"]');
    await panel.waitFor();
    await page.waitForFunction(name=>
      performance.getEntriesByType("resource").some(item=>item.name.includes(name)),
      chunk,{timeout:12000});
    await panel.locator(".v10-panel-close").click();
  }
  await openModule("Радар рынка","radar","veto-charts-market-radar-");
  await openModule("Исследовательская лаборатория","research","veto-charts-decision-delta-");
  assert.ok(!(await page.evaluate(() => performance.getEntriesByType("resource")
    .some(item=>item.name.includes("/supabase-")))),
    "V49: even Radar and Research should not need Auth SDK");
  await openModule("Память рынка","memory","veto-charts-prospective-memory-");
  assert.ok(await page.evaluate(() => performance.getEntriesByType("resource")
    .some(item=>item.name.includes("/supabase-"))),
    "V49: authenticated prospective Memory may load Auth SDK after explicit navigation");
  assert.equal(await chart.getAttribute("data-bars"),barCount,
    "Opening deferred panels must not change the market's closed-bar chart");
  assert.deepEqual(pageErrors,[],"No React exceptions during lazy navigation");
  console.log("PASS V48 legal-first loading, lazy Radar/Research/Memory and chart integrity");
  await context.close();
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
