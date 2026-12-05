import { profiles, admit, projectLiquidity, leverageFeatures, positioningFeatures } from "../src/domain/veto-sentinel-research.mjs";
import { test } from "node:test";
function runTests(){
 const cutoff=1000000,e={profile:"CRYPTO_PERPETUAL",assetClass:"crypto",marketType:"perpetual",identityConfirmed:true,instrumentId:"BTC-USDC:perpetual",venue:"hyperliquid",quoteCurrency:"USDC",session:"24x7",calendar:"24x7",contractSpecId:"fixture-spec",sourceId:"HYPERLIQUID_L2",evidenceId:"fixture",revision:"1",rightsReceiptId:"fixture-rights",rawDataHash:"a".repeat(64),coverage:"PARTIAL",rights:{research:true},eventAt:999000,observedAt:999100,availableAt:999200};
 const book={instrumentId:e.instrumentId,evidenceId:e.evidenceId,quoteCurrency:e.quoteCurrency,venue:"HYPERLIQUID_L2",state:"OBSERVED",reason:"REPEATED_L2_SNAPSHOTS",snapshotCount:3,bandBps:50,observedFrom:998000,observedTo:e.eventAt,exchangeWide:false,tradingAuthorized:false,bidQuoteWithinBand:300,askQuoteWithinBand:100,spreadBps:2};
 const lev={evidenceId:e.evidenceId,instrumentId:e.instrumentId,quoteCurrency:e.quoteCurrency,venue:e.venue,oiUnit:"QUOTE_NOTIONAL",volumeUnit:"QUOTE_NOTIONAL",oiAt:e.eventAt,volumeEnd:e.eventAt,volumeStart:900000,oi:200,volume:100,funding:{rate:0.001,intervalMs:3600000,at:e.eventAt}};
 const flow={instrumentId:e.instrumentId,venue:e.venue,evidenceId:e.evidenceId,quoteCurrency:e.quoteCurrency,unit:"QUOTE_NOTIONAL",method:"OBSERVED_AGGRESSOR_SIDE",end:e.eventAt,start:900000,buy:30,sell:10};
 const tests=[
 ["15 profiles",Object.keys(profiles).length===15],
 ["admit",admit(e,cutoff,2000)==="ADMITTED"],
 ["future availability",admit({...e,availableAt:cutoff+1},cutoff,2000)==="POST_CUTOFF"],
 ["exact cutoff",admit({...e,availableAt:cutoff},cutoff,2000)==="ADMITTED"],
 ["stale",admit(e,cutoff,999)==="STALE"],
 ["identity",admit({...e,identityConfirmed:false},cutoff,2000)==="INVALID_CONTRACT"],
 ["misclassification",admit({...e,assetClass:"fx"},cutoff,2000)==="INVALID_CONTRACT"],
 ["rights",admit({...e,rights:{}},cutoff,2000)==="RIGHTS_UNVERIFIED"],
 ["commercial gate",admit(e,cutoff,2000,"COMMERCIAL_DISPLAY")==="RIGHTS_UNVERIFIED"],
 ["clock order",admit({...e,observedAt:998000},cutoff,2000)==="INVALID_CLOCKS"],
 ["liquidity imbalance",projectLiquidity(e,book,cutoff,2000).metrics?.depthImbalance===0.5],
 ["liquidity source mismatch",projectLiquidity(e,{...book,evidenceId:"other"},cutoff,2000).state==="INSUFFICIENT_DATA"],
 ["liquidity gap",projectLiquidity(e,{...book,observedFrom:900000},cutoff,2000).state==="INSUFFICIENT_DATA"],
 ["invalid spread",projectLiquidity(e,{...book,spreadBps:Infinity},cutoff,2000).state==="INSUFFICIENT_DATA"],
 ["OI ratio",leverageFeatures(e,lev,cutoff,2000).metrics?.oiToTrailingVolume===2],
 ["zero volume",leverageFeatures(e,{...lev,volume:0},cutoff,2000).state==="INSUFFICIENT_DATA"],
 ["mismatched OI unit",leverageFeatures(e,{...lev,oiUnit:"CONTRACTS"},cutoff,2000).state==="INSUFFICIENT_DATA"],
 ["invalid funding",leverageFeatures(e,{...lev,funding:{...lev.funding,intervalMs:0}},cutoff,2000).state==="INSUFFICIENT_DATA"],
 ["flow imbalance",positioningFeatures(e,flow,cutoff,2000).metrics?.aggressorImbalance===0.5],
 ["wrong currency",positioningFeatures(e,{...flow,quoteCurrency:"USD"},cutoff,2000).state==="INSUFFICIENT_DATA"],
 ["not inferred flow",positioningFeatures(e,{...flow,method:"ESTIMATED"},cutoff,2000).state==="INSUFFICIENT_DATA"],
 ["no fabricated score",projectLiquidity(e,book,cutoff,2000).score===null],
 ["no trade authority",leverageFeatures(e,lev,cutoff,2000).tradeAuthorized===false],
 ["FX not crypto model",leverageFeatures({...e,profile:"FX_SPOT",assetClass:"fx",marketType:"spot"},lev,cutoff,2000).state==="INSUFFICIENT_DATA"]
 ];
 for(const [name,pass] of tests)if(!pass)throw Error(name);
 return tests.length;
}
test("Sentinel research feature contracts", () => { runTests(); });
