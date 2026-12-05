import assert from "node:assert/strict";
import test from "node:test";
import {portfolioWhatIf} from "../src/domain/veto-portfolio-what-if.ts";
const row=(instrumentId,baseUsd,shockPct)=>({instrumentId,baseUsd,proposedUsd:baseUsd,shockPct});

test("a complete loss of one large holding preserves a small surviving holding",()=>{
 const r=portfolioWhatIf([row("A",1e16,-100),row("B",1,0)]);
 assert.equal(r.base.stressedTotal,1);
 assert.equal(r.proposed.stressedTotal,1);
});
test("near-complete loss retains the direct nonnegative residual value",()=>{
 const shock=-99.99999999999999;
 const r=portfolioWhatIf([row("A",1e16,shock)]);
 assert.equal(r.base.stressedTotal,1e16*((100+shock)/100));
});
test("stress totals remain consistent with ordinary mixed scenarios",()=>{
 const r=portfolioWhatIf([row("A",700,-20),row("B",200,50),row("C",100,-100)]).base;
 assert.equal(r.stressedTotal,860);
 assert.equal(r.pnl,-140);
 assert.equal(r.returnPct,-14.000000000000002);
});
test("true complete loss still has zero residual value",()=>{
 const r=portfolioWhatIf([row("A",1e16,-100),row("B",1,-100)]).base;
 assert.equal(r.stressedTotal,0);
 assert.equal(r.returnPct,-100);
});
