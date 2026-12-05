// Isolated observation-only policy; no production integration or trading permission.
export function observeRisk(x){
 const base={classification:"RESEARCH_RISK_OBSERVATION_ONLY",status:"WAIT",paperAuthorized:false,liveAuthorized:false,orderAuthorized:false};
 const block=reason=>({...base,assessment:"BLOCK",reason,proposedEntryAllowed:false,targetGrossUsd:null});
 if(!x||!Number.isSafeInteger(x.asOf)||x.asOf<=0||!Number.isSafeInteger(x.observedAt)||x.observedAt<=0||x.observedAt>x.asOf||!Number.isSafeInteger(x.maxAgeMs)||x.maxAgeMs<=0||x.asOf-x.observedAt>x.maxAgeMs)return block("CLOCK_OR_STALE");
 if(!Number.isFinite(x.equityUsd)||x.equityUsd<=0||!Array.isArray(x.positions)||x.positions.length>3||!Number.isFinite(x.proposedGrossUsd)||x.proposedGrossUsd<0)return block("INVALID_ACCOUNT");
 const ids=new Set();let gross=0,net=0;
 for(const p of x.positions){if(!p||!["BCHUSDT","DOGEUSDT","NEARUSDT"].includes(p.symbol)||ids.has(p.symbol)||!Number.isFinite(p.quantity)||p.quantity===0||!Number.isFinite(p.mark)||p.mark<=0||!Number.isSafeInteger(p.observedAt)||p.observedAt<=0||p.observedAt>x.observedAt||x.asOf-p.observedAt>x.maxAgeMs)return block("INVALID_POSITION_OR_MARK");ids.add(p.symbol);gross+=Math.abs(p.quantity*p.mark);net+=p.quantity*p.mark;}
 if(!Number.isFinite(gross)||!Number.isFinite(net))return block("NOTIONAL_OVERFLOW");
 const cap=x.equityUsd*.25,excess=Math.max(0,gross-cap),available=Math.max(0,cap-gross),metrics={grossUsd:gross,netUsd:net,grossRatio:gross/x.equityUsd,capUsd:cap,excessUsd:excess,availableUsd:available};
 if(excess>0)return {...base,...metrics,assessment:"REDUCE_REVIEW",reason:"MARKED_GROSS_CAP_EXCEEDED",proposedEntryAllowed:false,targetGrossUsd:cap};
 if(x.proposedGrossUsd>available)return {...base,...metrics,assessment:"BLOCK",reason:"PROPOSED_GROSS_CAP_EXCEEDED",proposedEntryAllowed:false,targetGrossUsd:null};
 return {...base,...metrics,assessment:"WITHIN_CAP",reason:"OBSERVATION_ONLY",proposedEntryAllowed:false,targetGrossUsd:null};
}
