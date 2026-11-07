/* Market Remembers V38 — real Chrome/WebGL/DOM smoke test on published static output.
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
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4358,'127.0.0.1',resolve)});
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.VETO_CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--use-angle=swiftshader']});
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},deviceScaleFactor:1,
    isMobile:width<700,hasTouch:width<700,reducedMotion:'reduce'});
  const page=await context.newPage();
  const pageErrors=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  const target='http://127.0.0.1:4358/market-remembers-v38/worlds/?cosmos=1';
  const response=await page.goto(target,{waitUntil:'commit',timeout:45000});
  assert.equal(response.status(),200,'Market V38 HTML must be publicly serveable');
  await page.waitForFunction(()=>window.MarketWorldIdentity?.version==='38.0.0' && !!window.MarketNativeUniverse && !!window.MarketUnifiedWorlds,undefined,{timeout:55000});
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
  const qaDir=path.join(root,'market-remembers-v38','qa');
  await mkdir(qaDir,{recursive:true});
  if(width<700)await page.screenshot({path:path.join(qaDir,width+'-events.png')});
  await page.locator('[data-v32-world="people"]').click({timeout:12000});
  await page.waitForFunction(()=>document.getElementById('app').dataset.mhMode==='people' &&
    window.MarketWorldIdentity.world==='people',{timeout:12000});
  assert.equal((await page.locator('#v37WorldTitle').innerText()).trim(),'ЛЮДИ');
  assert.equal(await page.locator('.hero').isVisible(),false);
  if(width<700)await page.screenshot({path:path.join(qaDir,width+'-people.png')});
  const initial=await page.evaluate(()=>{
   window.__v38InitialCanvas=window.MarketFourPlanets.canvas;
   window.__v38InitialRenderer=window.MarketFourPlanets.renderer;
   return {parent:window.__v38InitialCanvas.parentElement?.id,renderer:window.__v38InitialRenderer};
  });
  assert.equal(initial.parent,'v23Cosmos','must start in real solar scene');
  await page.locator('[data-v32-world="mirror"]').click({timeout:12000});
  await page.waitForFunction(()=>window.MarketWorldChambers?.active &&
    document.getElementById('v26Chamber').hidden===false,{timeout:14000});
  assert.equal((await page.locator('#v26Title').innerText()).trim(),'ЗЕРКАЛО');
  await page.waitForFunction(()=>window.MarketFourPlanets?.dockedWorld==='mirror' &&
   window.MarketFourPlanets.canvas.parentElement?.id==='v26Chamber',{timeout:12000});
  const stage=await page.evaluate(()=>({
   same:window.MarketFourPlanets.canvas===window.__v38InitialCanvas,
   renderer:window.MarketFourPlanets.renderer,
   width:window.MarketFourPlanets.canvas.getBoundingClientRect().width,
   visible:getComputedStyle(window.MarketFourPlanets.canvas).display!=='none'
  }));
  assert.equal(stage.same,true,'the planet must be the SAME WebGL canvas');
  assert.equal(stage.renderer,initial.renderer,'moving must not lose the active renderer');
  assert.ok(stage.width>=width*.85,'planet stage fills its viewport');
  assert.equal(stage.visible,true);
  if(width<700)await page.screenshot({path:path.join(qaDir,width+'-mirror-live.png'),timeout:30000});
  await page.locator('[data-v29-world="agora"]').click({timeout:11000});
  await page.waitForFunction(()=>window.MarketFourPlanets?.dockedWorld==='agora' &&
   window.MarketWorldChambers?.world==='agora',{timeout:12000});
  assert.equal(await page.evaluate(()=>window.MarketFourPlanets.canvas===window.__v38InitialCanvas),true);
  assert.equal((await page.locator('#v26Title').innerText()).trim(),'ДИСКУССИИ');
  // The mobile pointer journey is covered above. On desktop, independently
  // exercise real keyboard access: Chromium SwiftShader can stall synthetic
  // pointer dispatch while continuously repainting the docked WebGL canvas.
  // This still dispatches a trusted user Enter input, not HTMLElement.click().
  const mirrorReturn=page.locator('[data-v29-world="mirror"]');
  if(width<700)await mirrorReturn.click({timeout:11000});
  else {
   await mirrorReturn.focus({timeout:11000});
   await mirrorReturn.press('Enter',{timeout:11000});
  }
  await page.waitForFunction(()=>window.MarketFourPlanets?.dockedWorld==='mirror',{timeout:12000});
  await page.locator('#v26Back').click({timeout:10000});
  await page.waitForFunction(()=>!window.MarketWorldChambers?.active &&
    window.MarketWorldIdentity.world==='people',{timeout:16000});
  const back=await page.evaluate(()=>({
   same:window.MarketFourPlanets.canvas===window.__v38InitialCanvas,
   parent:window.MarketFourPlanets.canvas.parentElement?.id,
   renderer:window.MarketFourPlanets.renderer,
   docked:window.MarketFourPlanets.dockedWorld
  }));
  assert.equal(back.same,true);
  assert.equal(back.parent,'v23Cosmos');
  assert.equal(back.docked,'');
  assert.equal(back.renderer,initial.renderer);
  await page.evaluate(()=>window.MarketNativeUniverse.open());
  await page.locator('[data-v23-world="decisions"]').click({timeout:14000});
  await page.waitForFunction(()=>window.MarketWorldChambers?.world==='decisions' &&
   window.MarketWorldChambers.active &&
   window.MarketFourPlanets.dockedWorld==='decisions',{timeout:18000});
  assert.equal(await page.evaluate(()=>window.MarketFourPlanets.canvas===window.__v38InitialCanvas),true);
  await page.locator('#v26Back').click({timeout:12000});
  await page.waitForFunction(()=>!window.MarketWorldChambers?.active &&
   window.MarketNativeUniverse.active &&
   window.MarketFourPlanets.canvas.parentElement?.id==='v23Cosmos',{timeout:15000});
  assert.deepEqual(pageErrors,[],'all original and V38 JS scripts must run without page errors');
  console.log('PASS Market V38 real browser '+width+'px: Russian six worlds, EVENT chronology, PEOPLE native scene, persistent GPU MIRROR→AGORA→MIRROR, return→solar→DECISIONS');
  await context.close();
 }
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
