import {test} from "node:test";
import {projectNativeSpotFlow} from "../services/veto_sentinel/native-spot-flow.mjs";
function checks(){
 const end=1796464800000,now=end+3000;
 const identity={sourceId:"binance_us_spot_klines",instrumentId:"BINANCE_US:SPOT:BTCUSDT",venue:"binance_us",quoteCurrency:"USDT",observationKind:"AGGRESSOR_FLOW_WINDOW",evidenceId:"a".repeat(64)};
 const receipt={...identity,profile:"CRYPTO_SPOT",assetClass:"crypto",marketType:"spot",identityConfirmed:true,session:"24x7",calendar:"24x7",contractSpecId:"BINANCE_US_SPOT_BTCUSDT",revision:"b".repeat(40),rightsReceiptId:"fixture",rawDataHash:"c".repeat(64),coverage:"PARTIAL",rights:{research:true},eventAt:end,observedAt:end+200,availableAt:end+1000};
 const feature={...identity,unit:"QUOTE_NOTIONAL",method:"OBSERVED_AGGRESSOR_SIDE",start:end-3600000,end,buy:600,sell:400};
 const env={schema:"sentinel-native-spot-flow-v1",receipt,feature,artifactId:"d".repeat(64),sourcePublicationAt:null,availabilityMode:"LOCAL_ADMISSION_ONLY",availabilityBasis:"INDEX_FINISHED_AT_NOT_COMMIT_VISIBILITY",rightsValidUntil:now+1000,commercialReady:false,tradeAuthorized:false};
 const run=(x=env,s="BTCUSDT",c=now,t=now,a=5000)=>projectNativeSpotFlow(x,s,c,t,a),v=run(),bad=x=>x.state==="INSUFFICIENT_DATA";
 const cases=[
 ["existing PDI calculation",v.state==="OBSERVED_FEATURES"&&v.metrics.aggressorImbalance===.2],
 ["window",v.metrics.windowMs===3600000],
 ["availability clock",v.availableAt===end+1000&&v.observedAt===end+200],
 ["no replay or authority",!v.historicalReplay&&!v.commercialReady&&!v.tradeAuthorized&&v.score===null],
 ["authentication outstanding",v.producerAuthentication==="REQUIRED_NOT_IMPLEMENTED"],
 ["scope mismatch",bad(run(env,"ETHUSDT"))],
 ["perpetual refused",bad(run({...env,receipt:{...receipt,marketType:"perpetual"}}))],
 ["wrong source",bad(run({...env,receipt:{...receipt,sourceId:"BINANCE_USDM_TRADE_KLINE"}}))],
 ["expired rights",bad(run({...env,rightsValidUntil:now}))],
 ["missing rights expiry",bad(run({...env,rightsValidUntil:undefined}))],
 ["late admission",bad(run(env,"BTCUSDT",end))],
 ["stale",bad(run(env,"BTCUSDT",now,now,1))],
 ["unknown publication",bad(run({...env,sourcePublicationAt:end}))],
 ["fabricated commit visibility",bad(run({...env,availabilityBasis:"COMMIT_VERIFIED"}))],
 ["wrong window",bad(run({...env,feature:{...feature,start:end-60000}}))],
 ["feature identity",bad(run({...env,feature:{...feature,evidenceId:"e".repeat(64)}}))],
 ["commercial display refused",bad(run({...env,receipt:{...receipt,rights:{research:true,commercialDisplay:true}}}))],
 ["invalid artifact id",bad(run({...env,artifactId:"x"}))]
 ];
 for(const [n,ok] of cases)if(!ok)throw Error(n);
 return cases.length;
}
test("native Spot archive handoff to PDI",()=>{checks();});
