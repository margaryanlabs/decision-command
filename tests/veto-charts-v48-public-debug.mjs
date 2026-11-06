import { chromium } from "playwright";

const publicUrl = "https://veto-charts-v10-review.onrender.com/";
const browser = await chromium.launch({
  executablePath:process.env.VETO_CHROMIUM_EXECUTABLE || undefined,
  headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],
});
try {
  const page=await browser.newPage({viewport:{width:390,height:840}});
  const traces=[];
  page.on("pageerror",e=>traces.push({type:"pageerror",message:e.message,stack:e.stack?.slice(0,1500)}));
  page.on("console",m=>{if(m.type()==="error")traces.push({type:"console",message:m.text().slice(0,1700)})});
  page.on("requestfailed",r=>traces.push({type:"requestfailed",url:r.url(),why:r.failure()?.errorText}));
  page.on("response",r=>{if(r.status()>=400)traces.push({type:"bad-response",code:r.status(),url:r.url()})});
  try {
    const res=await page.goto(publicUrl+"?render-v48-debug="+Date.now(),
      {waitUntil:"domcontentloaded",timeout:16000});
    await page.waitForTimeout(1800);
    const before=(await page.locator("body").innerText()).slice(0,2800);
    if(before.includes("Something went wrong")) {
      const reveal=page.getByText("Show Error");
      if(await reveal.count())await reveal.first().click();
      await page.waitForTimeout(300);
    }
    const after=(await page.locator("body").innerText()).slice(0,5000);
    console.log("@@V48_PUBLIC_DEBUG",JSON.stringify({url:page.url(),status:res?.status(),
      title:await page.title(),before,after,traces:traces.slice(0,25)}));
  }catch(e){console.log("@@V48_PUBLIC_DEBUG",JSON.stringify({fatal:String(e),traces:traces.slice(0,25)}));}
} finally {
  await browser.close();
}
