import {test} from "node:test";
import {sentinelPreviewEnabled,currentLiquidityReference} from "../src/domain/veto-sentinel-preview.mjs";
function checks(){
 const env={VITE_CHARTS_REVIEW:"true",VITE_VETO_COPILOT_REVIEW:"true",VITE_VETO_SENTINEL_REVIEW:"true"};
 const now=1796464800000,market={venue:"Hyperliquid",kind:"perp",coin:"BTC",base:"BTC",quote:"USD",assetClass:"crypto"};
 const liquidity={state:"OBSERVED",reason:"REPEATED_L2_SNAPSHOTS",venue:"HYPERLIQUID_L2",snapshotCount:3,bandBps:50,exchangeWide:false,historicalReplay:false,tradingAuthorized:false,observedFrom:now-3000,observedTo:now-1000,spreadBps:20,bidQuoteWithinBand:300,askQuoteWithinBand:100};
 const input={symbol:"BTC",quote:"USD",market,enabled:true,bookCurrent:true,liquidity,now},run=(x={})=>currentLiquidityReference({...input,...x}),bad=x=>x.state==="INSUFFICIENT_DATA";
 const v=run(),cases=[
 ["default off",!sentinelPreviewEnabled({})],
 ["all flags",sentinelPreviewEnabled(env)],
 ["review required",!sentinelPreviewEnabled({...env,VITE_CHARTS_REVIEW:"false"})],
 ["copilot required",!sentinelPreviewEnabled({...env,VITE_VETO_COPILOT_REVIEW:"false"})],
 ["sentinel required",!sentinelPreviewEnabled({...env,VITE_VETO_SENTINEL_REVIEW:"false"})],
 ["actual local state",v.state==="LOCAL_CURRENT_OBSERVATION"],
 ["no score or archive",v.score===null&&v.archiveState==="NOT_PERSISTED"&&!v.tradeAuthorized],
 ["disabled",bad(run({enabled:false}))],
 ["stale",bad(run({now:now+15000}))],
 ["no current book",bad(run({bookCurrent:false}))],
 ["other symbol",bad(run({symbol:"ETH"}))],
 ["wrong market",bad(run({market:{...market,venue:"Binance"}}))],
 ["unknown classification",bad(run({market:{...market,assetClass:undefined}}))],
 ["HIP3",bad(run({market:{...market,dex:"xyz"}}))],
 ["quote mismatch",bad(run({quote:"USDC"}))],
 ["future stamp",bad(run({liquidity:{...liquidity,observedTo:now+1}}))],
 ["missing snapshots",bad(run({liquidity:{...liquidity,snapshotCount:2}}))],
 ["no liquidity",bad(run({liquidity:{...liquidity,bidQuoteWithinBand:0,askQuoteWithinBand:0}}))],
 ["no execution authority",bad(run({liquidity:{...liquidity,tradingAuthorized:true}}))]
 ];
 for(const [n,ok] of cases)if(!ok)throw Error(n);
 return cases.length;
}
test("preview gate and current-only V71 scope",()=>{checks();});
