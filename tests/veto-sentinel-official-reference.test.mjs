import {test} from "node:test";
import {projectOfficialReference} from "../src/domain/veto-sentinel-official-reference.mjs";
function checks(){
 const now=1796464800000,rights={allowed:true,reviewId:"fixture-review",expiresMs:now+10000};
 const common={captureMs:now-1000,receiptId:"a".repeat(64),archiveState:"NOT_PERSISTED",receiptBasis:"NORMALIZED_CAPTURE",date:"2026-12-04",authorizesTrade:false};
 const fx={...common,version:"financial-fx-reference-v1",task:"FX_RESEARCH",source:"ECB_REFERENCE",symbol:"EURUSD",instrumentId:"fx:otc:EUR-USD",baseCurrency:"EUR",quoteCurrency:"USD",priceBasis:"ECB_DAILY_REFERENCE",rate:1.1,changePct:-.2,return20Pct:2,observations:21};
 const tr={...common,version:"financial-treasury-reference-v1",task:"TREASURY_CURVE",source:"US_TREASURY_PAR",scope:"US_TREASURY_CURRENT",basis:"US_TREASURY_PAR_YIELDS",twoYearPct:4.1,tenYearPct:4.5,spreadBps:40,shape:"POSITIVE"};
 const fr={kind:"FX_REFERENCE",symbol:"EURUSD"},rr={kind:"TREASURY_CURVE"};
 const run=(c=fx,r=fr,g=rights,t=now)=>projectOfficialReference(c,r,g,t),a=run(),b=run(tr,rr),bad=x=>x.state==="INSUFFICIENT_DATA";
 const cases=[
 ["fx reference",a.state==="CURRENT_REFERENCE"&&a.values[0].value===1.1],
 ["treasury reference",b.state==="CURRENT_REFERENCE"&&b.values[2].value===40],
 ["no event or availability inference",a.eventAt===null&&a.availableAt===null&&a.sourcePublicationAt===null],
 ["no history or trade",!a.historicalReplay&&!a.tradeAuthorized&&!a.executableQuote&&a.score===null],
 ["no commercial readiness",!b.commercialReady],
 ["wrong symbol",bad(run(fx,{...fr,symbol:"USDJPY"}))],
 ["currency mismatch",bad(run({...fx,quoteCurrency:"JPY"}))],
 ["wrong source",bad(run({...fx,source:"TWELVE_DATA"}))],
 ["wrong basis",bad(run({...fx,priceBasis:"EXECUTABLE_QUOTE"}))],
 ["invalid rate",bad(run({...fx,rate:0}))],
 ["invalid return",bad(run({...fx,changePct:-100}))],
 ["stale capture",bad(run({...fx,captureMs:now-10800001}))],
 ["future capture",bad(run({...fx,captureMs:now+1}))],
 ["future date",bad(run({...fx,date:"2026-12-06"}))],
 ["old date",bad(run({...fx,date:"2026-11-25"}))],
 ["invalid date",bad(run({...fx,date:"2026-11-31"}))],
 ["rights disabled",bad(run(fx,fr,{...rights,allowed:false}))],
 ["expired review",bad(run(fx,fr,{...rights,expiresMs:now}))],
 ["invalid digest",bad(run({...fx,receiptId:"bad"}))],
 ["spread mismatch",bad(run({...tr,spreadBps:41},rr))],
 ["curve mismatch",bad(run({...tr,shape:"INVERTED"},rr))],
 ["no inferred source mix",bad(run(tr,fr))],
 ["strip unrelated fields",!("privateData" in run({...fx,privateData:"secret"}))],
 ["no historical archive claim",a.archiveState==="NOT_PERSISTED"]
 ];
 for(const [n,ok] of cases)if(!ok)throw Error(n);
 return cases.length;
}
test("official FX and Treasury current reference only",()=>{checks();});
