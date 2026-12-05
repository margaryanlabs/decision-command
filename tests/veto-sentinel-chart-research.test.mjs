import {test} from "node:test";
import {createHash} from "node:crypto";
import {decodeBinanceFlow} from "../services/veto_sentinel/binance-flow.mjs";
import {composeBinanceChartResearch} from "../services/veto_sentinel/chart-research.mjs";
import {projectSentinelChart,sentinelAskReference} from "../src/domain/veto-sentinel-chart-reference.mjs";
test("archive adapters compose chart evidence with period and receipt clocks",()=>{
 const start=1796464800000,end=start+3600000,anchor=end+3600000,now=anchor+1000,policy={maxAgeMs:7200000};
 const scope={venue:"binance",market_type:"perp",instrument:"BTCUSDT",base:"BTC",quote:"USDT",timeframe:"1h",anchor_close_ms:anchor,replay:false,intent:"REFERENCE"};
 const projection={status:"READY_LOCAL",version:"copilot-local-context-v1",scope,sliceKey:"fixture",source:"Binance/klines",focus:null,remote:"REFERENCE_ONLY"};
 const ident={instrumentId:"BINANCE:USDM:BTCUSDT",providerSymbol:"BTCUSDT",venue:"binance",quoteCurrency:"USDT",profile:"CRYPTO_PERPETUAL",marketType:"perpetual",contractType:"LINEAR",contractSpecId:"fixture",interval:"1h"};
 const kl={schema:"sentinel-binance-kline-capture-v1",request:{host:"fapi.binance.com",path:"/fapi/v1/klines",market:"USD_M",symbol:"BTCUSDT",interval:"1h",startTime:start,endTime:end-1,startedAt:end+1000},receivedAt:end+2000,rows:[[start,"100","110","90","105","10",end-1,"1000",100,"6","600","0"]]};
 const oi={schema:"sentinel-binance-oi-capture-v1",request:{host:"fapi.binance.com",path:"/futures/data/openInterestHist",symbol:"BTCUSDT",period:"1h",startTime:end,endTime:end,startedAt:end+1000},receivedAt:end+3000,rows:[{symbol:"BTCUSDT",timestamp:end,sumOpenInterest:"20",sumOpenInterestValue:"2000"}]};
 const pack=x=>Buffer.from(JSON.stringify(x)),h=x=>createHash("sha256").update(x).digest("hex");
 const make=(capture,sourceId,observationKind,id)=>{const raw=pack(capture),index={...ident,sourceId,observationKind,evidenceId:id.repeat(64),revision:"1",rightsReceiptId:id,eventAt:end,observedAt:capture.receivedAt,admittedAt:capture.receivedAt+1000,rawSha256:h(raw)},grant={sourceId,observationKind,rightsReceiptId:id,research:true,validFrom:start-1000,validUntil:now+10000};return {raw,index,grant}};
 const k=make(kl,"BINANCE_USDM_TRADE_KLINE","AGGRESSOR_FLOW_WINDOW","a"),o=make(oi,"BINANCE_USDM_OI_STATISTICS","OI_STATISTIC","b");
 const e={...k.index,assetClass:"crypto",identityConfirmed:true,session:"24x7",calendar:"24x7",coverage:"PARTIAL",rawDataHash:k.index.rawSha256,rights:{research:true},availableAt:k.index.admittedAt};
 k.normalized=pack({schema:"sentinel-normalized-archive-v1",receipt:e,feature:decodeBinanceFlow(kl,k.index).feature});k.index.normalizedSha256=h(k.normalized);
 const approval={...ident,oiSourceId:o.index.sourceId,volumeSourceId:k.index.sourceId,oiValueField:"sumOpenInterestValue",oiUnit:"QUOTE_NOTIONAL",volumeUnit:"QUOTE_NOTIONAL",timestampMeaning:"PERIOD_END",status:"RESEARCH_APPROVED",receiptId:"fixture-semantics",validFrom:start-1000,validUntil:now+10000};
 const archives={kline:k,oi:o,semanticsApproval:approval},run=(a=archives,p=projection,pol=policy,t=now)=>composeBinanceChartResearch(p,a,pol,t);
 const v=run(),bad=x=>x.state==="INSUFFICIENT_DATA",view=projectSentinelChart(projection,v.report,policy,now);
 const cases=[
 ["report",v.state==="RESEARCH_REPORT"],
 ["source period preserved",view.periodEnd===end],
 ["expired current kline rights",bad(run({...archives,kline:{...k,grant:{...k.grant,validUntil:now-1}}}))],
 ["expired current OI rights",run({...archives,oi:{...o,grant:{...o.grant,validUntil:now-1}}}).report.indicators.length===1],
 ["PDI and LVI",v.report.indicators.length===2],
 ["actual ratio",view.indicators.find(x=>x.id==="PDI").values[0].value===.2],
 ["window preserved",view.indicators.find(x=>x.id==="LVI").values[1].value===3600000],
 ["no SRI",view.indicators.find(x=>x.id==="SRI").state==="INSUFFICIENT_DATA"],
 ["local ask only",sentinelAskReference(view,projection,"LVI").remoteAllowed===false],
 ["no trade",!v.tradeAuthorized&&!v.commercialReady],
 ["missing OI partial",run({...archives,oi:null}).report.indicators.length===1],
 ["missing semantics partial",run({...archives,semanticsApproval:null}).report.indicators.length===1],
 ["missing kline",bad(run({...archives,kline:null}))],
 ["bad kline grant",bad(run({...archives,kline:{...k,grant:null}}))],
 ["late capture",bad(run(archives,{...projection,scope:{...scope,anchor_close_ms:end}}))],
 ["old period",bad(run(archives,{...projection,scope:{...scope,anchor_close_ms:anchor+3600000}},policy,now+3600000))],
 ["focus blocked",bad(run(archives,{...projection,focus:{kind:"CANDLE",closeTime:end-1}}))],
 ["wrong symbol",bad(run(archives,{...projection,scope:{...scope,base:"ETH",instrument:"ETHUSDT"}}))],
 ["spot blocked",bad(run(archives,{...projection,scope:{...scope,market_type:"spot"}}))],
 ["replay blocked",bad(run(archives,{...projection,scope:{...scope,replay:true}}))],
 ["stale report",bad(run(archives,projection,{maxAgeMs:1}))],
 ["wrong interval",bad(run(archives,{...projection,scope:{...scope,timeframe:"5m"}}))]
 ];
 for(const [n,ok] of cases)if(!ok)throw Error(n);
});
