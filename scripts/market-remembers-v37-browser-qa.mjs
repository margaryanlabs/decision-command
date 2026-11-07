/* Market Remembers V37 — real Chrome/WebGL/DOM smoke test on published static output.
 * Run only in the isolated VETO Charts review build, never on production VETO.
 * No account sign-in, no local record submission, no back-end write.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const root=path.resolve(fileURLToPath(new URL('../dist/charts-review/',import.meta.url)));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
 try{
  const parsed=new URL(req.url,'http://localhost');
  const pathname=decodeURIComponent(parsed.pathname);
  const relative=pathname.replace(/^\/+/, '')||'index.html';
  let file=path.resolve(root,relative);
  if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);res.end();return;}
  const info=await stat(file).catch(()=>null);
  if(info?.isDirectory())file=path.join(file,'index.html');
  const found=await stat(file).catch(()=>null);
  if(!found?.isFile()){res.writeHead(404);res.end('Not found '+relative);return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});
  res.end(await readFile(file));
 }catch(e){res.writeHead(500);res.end('Internal static QA server error');}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4357,'127.0.0.1',resolve)});
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--use-angle=swiftshader']});
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:1,
    isMobile:width<700,hasTouch:width<700,reducedMotion:'reduce'});
  const page=await context.newPage();
  const pageErrors=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  const target='http://127.0.0.1:4357/market-remembers-v37/worlds/?cosmos=1';
  const response=await page.goto(target,{waitUntil:'commit',timeout:45000});
  assert.equal(response.status(),200,'Market V37 HTML must be publicly serveable');
  await page.waitForFunction(()=>window.MarketWorldIdentity?.version==='37.0.0' && !!window.MarketNativeUniverse && !!window.MarketUnifiedWorlds,undefined,{timeout:55000});
  assert.equal((await page.locator('[data-v23-world="people"] .v23-word strong').innerText()).trim(),'ЛЮДИ');
  assert.equal((await page.locator('[data-v23-world="events"] .v23-word strong').innerText()).trim(),'СОБЫТИЯ');
  if(!(await page.evaluate(()=>window.MarketNativeUniverse.active)))
   await page.evaluate(()=>window.MarketNativeUniverse.open());
  await page.locator('#v24EventOrbit').click({timeout:13000});
  await page.waitForFunction(()=>document.getElementById('app').dataset.mhMode==='events' &&
    !window.MarketNativeUniverse.active && window.MarketWorldIdentity.world==='events',{timeout:16000});
  assert.equal((await page.locator('#v37WorldTitle').innerText()).trim(),'СОБЫТИЯ');
  assert.equal(await page.locator('#mhChronosphere [data-mh-chrono-event]').count(),4);
  assert.equal(await page.locator('#mhHistoryPanel').isVisible(),true);
  assert.equal(await page.locator('.hero').isVisible(),false);
  const qaDir=path.join(root,'market-remembers-v37','qa');
  await mkdir(qaDir,{recursive:true});
  if(width<700)await page.screenshot({path:path.join(qaDir,width+'-events.png')});
  await page.locator('[data-v32-world="people"]').click({timeout:12000});
  await page.waitForFunction(()=>document.getElementById('app').dataset.mhMode==='people' &&
    window.MarketWorldIdentity.world==='people',{timeout:12000});
  assert.equal((await page.locator('#v37WorldTitle').innerText()).trim(),'ЛЮДИ');
  assert.equal(await page.locator('.hero').isVisible(),false);
  if(width<700)await page.screenshot({path:path.join(qaDir,width+'-people.png')});
  await page.locator('[data-v32-world="mirror"]').click({timeout:12000});
  await page.waitForFunction(()=>window.MarketWorldChambers?.active &&
    document.getElementById('v26Chamber').hidden===false,{timeout:14000});
  assert.equal((await page.locator('#v26Title').innerText()).trim(),'ЗЕРКАЛО');
  await page.locator('#v26Back').click({timeout:10000});
  await page.waitForFunction(()=>!window.MarketWorldChambers?.active &&
    window.MarketWorldIdentity.world==='people',{timeout:16000});
  assert.deepEqual(pageErrors,[],'all original and V37 JS scripts must run without page errors');
  console.log('PASS Market V37 real browser '+width+'px: Russian six worlds, EVENT chronology, PEOPLE native scene, MIRROR room and Android-style return');
  await context.close();
 }
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
