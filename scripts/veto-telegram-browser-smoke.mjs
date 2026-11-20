import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {chromium} from "playwright";

const origin="http://127.0.0.1:4288";
const server=spawn(process.execPath,[".output/server/index.mjs"],{env:{
  ...process.env, HOST:"127.0.0.1",PORT:"4288",VETO_TELEGRAM_QUEUE:"false",
  VETO_TELEGRAM_ENABLED:"true",VETO_CHARTS_PRODUCT_SITE:"true",
  VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_LOCAL_TEST_UNUSABLE_00000000",
  VETO_TELEGRAM_BOT_TOKEN:"12345678:TEST_TOKEN_123456789_123456789",
  VETO_TELEGRAM_WEBHOOK_SECRET:"local-telegram-smoke-only-1234567890123456",
  VETO_CHARTS_SUPABASE_URL:"https://zomtqhwbkzvgbaxfzxvs.supabase.co",
  VETO_CHARTS_SUPABASE_SECRET_KEY:"sb_secret_LOCAL_TEST_UNUSABLE_00000000000000",
},stdio:"inherit"});
let browser;
try{
  let response;
  for(let i=0;i<30;i++){
    response=await fetch(origin+"/telegram").catch(()=>null);
    if(response?.ok)break;
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  assert.equal(response?.status,200);
  assert.match(await response.text(),/noindex, nofollow/);
  const manifest=await fetch(origin+"/tonconnect-manifest.json");
  assert.equal(manifest.status,200);
  assert.equal((await manifest.json()).url,"https://vetointelligence.com/telegram");
  assert.equal((await fetch(origin+"/api/veto-telegram-webhook",{method:"POST",body:"{}"})).status,403);
  assert.equal((await fetch(origin+"/api/veto-telegram-webhook",{method:"POST",body:"{}",
    headers:{"X-Telegram-Bot-Api-Secret-Token":"local-telegram-smoke-only-1234567890123456"}})).status,400);
  assert.equal((await fetch(origin+"/api/veto-telegram",{method:"POST",headers:{Origin:"https://foreign.invalid","content-type":"application/json"},body:"{}"})).status,403);
  assert.equal((await fetch(origin+"/api/veto-telegram",{method:"POST",headers:{Origin:"https://vetointelligence.com","content-type":"application/json"},body:'{"action":"state"}'})).status,401);
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
  const page=await browser.newPage({viewport:{width:320,height:720}});
  await page.route("https://telegram.org/js/telegram-web-app.js",r=>r.fulfill({contentType:"application/javascript",body:"/* web fallback */"}));
  await page.goto(origin+"/telegram");
  await page.getByRole("heading",{name:"VETO in Telegram"}).waitFor();
  await page.getByRole("button",{name:"Language"}).click();
  await page.getByRole("heading",{name:"VETO в Telegram"}).waitFor();
  assert.equal(await page.getByRole("link",{name:"Открыть в Telegram"}).getAttribute("href"),"https://t.me/vetointelligence_bot?start=miniapp");
  await page.getByRole("link",{name:"Управлять привязкой"}).click();
  await page.getByRole("link",{name:/Sign in to VETO|Войти в VETO/}).waitFor();

  for(const [width,height,theme] of [[320,720,"dark"],[360,800,"light"],[375,800,"dark"],[390,844,"light"],
    [430,932,"dark"],[600,780,"light"],[700,840,"dark"],[820,740,"light"],[1024,768,"dark"],[1440,900,"light"],[880,340,"dark"]]){
    const app=await browser.newPage({viewport:{width,height}});
    await app.addInitScript(colorScheme=>{
      window.Telegram={WebApp:{initData:"simulated-native-bridge",colorScheme,version:"8.0",ready(){},expand(){},
        isVersionAtLeast(){return true;},safeAreaInset:{top:13,right:0,bottom:10,left:0},
        contentSafeAreaInset:{top:10,right:0,bottom:0,left:0},setHeaderColor(){},
        BackButton:{show(){},hide(){},onClick(){},offClick(){}},
      }};
    },theme);
    await app.route("**/api/veto-telegram",r=>{
      const a=r.request().postDataJSON().action;
      const profile={linked:true,pending:false,approved:false,locale:"en",botAvailable:true,ton:true,
        preferences:{enabled:false,critical:true,important:true,informational:false,timezone:"UTC",quiet:null,
          instruments:[],venues:[],strategies:[],events:[]}};
      return r.fulfill({json:a==="state"?profile:a==="paper"?{available:true,runs:[],decisions:[],period:null}:
        a==="market"?{market:{symbol:"TON/USD",source:"CoinGecko",stale:false,points:[[Date.now()-1000,2],[Date.now(),2.1]]}}:{ok:true}});
    });
    await app.goto(origin+"/telegram?view=markets");
    await app.getByRole("img",{name:"TON price over 24 hours"}).waitFor();
    await app.getByRole("button",{name:"Overview"}).click();
    await app.getByRole("heading",{name:"Intelligence desk"}).waitFor();
    assert.equal(await app.locator(".tg-shell").getAttribute("data-theme"),theme);
    await app.getByRole("button",{name:"Markets"}).click();
    await app.getByRole("img",{name:"TON price over 24 hours"}).waitFor();
    assert.ok(await app.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    await app.getByRole("button",{name:"Overview"}).click();
    await app.getByRole("button",{name:"Alerts",exact:true}).click();
    await app.getByRole("button",{name:"Save preferences"}).click();
    await app.getByText("Preferences saved").waitFor();
    assert.ok(await app.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    await app.close();
    console.log(`PASS ${width} × ${height} · ${theme}`);
  }
}finally{
  await browser?.close();
  server.kill("SIGTERM");
}
