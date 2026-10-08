import assert from "node:assert/strict";
import test from "node:test";
import {bitcoinUtxoExample, ethereumGasExample, tokenValuationExample} from "../src/domain/education/crypto-math.ts";

test("UTXO conservation: inputs equal recipient + change + fee",()=>{
 const x=bitcoinUtxoExample({inputA:70000,inputB:50000,receiver:90000,fee:2000});
 assert.equal(x.inputTotal,120000);
 assert.equal(x.change,28000);
 assert.equal(x.inputTotal,x.receiver+x.change+x.fee);
 assert.equal(x.valid,true);
});
test("UTXO insufficient amount does not create a negative change output",()=>{
 const x=bitcoinUtxoExample({inputA:10,inputB:20,receiver:29,fee:3});
 assert.equal(x.valid,false);
 assert.equal(x.change,null);
 assert.equal(x.shortfall,2);
});
test("UTXO invalid data remains bounded and finite",()=>{
 const x=bitcoinUtxoExample({inputA:NaN,inputB:Infinity,receiver:1,fee:-100});
 assert.equal(x.inputTotal,0);
 assert.equal(x.fee,0);
 assert.equal(x.valid,false);
});
test("Ethereum effective gas cost and components agree",()=>{
 const x=ethereumGasExample({gasUsed:45000,baseFeeGwei:20,tipGwei:5});
 assert.ok(Math.abs(x.totalEth-.001125)<1e-13);
 assert.ok(Math.abs(x.baseBurnedEth-.0009)<1e-13);
 assert.ok(Math.abs(x.priorityEth-.000225)<1e-13);
 assert.ok(Math.abs(x.totalEth-x.baseBurnedEth-x.priorityEth)<1e-13);
});
test("gas inputs sanitised and zero gas is zero cost",()=>{
 const x=ethereumGasExample({gasUsed:0,baseFeeGwei:NaN,tipGwei:-2});
 assert.equal(x.totalEth,0);
 assert.equal(x.priorityEth,0);
});
test("capitalisation and FDV are multiplication not executable exit proceeds",()=>{
 const x=tokenValuationExample({circulating:1000000,totalSupply:5000000,price:2});
 assert.equal(x.marketCap,2000000);
 assert.equal(x.illustrativeFdv,10000000);
 assert.equal(x.locked,4000000);
 assert.equal(x.circulatingSharePct,20);
});
test("assumed diluted supply is always at least circulating supply",()=>{
 const x=tokenValuationExample({circulating:1000,totalSupply:50,price:10});
 assert.equal(x.totalSupply,1000);
 assert.equal(x.illustrativeFdv,x.marketCap);
});
