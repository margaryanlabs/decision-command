import {test} from "node:test";
import {priceFeature,contagionResearch} from "../src/domain/veto-sentinel-multiasset.mjs";
function checks(){
 const start=1000000,step=60000,policy={cutoff:start+41*step,maxAgeMs:42*step,maxLatestAgeMs:2*step,window:20,intervalMs:step,downThreshold:-0.005};
 const make=(profile,cls,type,id,basis,i,value,extra={})=>({receipt:{profile,assetClass:cls,marketType:type,instrumentId:id,venue:"fixture-"+id,sourceId:"fixture-source",identityConfirmed:true,quoteCurrency:"USD",session:"fixture",calendar:"fixture-"+id,contractSpecId:id+"spec",evidenceId:id+"-"+i,revision:"1",rightsReceiptId:id+"rights",rawDataHash:"a".repeat(64),coverage:"PARTIAL",rights:{research:true},eventAt:start+i*step,observedAt:start+i*step+1,availableAt:start+i*step+2},seriesId:id,calendarReceiptId:"verified-fixture-common-grid",slot:i+1,closed:true,kind:"CLOSED_PRICE",unit:"QUOTE_PER_UNIT",basis,value,...extra});
 const eq=(i,v)=>make("EQUITY","equity","spot","EQ","POINT_IN_TIME_SPLIT_ADJUSTED_PRICE",i,v);
 const fx=(i,v)=>make("FX_SPOT","fx","spot","FX","SPOT_QUOTE_PER_BASE",i,v,{baseCurrency:"EUR"});
 const fu=(i,v)=>make("COMMODITY_FUTURE","commodity","future","FUT","SAME_EXPIRY_SETTLEMENT",i,v,{expiryAt:start+100*step});
 const rate=(i,v)=>make("FIXED_INCOME","fixed_income","spot","BOND","SAME_INSTRUMENT_YIELD",i,v,{kind:"OBSERVED_YIELD",unit:"DECIMAL_RATE"});
 const opt=(i,v)=>make("OPTION","option","option","OPT","SAME_OPTION_CONTRACT_IV",i,v,{kind:"OBSERVED_IMPLIED_VOLATILITY",unit:"DECIMAL_VOLATILITY",expiryAt:start+100*step,underlyingId:"EQ",strike:100,optionSide:"CALL",ivMethod:"fixture"});
 const f=(a,b,p=policy)=>priceFeature(a,b,p),bad=x=>x.state==="INSUFFICIENT_DATA",near=(x,y)=>Math.abs(x-y)<1e-10;
 const A=[eq(0,100)],B=[fx(0,1.1)];
 for(let i=1;i<=40;i++){const d=i%2?-.01:.02;A.push(eq(i,A.at(-1).value*Math.exp(d)));B.push(fx(i,B.at(-1).value*Math.exp(i<=20?d:-d)))}
 const run=(a=A,b=B,p=policy)=>contagionResearch(a,b,p),c=run();
 const patch=(xs,i,fn)=>xs.map((v,j)=>i===j?fn(v):v);
 const t=[
 ["equity",near(f(eq(0,100),eq(1,110)).value,Math.log(1.1))],
 ["FX",f(fx(0,1.1),fx(1,1.2)).metric==="logPriceReturn"],
 ["FX direction",bad(f(fx(0,1.1),{...fx(1,1.2),baseCurrency:"GBP"}))],
 ["futures negative",f(fu(0,-10),fu(1,5)).value===15],
 ["futures roll",bad(f(fu(0,10),{...fu(1,11),expiryAt:start+101*step}))],
 ["futures expired",bad(f({...fu(0,10),expiryAt:start+step},{...fu(1,11),expiryAt:start+step}))],
 ["yield bps",near(f(rate(0,.04),rate(1,.042)).value,20)],
 ["negative yield",near(f(rate(0,-.01),rate(1,-.02)).value,-100)],
 ["options IV points",near(f(opt(0,.2),opt(1,.25)).value,5)],
 ["options strike",bad(f(opt(0,.2),{...opt(1,.25),strike:110}))],
 ["options method",bad(f(opt(0,.2),{...opt(1,.25),ivMethod:"other"}))],
 ["not closed",bad(f(eq(0,100),{...eq(1,110),closed:false}))],
 ["split basis",bad(f(eq(0,100),{...eq(1,110),basis:"RAW_PRICE"}))],
 ["gap",bad(f(eq(0,100),eq(2,110)))],
 ["wrong calendar proof",bad(f(eq(0,100),{...eq(1,110),calendarReceiptId:"other"}))],
 ["wrong source",bad(f(eq(0,100),{...eq(1,110),receipt:{...eq(1,110).receipt,sourceId:"other"}}))],
 ["post cutoff",bad(f(eq(0,100),eq(1,110),{...policy,cutoff:start+step}))],
 ["unlicensed",bad(f(eq(0,100),{...eq(1,110),receipt:{...eq(1,110).receipt,rights:{}}}))],
 ["invalid price",bad(f(eq(0,0),eq(1,110)))],
 ["observed correlation",c.state==="OBSERVED_ASSOCIATION"],
 ["previous positive",near(c.previous.correlation,1)],
 ["current negative",near(c.current.correlation,-1)],
 ["correlation shift",near(c.correlationChange,-2)],
 ["joint downside prior",c.previous.jointDownCount===10],
 ["joint downside current",c.current.jointDownCount===0],
 ["no cause",c.causalClaim===false&&c.score===null&&c.tradeAuthorized===false],
 ["evidence 82",c.evidenceIds.length===82],
 ["missing slot",bad(run(A.slice(1),B))],
 ["unequal grid",bad(run(A,patch(B,2,v=>({...v,receipt:{...v.receipt,eventAt:v.receipt.eventAt+1}}))))],
 ["different currency",bad(run(A,B.map(v=>({...v,receipt:{...v.receipt,quoteCurrency:"EUR"}}))))],
 ["self",bad(run(A,A))],
 ["repeated receipt",bad(run(A,patch(B,3,v=>({...v,receipt:{...v.receipt,evidenceId:B[1].receipt.evidenceId}}))))],
 ["freshness",bad(run(A,B,{...policy,maxLatestAgeMs:1}))],
 ["small sample",bad(run(A,B,{...policy,window:19}))],
 ["zero variance",run(A,B.map(v=>({...v,value:1}))).current.correlation===null],
 ["partial coverage",c.coverage==="PARTIAL"],
 ["undefined conditional",run(A.map(v=>({...v,value:100})),B).current.conditionalDownBGivenA===null]
 ];
 for(const [n,v] of t)if(!v)throw Error(n);
 return t.length;
}
test("multiasset features and aligned cross-market windows",()=>{checks();});
