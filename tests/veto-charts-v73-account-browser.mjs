import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root=fileURLToPath(new URL("../",import.meta.url));
const address="http://127.0.0.1:4403";
const server=spawn(process.execPath,[root+"node_modules/vite/bin/vite.js","preview",
  "--config","review/charts/vite.config.ts","--host","127.0.0.1",
  "--port","4403","--strictPort"],{cwd:root,stdio:["ignore","pipe","pipe"]});
const stderr=[];server.stderr.on("data",v=>stderr.push(String(v)));
let browser;
try{
  let ready=false;
  for(let i=0;i<100;i++){
    try{ready=(await fetch(address)).ok;}catch{}
    if(ready)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(ready,"V73 source-pinned preview unavailable: "+stderr.join(""));
  browser=await chromium.launch({executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,
    headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const width of [390,1440]){
    const ctx=await browser.newContext({
      viewport:{width,height:900},isMobile:width<700,hasTouch:width<700,
      reducedMotion:"reduce",
    });
    await ctx.route("https://telegram.org/js/telegram-web-app.js",r=>
      r.fulfill({status:200,contentType:"application/javascript",body:"window.Telegram={WebApp:{initData:''}};"}));
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(address+"/account");
    const account=page.locator("[data-v73-account]");
    await account.waitFor({timeout:15000});
    assert.equal(await account.getByRole("button",{name:"Регистрация",exact:true}).getAttribute("aria-pressed"),"true");
    assert.equal(await page.locator("#vc73-email").count(),1);
    const rect=await account.boundingBox();
    assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=width+4,"account must fit viewport");
    await account.getByRole("button",{name:"Вход",exact:true}).click();
    assert.equal(await account.getByRole("button",{name:"Вход",exact:true}).getAttribute("aria-pressed"),"true");
    await account.getByRole("button",{name:"Регистрация",exact:true}).click();
    await account.locator("#vc73-email").fill("not-email");
    const next=account.getByRole("button",{name:"Продолжить с email"});
    if(await next.isEnabled()){
      await next.click();
      await account.getByRole("alert").waitFor();
      assert.match(await account.getByRole("alert").innerText(),/корректный email/);
    }else{
      assert.equal(await account.locator("#vc73-email").inputValue(),"not-email");
      assert.equal(await next.isDisabled(),true,"invalid email cannot start OTP delivery");
    }
    await account.getByRole("link",{name:"VETO CHARTS"}).click();
    assert.ok(page.url()===address+"/"||page.url()===address,
      "back returns to the public landing without institutional auth");
    assert.deepEqual(errors,[]);
    console.log("PASS V73 "+width+"px: account route, responsive, local validation");
    await ctx.close();
  }
}finally{await browser?.close();server.kill("SIGTERM");}
