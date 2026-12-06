import {test} from "node:test";
import {createHash} from "node:crypto";
import {archivedLiquidity} from "../services/veto_sentinel/liquidity-bridge.mjs";
import {capitalStress} from "../services/veto_sentinel/capital-stress.mjs";
test("LCX existing V54/V71 archived capture",()=>{
 const t=1796464800000,cutoff=t+4000;
 const cap={schema:"sentinel-hl-l2-capture-v1",endpoint:"wss://api.hyperliquid.xyz/ws",symbol:"BTC",quote:"USD",connectionEpoch:"fixture",transportContinuous:true,frames:[0,1,2].map(i=>({connectionEpoch:"fixture",sequence:i,receivedAt:t+i*1000+100,payload:{channel:"l2Book",data:{coin:"BTC",time:t+i*1000,levels:[[{px:"99.9",sz:"3"}],[{px:"100.1",sz:"1"}]]}}}))};
 const h=b=>createHash("sha256").update(b).digest("hex");
 const index={sourceId:"HYPERLIQUID_L2",venue:"hyperliquid",profile:"CRYPTO_PERPETUAL",marketType:"perpetual",assetClass:"crypto",quoteCurrency:"USD",providerSymbol:"BTC",instrumentId:"HYPERLIQUID:PERP:BTC",contractSpecId:"fixture",identityConfirmed:true,coverage:"PARTIAL",evidenceId:"b".repeat(64),revision:"1",connectionEpoch:"fixture",eventAt:t+2000,observedAt:t+2100,availableAt:t+3000,rightsReceiptId:"rights"};
 const grant={sourceId:index.sourceId,observationKind:"L2_SNAPSHOT_SEQUENCE",research:true,rightsReceiptId:"rights",validFrom:t-1000,validUntil:t+60000};
 const run=(c=cap,i=index,g=grant,now=cutoff)=>{const raw=Buffer.from(JSON.stringify(c));return archivedLiquidity(raw,{rawDataHash:h(raw),...i},g,now)};
 const v=run(),bad=x=>x.state==="INSUFFICIENT_DATA";
 const frame=(j,delta)=>({...cap,frames:cap.frames.map((f,i)=>i===j?{...f,...delta}:f)});
 const checks=[
 ["observed",v.state==="OBSERVED_FEATURES"],
 ["existing V71 spread",Math.abs(v.metrics.spreadBps-20)<1e-8],
 ["existing V71 imbalance",Math.abs(v.metrics.depthImbalance-(299.7-100.1)/399.8)<1e-8],
 ["no replay or execution",v.historicalReplay===false&&v.score===null&&!v.tradeAuthorized],
 ["foreign symbol",bad(run({...cap,symbol:"ETH"}))],
 ["foreign quote",bad(run(cap,{...index,quoteCurrency:"USDC"}))],
 ["transport gap",bad(run({...cap,transportContinuous:false}))],
 ["sequence gap",bad(run(frame(1,{sequence:5})))],
 ["epoch changed",bad(run(frame(1,{connectionEpoch:"other"})))],
 ["future exchange time",bad(run(frame(2,{receivedAt:t+1999})))],
 ["wrong hash",bad(run(cap,{...index,rawDataHash:"0".repeat(64)}))],
 ["wrong grant",bad(run(cap,index,{...grant,research:false}))],
 ["future cutoff",bad(run(cap,index,grant,t+2999))],
 ["stale",bad(run(cap,index,grant,t+18000))],
 ["incomplete sequence",bad(run({...cap,frames:cap.frames.slice(0,2)}))]
 ];
 for(const [n,ok] of checks)if(!ok)throw Error(n);
});
test("CSI invokes existing portfolio WhatIf",()=>{
 const s={actorKey:"a",sessionEpoch:"b"};
 const ledger={base:"USD",asOf:"2026-12-04",missingMarks:0,cash:200,netAssetValue:1000,positions:[{id:"EQ",markDate:"2026-12-04",marketValue:800}]};
 const scenario={kind:"EXPLICIT_HYPOTHETICAL_SHOCK",valuationDate:ledger.asOf,shocks:[{instrumentId:"EQ",shockPct:-20}]};
 const run=(l=ledger,c=scenario,owner=s)=>capitalStress(l,c,s,owner),v=run(),bad=x=>x.state==="INSUFFICIENT_DATA";
 const cases=[
 ["stress result",v.state==="HYPOTHETICAL_SCENARIO"&&v.hypotheticalPnlUsd===-160],
 ["NAV",v.stressedNavUsd===840&&v.hypotheticalReturnPct===-16],
 ["cash unchanged",v.contributions[1].hypotheticalPnlUsd===0],
 ["concentration",v.largestAllocationPct===80],
 ["no probability or remote",v.score===null&&v.probability===null&&!v.remoteAllowed&&!v.tradeAuthorized],
 ["owner mismatch",bad(run(ledger,scenario,{...s,actorKey:"other"}))],
 ["incomplete marks",bad(run({...ledger,missingMarks:1}))],
 ["incomplete shocks",bad(run(ledger,{...scenario,shocks:[]}))],
 ["NAV mismatch",bad(run({...ledger,netAssetValue:999}))],
 ["invalid date",bad(run({...ledger,asOf:"2026-02-30",positions:[{...ledger.positions[0],markDate:"2026-02-30"}]},{...scenario,valuationDate:"2026-02-30"}))],
 ["total loss",run(ledger,{...scenario,shocks:[{instrumentId:"EQ",shockPct:-100}]}).stressedNavUsd===200]
 ];
 for(const [n,ok] of cases)if(!ok)throw Error(n);
});
