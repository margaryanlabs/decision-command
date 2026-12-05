// Receipt consistency audit, not independent strategy validation.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const receipt=JSON.parse(readFileSync(new URL("./receipt.json",import.meta.url),"utf8"));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7);
assert.equal(receipt.data.minutes,3570);
assert.equal(receipt.results.length,6);
assert.equal(receipt.actualFills,false);
for(const r of receipt.results){
 assert.equal(r.actualFills,false);
 assert.equal(r.alphaAuthorized,false);
 assert.equal(r.paperAuthorized,false);
 assert.equal(r.liveAuthorized,false);
 near(r.markedReturnPct,(r.equity/10000-1)*100);
 near(r.curve.at(-1).equity,r.equity);
 assert.ok(r.drawdownPct>=0&&r.drawdownPct<=6);
 near(r.fees,r.fills.reduce((a,x)=>a+x.feeUsd,0));
 let active=null,balance=10000;
 for(const f of r.fills){
  assert.ok(f.notionalUsd>0&&f.notionalUsd<=2500);
  if(f.kind==="OPEN"){assert.equal(active,null);active=f;balance-=f.feeUsd;}
  else{assert.equal(f.kind,"CLOSE");assert.equal(active.decisionId,f.decisionId);near(active.quantity,f.quantity);balance+=f.grossPnlUsd-f.feeUsd;active=null;}
 }
 near(balance+r.fundingNet,r.balance);
 assert.equal(active?.decisionId??null,r.open?.decisionId??null);
 if(r.spread===null){assert.equal(r.fills.length,0);assert.equal(r.equity,10000);assert.equal(r.counts.BOOK_INSUFFICIENT_OR_STALE,3570);}
}
for(const spread of [2,8]){
 const a=receipt.results.find(x=>x.mode==="adaptive"&&x.spread===spread),b=receipt.results.find(x=>x.mode==="original"&&x.spread===spread);
 assert.equal(a.fills.filter(x=>x.kind==="OPEN").length,2);
 assert.equal(b.fills.filter(x=>x.kind==="OPEN").length,1);
 assert.equal(a.fills.filter(x=>x.kind==="CLOSE").length,1);
 assert.equal(b.fills.filter(x=>x.kind==="CLOSE").length,0);
 assert.ok(a.fills.find(x=>x.kind==="CLOSE").netPnlUsd<0);
 assert.ok(a.equity>b.equity);
 assert.ok(a.drawdownPct>b.drawdownPct);
 assert.equal(a.alternatives,2);
 assert.equal(a.ratchets,6);
}
