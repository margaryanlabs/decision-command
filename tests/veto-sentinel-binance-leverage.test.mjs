import {test} from "node:test";
import {createHash} from "node:crypto";
import {joinedBinanceLeverage} from "../services/veto_sentinel/binance-leverage.mjs";
test("LVI uses exact same-window OI and quote-volume captures",()=>{
 const start=1796464800000,end=start+3600000,cutoff=end+5000;
 const scope={instrumentId:"BINANCE:USDM:BTCUSDT",providerSymbol:"BTCUSDT",venue:"binance",quoteCurrency:"USDT",profile:"CRYPTO_PERPETUAL",marketType:"perpetual",contractType:"LINEAR",contractSpecId:"fixture",interval:"1h"};
 const oi={schema:"sentinel-binance-oi-capture-v1",request:{host:"fapi.binance.com",path:"/futures/data/openInterestHist",symbol:"BTCUSDT",period:"1h",startTime:end,endTime:end,startedAt:end+1000},receivedAt:end+2000,rows:[{symbol:"BTCUSDT",timestamp:end,sumOpenInterest:"20",sumOpenInterestValue:"2000"}]};
 const kl={schema:"sentinel-binance-kline-capture-v1",request:{host:"fapi.binance.com",path:"/fapi/v1/klines",market:"USD_M",symbol:"BTCUSDT",interval:"1h",startTime:start,endTime:end-1,startedAt:end+1000},receivedAt:end+1000,rows:[[start,"100","110","90","105","10",end-1,"1000",100,"6","600","0"]]};
 const idx=(o,kind,source,id)=>({...scope,sourceId:source,observationKind:kind,evidenceId:id.repeat(64),revision:"1",rightsReceiptId:id,eventAt:end,observedAt:o.receivedAt,admittedAt:o.receivedAt+1000});
 const a=idx(oi,"OI_STATISTIC","BINANCE_USDM_OI_STATISTICS","a"),b=idx(kl,"AGGRESSOR_FLOW_WINDOW","BINANCE_USDM_TRADE_KLINE","b");
 const grant=i=>({sourceId:i.sourceId,observationKind:i.observationKind,rightsReceiptId:i.rightsReceiptId,research:true,validFrom:start-1000,validUntil:cutoff+1000});
 const approval={...scope,oiSourceId:a.sourceId,volumeSourceId:b.sourceId,oiValueField:"sumOpenInterestValue",oiUnit:"QUOTE_NOTIONAL",volumeUnit:"QUOTE_NOTIONAL",timestampMeaning:"PERIOD_END",status:"RESEARCH_APPROVED",receiptId:"fixture-semantics",validFrom:start-1000,validUntil:cutoff+1000};
 const pack=x=>Buffer.from(JSON.stringify(x)),digest=x=>createHash("sha256").update(x).digest("hex");
 const run=(o=oi,k=kl,i=a,j=b,p=approval,g=grant(a),z=grant(b),now=cutoff,age=10000)=>{const x=pack(o),y=pack(k);return joinedBinanceLeverage(x,{rawSha256:digest(x),...i},g,y,{rawSha256:digest(y),...j},z,p,now,age)};
 const v=run(),bad=x=>x.state==="INSUFFICIENT_DATA";
 const cases=[
 ["ratio",v.state==="OBSERVED_FEATURES"&&v.metrics.oiToTrailingVolume===2],
 ["window",v.metrics.volumeWindowMs===3600000],
 ["funding withheld",v.metrics.fundingRate===null],
 ["no score",v.score===null&&!v.tradeAuthorized&&!v.commercialReady],
 ["two constituents",v.constituentEvidenceIds.length===2],
 ["latest admission",v.availableAt===a.admittedAt],
 ["no publication inference",v.sourcePublicationAt===null],
 ["no approval",bad(run(oi,kl,a,b,null))],
 ["base unit rejected",bad(run(oi,kl,a,b,{...approval,oiUnit:"BASE"}))],
 ["wrong time convention",bad(run(oi,kl,a,b,{...approval,timestampMeaning:"PERIOD_START"}))],
 ["scope mismatch",bad(run(oi,kl,a,{...b,providerSymbol:"ETHUSDT"}))],
 ["timestamp mismatch",bad(run(oi,kl,{...a,eventAt:end-1}))],
 ["raw OI timestamp",bad(run({...oi,rows:[{...oi.rows[0],timestamp:end-1}]}))],
 ["negative OI",bad(run({...oi,rows:[{...oi.rows[0],sumOpenInterestValue:"-1"}]}))],
 ["zero OI inconsistent",bad(run({...oi,rows:[{...oi.rows[0],sumOpenInterestValue:"0"}]}))],
 ["wrong endpoint",bad(run({...oi,request:{...oi.request,path:"/fapi/v1/openInterest"}}))],
 ["multiple OI rows",bad(run({...oi,rows:[...oi.rows,...oi.rows]}))],
 ["raw tamper",bad(run(oi,kl,{...a,rawSha256:"0".repeat(64)}))],
 ["missing rights",bad(run(oi,kl,a,b,approval,null))],
 ["grant after volume begins",bad(run(oi,kl,a,b,approval,grant(a),{...grant(b),validFrom:start+1}))],
 ["future availability",bad(run(oi,kl,a,b,approval,grant(a),grant(b),end+2500))],
 ["stale",bad(run(oi,kl,a,b,approval,grant(a),grant(b),cutoff,1))]
 ];
 for(const [n,ok] of cases)if(!ok)throw Error(n);
});
