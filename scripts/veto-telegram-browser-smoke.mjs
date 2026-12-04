import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {chromium} from "playwright";

const origin=process.env.VETO_TELEGRAM_SMOKE_URL||"http://127.0.0.1:4288";
const local=!process.env.VETO_TELEGRAM_SMOKE_URL;
const directory=process.env.VETO_TELEGRAM_SCREENSHOTS;
if(directory)await mkdir(directory,{recursive:true});
const server=local?spawn(process.execPath,[".output/server/index.mjs"],{env:{
  ...process.env, HOST:"127.0.0.1",PORT:"4288",VETO_TELEGRAM_QUEUE:"false",
  VETO_TELEGRAM_ENABLED:"true",VETO_CHARTS_PRODUCT_SITE:"true",
  VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_LOCAL_TEST_UNUSABLE_00000000",
  VETO_TELEGRAM_BOT_TOKEN:"12345678:TEST_TOKEN_123456789_123456789",
  VETO_TELEGRAM_WEBHOOK_SECRET:"local-telegram-smoke-only-1234567890123456",
  VETO_CHARTS_SUPABASE_URL:"https://zomtqhwbkzvgbaxfzxvs.supabase.co",
  VETO_CHARTS_SUPABASE_SECRET_KEY:"sb_secret_LOCAL_TEST_UNUSABLE_00000000000000",
},stdio:"inherit"}):null;
let browser;
const items=[[320,740,"dark"],[360,800,"light"],[375,810,"dark"],[390,844,"dark"],[430,932,"light"],
  [600,780,"light"],[700,840,"dark"],[820,740,"light"],[1024,768,"dark"],[720,860,"dark"],[880,340,"light"]];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const noOverflow=async page=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),
  "No horizontal overflow at "+page.viewportSize().width);
async function screen(page,name){
  if(directory)await page.screenshot({path:join(directory,name+".png"),animations:"disabled"});
}
try{
  let response;
  for(let i=0;i<50;i++){
    response=await fetch(origin+"/telegram").catch(()=>null);
    if(response?.ok)break;
    await sleep(200);
  }
  assert.equal(response?.status,200);
  assert.match(await response.text(),/noindex, nofollow/);
  const manifest=await fetch(origin+"/tonconnect-manifest.json");
  assert.equal(manifest.status,200);
  assert.equal((await manifest.json()).url,"https://vetointelligence.com/telegram");
  assert.equal((await fetch(origin+"/api/veto-telegram-webhook",{method:"POST",body:"{}"})).status,403);
  if(local)assert.equal((await fetch(origin+"/api/veto-telegram-webhook",{method:"POST",body:"{}",
    headers:{"X-Telegram-Bot-Api-Secret-Token":"local-telegram-smoke-only-1234567890123456"}})).status,400);
  assert.equal((await fetch(origin+"/api/veto-telegram",{method:"POST",headers:{Origin:"https://foreign.invalid","content-type":"application/json"},body:"{}"})).status,403);
  let list;
  for(let attempt=0;attempt<3;attempt++){
    list=await fetch(origin+"/api/veto-telegram?view=quotes").then(r=>r.json());
    if(list.quotes.some(x=>x.id==="ton-dedust"&&x.price>0))break;
    if(attempt<2)await sleep(62_000);
  }
  assert.ok(list.quotes.some(x=>x.id==="ton-dedust"&&x.price>0),"TON pool quote is real");
  for(const interval of ["5m","15m","1h","4h","1d"]){
    let r;
    for(let attempt=0;attempt<3;attempt++){
      r=await fetch(origin+"/api/veto-telegram?instrument=ton-dedust&interval="+interval);
      if(r.ok||attempt===2)break;
      await sleep(Math.min(65,Number(r.headers.get("retry-after"))||62)*1000);
    }
    assert.equal(r.status,200,"Live OHLCV "+interval);
    const chart=await r.json();
    assert.equal(chart.interval,interval);
    assert.ok(chart.rows.length>1);
    assert.ok(chart.rows.every(row=>row.closeTime<chart.observedAt));
    assert.ok(!chart.forming||chart.forming.openTime<=chart.observedAt&&chart.forming.closeTime>=chart.observedAt);
    console.log("PASS real GeckoTerminal",interval,chart.rows.length,"closed bars");
  }

  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  // Guest screenshots render the application against the actual public market endpoint.
  const guest=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,colorScheme:"dark",locale:"en-US"});
  await guest.goto(origin+"/telegram");
  await guest.getByRole("heading",{name:"Market overview"}).waitFor();
  await guest.getByRole("button",{name:/TON \/ USD DeDust/}).getByText(/\$[0-9]/).waitFor();
  await screen(guest,"01-home");
  await guest.getByRole("button",{name:"Open Charts"}).click();
  const chart=guest.getByRole("group",{name:/Candlestick chart/});
  await chart.waitFor({timeout:20_000});
  const axisColor=await chart.locator(".v10-axis").first().evaluate(element=>getComputedStyle(element).fill);
  assert.notEqual(axisColor,"rgb(0, 0, 0)","Chart axes must be legible in dark mode");
  await guest.getByRole("button",{name:"EMA 20 / 50"}).click();
  assert.equal(await guest.getByRole("button",{name:"EMA 20 / 50"}).getAttribute("aria-pressed"),"true");
  await screen(guest,"02-markets");
  await guest.getByRole("button",{name:"Fullscreen chart",exact:true}).click();
  await guest.getByRole("button",{name:"Exit fullscreen chart"}).waitFor();
  await screen(guest,"03-fullscreen-chart");
  await guest.getByRole("button",{name:"Exit fullscreen chart"}).click();
  await guest.getByRole("button",{name:/TON \/ USD DeDust/}).click();
  const picker=guest.getByRole("dialog",{name:"Choose market"});
  await picker.getByRole("textbox",{name:"Search market"}).fill("not");
  assert.equal(await picker.getByRole("button",{name:/NOT \/ USD/}).count(),1);
  await picker.getByRole("button",{name:"Close",exact:true}).click();
  await guest.getByRole("button",{name:"Favorite"}).click();
  assert.equal(await guest.getByRole("button",{name:"Favorite"}).getAttribute("aria-pressed"),"true");
  await noOverflow(guest);
  await guest.close();

  const profile={linked:true,pending:false,approved:false,locale:"en",botAvailable:true,ton:false,
    preferences:{enabled:false,critical:true,important:true,informational:false,timezone:"UTC",quiet:null,
      instruments:[],venues:[],strategies:[],events:[]}};
  // Private layout checks use an empty test account shape. No private production data or invented financial metrics.
  for(const [width,height,theme] of items){
    const page=await browser.newPage({viewport:{width,height},isMobile:width<840,hasTouch:true,deviceScaleFactor:2,locale:"en-US",colorScheme:theme});
    await page.addInitScript(colorScheme=>{
      window.Telegram={WebApp:{initData:"local-layout-only",colorScheme,version:"8.0",ready(){},expand(){},
        isVersionAtLeast(){return true;},safeAreaInset:{top:13,right:0,bottom:10,left:0},
        contentSafeAreaInset:{top:10,right:0,bottom:0,left:0},setHeaderColor(){},setBackgroundColor(){},
        BackButton:{show(){},hide(){},onClick(f){window.qaBack=f;},offClick(){}},HapticFeedback:{selectionChanged(){}},
        initDataUnsafe:{user:{first_name:"",language_code:"en"}},
      }};
    },theme);
    await page.route("**/api/veto-telegram",r=>{
      const a=r.request().postDataJSON().action;
      const empty={
        state:profile,paper:{available:true,runs:[],decisions:[],period:null},memory:{receipts:[]},
        "paper-risk":{mandates:[]},"paper-inbox":{events:[],unread:0},
        membership:{tier:"FREE",membership:null,products:[],history:[]},
        ask:{text:"",source:"VETO Assist",evidence:[]},
      };
      return r.fulfill({json:empty[a]??{ok:true}});
    });
    await page.goto(origin+"/telegram?view=markets");
    await page.getByRole("group",{name:/Candlestick chart/}).waitFor({timeout:20_000});
    assert.equal(await page.locator(".tg-shell").getAttribute("data-theme"),theme);
    await noOverflow(page);
    const dock=page.getByRole("navigation",{name:"App navigation"});
    await dock.getByRole("button",{name:"HELIX",exact:true}).click();
    await page.getByRole("heading",{name:"HELIX",exact:true}).waitFor();
    await page.getByRole("button",{name:"Risk Firewall",exact:true}).click();
    await page.getByText("A mandate appears here", {exact:false}).waitFor();
    if(width===390){
      await screen(page,"04-helix");
      await page.getByRole("button",{name:"Decisions",exact:true}).click();
      await page.getByRole("button",{name:"Decision Memory"}).click();
      await page.getByText("No confirmed records yet.").waitFor();
      await screen(page,"05-decisions");
      await page.evaluate(()=>window.qaBack());
      await page.getByRole("heading",{name:"HELIX",exact:true}).waitFor();
      await dock.getByRole("button",{name:"Wallet",exact:true}).click();
      await page.getByRole("heading",{name:"TON Wallet"}).waitFor();
      await screen(page,"06-wallet");
      await dock.getByRole("button",{name:"Account",exact:true}).click();
      await page.getByRole("heading",{name:"Account"}).waitFor();
      await page.getByText("VETO account connected").waitFor();
      await screen(page,"10-account");
      await page.getByRole("button",{name:/Membership Plans and payment/}).click();
      await page.getByRole("heading",{name:"Pro",exact:true}).waitFor();
      await screen(page,"07-membership");
      await dock.getByRole("button",{name:"Home",exact:true}).click();
      await page.getByRole("button",{name:/Ask VETO Help/}).click();
      await page.getByRole("heading",{name:"Ask VETO",exact:true}).waitFor();
      await screen(page,"08-ask-veto");
      await page.getByRole("button",{name:"Notifications",exact:true}).click();
      await page.getByRole("heading",{name:"Notifications",exact:true}).waitFor();
      await screen(page,"09-notifications");
      await page.getByRole("button",{name:"Preferences"}).click();
      await page.getByRole("button",{name:"Save preferences"}).click();
      await page.getByRole("button",{name:"Language"}).click();
      await page.getByRole("heading",{name:"Уведомления",exact:true}).waitFor();
    }
    await noOverflow(page);
    await page.close();
    console.log(`PASS ${width} × ${height} · ${theme}`);
  }
}finally{
  await browser?.close();
  server?.kill("SIGTERM");
}
