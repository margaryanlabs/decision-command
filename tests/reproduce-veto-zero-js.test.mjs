/** VETO ZERO Node 22+ research guard tests using the exact frozen real archive.
 * A passing retrospective reproduction is NOT scientific validation or trading authorization.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtempSync,cpSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
import {loadFrozen,reproduce,verifyPublished} from "../scripts/reproduce-veto-zero-js.mjs";
const folder=resolve("research/veto_zero/frozen_sources/2026-11-01T100000Z");
const copy=x=>structuredClone(x);
const archived=loadFrozen(folder),recalculated=reproduce(archived);
const original=JSON.parse(readFileSync(join(folder,"walkforward_js_crosscheck.json"),"utf8"));
function mutateArchive(modify,reason){
 const dir=mkdtempSync(join(tmpdir(),"veto-js-research-"));
 try{
  for(const name of ["BTCUSDT.json","ETHUSDT.json","SOLUSDT.json","manifest.json"])
   cpSync(join(folder,name),join(dir,name));
  modify(dir);
  assert.throws(()=>loadFrozen(dir),reason);
 }finally{rmSync(dir,{recursive:true,force:true});}
}
test("real frozen sources reproduce the saved JS retrospective report",()=>{
 const check=verifyPublished(recalculated,original);
 assert.deepEqual(check.errors,[]);
 assert.equal(check.parity,"PASS");
 assert.equal(recalculated.folds.length,4);
 assert.equal(recalculated.pooled.test_rows,1152);
 assert.equal(recalculated.pooled.events,154);
 assert.equal(recalculated.pooled.four_better_folds,2);
});
test("recomputed source hashes and Git blobs match the archived reference",()=>{
 for(const sym of ["BTC","ETH","SOL"]){
  assert.equal(archived.git_blobs[sym],original.source_git_blobs[sym]);
  assert.equal(archived.source_sha256[sym],recalculated.source_sha256[sym]);
 }
});
test("reject mutation of frozen source bytes",()=>{
 mutateArchive(dir=>{const p=join(dir,"BTCUSDT.json");writeFileSync(p,readFileSync(p,"utf8")+" ");},/BAD_SOURCE_DIGEST/);
});
test("reject fabricated scientific approval in source manifest",()=>{
 mutateArchive(dir=>{
  const p=join(dir,"manifest.json"),m=JSON.parse(readFileSync(p,"utf8"));
  m.scientific_validated=true;writeFileSync(p,JSON.stringify(m));
 },/BAD_MANIFEST/);
});
test("reject an amended source calendar even when hashes are updated",()=>{
 mutateArchive(dir=>{
  const p=join(dir,"ETHUSDT.json"),bars=JSON.parse(readFileSync(p,"utf8"));
  for(const bar of bars){bar[0]-=3600000;bar[6]-=3600000;}
  const bytes=JSON.stringify(bars)+"\n";writeFileSync(p,bytes);
  const manifestPath=join(dir,"manifest.json"),manifest=JSON.parse(readFileSync(manifestPath,"utf8"));
  manifest.files.ETHUSDT.sha256=createHash("sha256").update(bytes).digest("hex");
  manifest.files.ETHUSDT.bytes=Buffer.byteLength(bytes);
  manifest.files.ETHUSDT.first_open_utc=new Date(bars[0][0]).toISOString();
  manifest.files.ETHUSDT.last_close_utc=new Date(bars.at(-1)[0]+3600000).toISOString();
  writeFileSync(manifestPath,JSON.stringify(manifest));
 },/CROSS_ASSET_TIME_MISMATCH/);
});
test("reject manipulated published risk performance and outcome counts",()=>{
 let r=copy(original);r.folds[0].brier.four+=.01;
 assert.equal(verifyPublished(recalculated,r).parity,"FAIL");
 r=copy(original);r.folds[1].events+=1;
 assert.equal(verifyPublished(recalculated,r).parity,"FAIL");
});
test("reject conflicting Git blob identity even when numbers match",()=>{
 const r=copy(original);r.source_git_blobs.BTC="0".repeat(40);
 assert.equal(verifyPublished(recalculated,r).parity,"FAIL");
});
test("reject forged raw candle close time even with matching updated source SHA256",()=>{
 mutateArchive(dir=>{
  const p=join(dir,"BTCUSDT.json"),rows=JSON.parse(readFileSync(p,"utf8"));
  rows[12][6]+=1000;
  const bytes=JSON.stringify(rows)+"\n";writeFileSync(p,bytes);
  const mf=join(dir,"manifest.json"),m=JSON.parse(readFileSync(mf,"utf8"));
  m.files.BTCUSDT.sha256=createHash("sha256").update(bytes).digest("hex");
  m.files.BTCUSDT.bytes=Buffer.byteLength(bytes);
  writeFileSync(mf,JSON.stringify(m));
 },/BAD_CANDLE_CLOSE_TIME/);
});
test("retrospective report cannot authorize live trading",()=>{
 assert.equal(recalculated.validated_alpha,false);
 assert.equal(recalculated.trade_execution_enabled,false);
 assert.equal(recalculated.independent_replication,false);
 assert.equal(verifyPublished(recalculated,original).trading_admission,"DENIED");
});
