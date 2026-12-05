import {test} from "node:test";
import assert from "node:assert/strict";
import {summarize} from "./regime.mjs";
function checks(){
 const t=86400000,events=[{entry:t,exit:t+86400000,gross:.005,funding:0,turnover:2},{entry:t+86400000,exit:t+172800000,gross:-.006,funding:0,turnover:2}],states=new Map([[t,"STABLE"],[t+86400000,"BREAK"]]),expected={eventCount:2,costs:[10,25].map(bps=>({reversion:{count:2,netCumulativeBps:-10-4*bps},continuation:{count:2,netCumulativeBps:10-4*bps}}))},stable={passedEvents:1,vetoedEvents:1,originalEvents:2},r=summarize(events,states,expected,stable),bad=f=>{try{f();return false}catch{return true}};
 return [["fixed counts",r.opportunities===2&&r.stable===1],["skipped is zero",r.rows[0].stable.meanPerOpportunityBps===15],["executed denominator",r.rows[0].stable.meanPerExecutedBps===30],["cash baseline",r.rows.every(x=>x.cash.netBpsSum===0)],["stress friction",r.rows[2].stable.netBpsSum===0],["missing state veto",bad(()=>summarize(events,new Map(),expected,stable))],["wrong count veto",bad(()=>summarize(events,states,{...expected,eventCount:3},stable))],["wrong stability count veto",bad(()=>summarize(events,states,expected,{...stable,passedEvents:2}))],["wrong net veto",bad(()=>summarize(events,states,{...expected,costs:[{...expected.costs[0],reversion:{count:2,netCumulativeBps:1}},expected.costs[1]]},stable))],["overlap veto",bad(()=>summarize([events[0],{...events[1],entry:t,exit:t+86400000}],states,expected,stable))]];
}
for(const [name,pass] of checks())test(name,()=>assert.equal(pass,true));
