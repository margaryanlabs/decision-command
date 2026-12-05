import {test} from "node:test";
import {createHash} from "node:crypto";
import {decodeBinanceFlow,archivedBinancePositioning} from "../services/veto_sentinel/binance-flow.mjs";
const h=b=>createHash("sha256").update(b).digest("hex");
function fixtures(){
 const start=1796464800000,end=start+3600000,receivedAt=end+2000,admittedAt=end+3000,cutoff=end+4000;
 const index={sourceId:"BINANCE_USDM_TRADE_KLINE",observationKind:"AGGRESSOR_FLOW_WINDOW",venue:"binance",quoteCurrency:"USDT",profile:"CRYPTO_PERPETUAL",marketType:"perpetual",contractType:"LINEAR",providerSymbol:"BTCUSDT",instrumentId:"BINANCE:USDM:BTCUSDT",contractSpecId:"fixture-linear",interval:"1h",eventAt:end,observedAt:receivedAt,admittedAt,evidenceId:"fixture-e1",revision:"1",rightsReceiptId:"fixture-rights"};
 const capture={schema:"sentinel-binance-kline-capture-v1",request:{symbol:"BTCUSDT",path:"/fapi/v1/klines",host:"fapi.binance.com",market:"USD_M",interval:"1h",startTime:start,endTime:end-1,startedAt:end+1000},receivedAt,rows:[[start,"100","110","90","105","10",end-1,"1000",100,"6","600","0"]]};
 return {index,capture,cutoff};
}
function decoderChecks(){
 const {index,capture}=fixtures(),run=(a=capture,b=index)=>decodeBinanceFlow(a,b),d=run(),bad=x=>x.state==="INSUFFICIENT_DATA";
 const row=(i,v)=>({...capture,rows:[capture.rows[0].map((x,j)=>i===j?v:x)]});
 const req=x=>({...capture,request:{...capture.request,...x}});
 const cases=[
 ["quote volume",d.feature.buy===600&&d.feature.sell===400],
 ["unknown source publication",d.publicationAt===null],
 ["symbol",bad(run(req({symbol:"ETHUSDT"})))],
 ["wrong endpoint",bad(run(req({path:"/fapi/v1/markPriceKlines"})))],
 ["wrong host",bad(run(req({host:"dapi.binance.com"})))],
 ["wrong contract",bad(run(capture,{...index,contractType:"INVERSE"}))],
 ["wrong quote",bad(run(capture,{...index,quoteCurrency:"USD"}))],
 ["open request",bad(run(req({startedAt:index.eventAt-1})))],
 ["wrong close",bad(run(row(6,index.eventAt)))],
 ["buy exceeds total",bad(run(row(10,"1001")))],
 ["negative volume",bad(run(row(7,"-1")))],
 ["zero trades",bad(run(row(8,0)))],
 ["zero volume",bad(run(row(7,"0")))],
 ["multiple rows",bad(run({...capture,rows:[...capture.rows,...capture.rows]}))],
 ["bad OHLC",bad(run(row(2,"80")))],
 ["observed clock mismatch",bad(run({...capture,receivedAt:index.observedAt+1}))]
 ];
 for(const [n,v] of cases)if(!v)throw Error(n);
 return cases.length;
}
test("Binance closed kline decoder",()=>{decoderChecks();});
test("archive to positioning with recomputed provider fields",()=>{
 const {index,capture,cutoff}=fixtures(),raw=Buffer.from(JSON.stringify(capture)),decoded=decodeBinanceFlow(capture,index).feature;
 const e={...index,assetClass:"crypto",identityConfirmed:true,session:"24x7",calendar:"24x7",coverage:"PARTIAL",rawDataHash:h(raw),rightsReceiptId:"fixture-rights",rights:{research:true},availableAt:index.admittedAt};
 const grant={sourceId:index.sourceId,observationKind:index.observationKind,research:true,rightsReceiptId:e.rightsReceiptId,validFrom:index.eventAt-3600000,validUntil:cutoff+1000};
 const pack=(f=decoded,receipt=e)=>Buffer.from(JSON.stringify({schema:"sentinel-normalized-archive-v1",receipt,feature:f}));
 const run=(b=pack(),idx=index,bytes=raw,g=grant,t=cutoff,age=10000)=>archivedBinancePositioning(bytes,b,{...idx,rawSha256:h(raw),normalizedSha256:h(b)},g,t,age);
 const v=run(),bad=x=>x.state==="INSUFFICIENT_DATA";
 const cases=[
 ["computed ratio",v.state==="OBSERVED_FEATURES"&&v.metrics.aggressorImbalance===.2],
 ["local admission only",v.availabilityMode==="LOCAL_ADMISSION_ONLY"&&v.sourcePublicationAt===null&&!v.commercialReady],
 ["normalized value forged despite matching hash",bad(run(pack({...decoded,buy:999,sell:1})))],
 ["coverage inflated",bad(run(pack(decoded,{...e,coverage:"SOURCE_COMPLETE"})))],
 ["raw tamper",bad(run(pack(),index,Buffer.from("changed")))],
 ["grant does not cover full period",bad(run(pack(),index,raw,{...grant,validFrom:index.eventAt-1}))],
 ["missing grant",bad(run(pack(),index,raw,null))],
 ["future cutoff",bad(run(pack(),index,raw,grant,index.admittedAt-1))],
 ["stale source",bad(run(pack(),index,raw,grant,cutoff,1))],
 ["no authority",v.score===null&&v.tradeAuthorized===false]
 ];
 for(const [n,ok] of cases)if(!ok)throw Error(n);
});
