export function admit(raw,m,hash,controller,study){
 const fail=reason=>({ok:false,reason});
 if(typeof raw!=="string"||!raw.length||raw.length>64*1024*1024||/[^\x00-\x7f]/.test(raw)||!raw.endsWith("\n")||!m)return fail("INVALID_RAW");
 const time=x=>Number.isSafeInteger(x)&&x>0;
 if(m.schema!=="helix.forward-observation.v1"||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(m.symbol)||typeof m.session!=="string"||!m.session||!time(m.startedAt)||!time(m.endedAt)||m.endedAt<=m.startedAt||m.endedAt-m.startedAt>310000||m.reason!=="DURATION_LIMIT"||m.eligible!==true||m.classification!=="FORWARD_OBSERVATION_CANDIDATE"||m.bothSocketsOpened!==true||m.replayStatus!=="RESEARCH_ONLY"||m.liveAuthorized!==false||m.paperAuthorized!==false)return fail("MANIFEST_VETO");
 if(raw.length!==m.bytesWritten||raw.length!==m.bytes||typeof m.sha256!=="string"||!/^[a-f0-9]{64}$/.test(m.sha256)||hash(raw)!==m.sha256)return fail("HASH_OR_BYTES");
 let records;try{records=raw.slice(0,-1).split("\n").map(s=>JSON.parse(s));}catch{return fail("JSONL_PARSE");}
 if(records.length<1||records.length>20000||records.length!==m.count||records[0]?.receivedAt!==m.firstAt||records.at(-1)?.receivedAt!==m.lastAt)return fail("COUNT_OR_CLOCK");
 if(records.some((r,i)=>r?.symbol!==m.symbol||r.session!==m.session||!time(r.receivedAt)||r.receivedAt<m.startedAt||r.receivedAt>m.endedAt||i&&r.receivedAt<records[i-1].receivedAt))return fail("RECORD_IDENTITY_OR_CLOCK");
 try{
 const c=controller(m.symbol,m.session);
 for(const r of records){const v=c.append(r.kind,r.data,r.receivedAt);if(!v.ok||v.line!==JSON.stringify(r)+"\n")return fail("CONTROLLER_RECORD_VETO");}
 const f=c.finish("DURATION_LIMIT");
 if(!f.eligible||f.replayStatus!==m.replayStatus||f.count!==m.count||f.bytes!==m.bytes||f.firstAt!==m.firstAt||f.lastAt!==m.lastAt)return fail("CONTROLLER_REPLAY_VETO");
 const s=study(records,m.symbol);
 if(s.status!=="RESEARCH_ONLY"||!Array.isArray(s.results))return fail("STUDY_VETO");
 return {ok:true,classification:"LOCAL_REPLAY_INTEGRITY_ONLY",symbol:m.symbol,session:m.session,start:m.startedAt,end:m.endedAt,sha256:m.sha256,results:s.results};
 }catch{return fail("REPLAY_EXCEPTION");}
}
export function rankSessions(sessions,symbol,asOf){
 if(!Array.isArray(sessions)||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Number.isSafeInteger(asOf)||asOf<=0)throw Error("INVALID_REGISTRY");
 const ids=["FLOW_ALIGNMENT","FLOW_DIVERGENCE"];
 const prior=sessions.filter(s=>s?.symbol===symbol&&Number.isSafeInteger(s.end)&&s.end<=asOf).sort((a,b)=>a.start-b.start||String(a.session).localeCompare(String(b.session)));
 const seen=new Set(),hashes=new Set();
 for(let i=0;i<prior.length;i++){const s=prior[i];if(s.ok!==true||s.classification!=="LOCAL_REPLAY_INTEGRITY_ONLY"||typeof s.session!=="string"||!s.session||!Number.isSafeInteger(s.start)||s.start<=0||s.end<=s.start||!/^[a-f0-9]{64}$/.test(s.sha256)||seen.has(s.session)||hashes.has(s.sha256)||i&&s.start<prior[i-1].end||!Array.isArray(s.results)||s.results.length!==2||s.results.some((r,j)=>r.hypothesis!==ids[j]))throw Error("INVALID_OR_OVERLAPPING_SESSION");seen.add(s.session);hashes.add(s.sha256);}
 const rows=ids.map((hypothesis,j)=>{
 let sessionsWithSignals=0,events=0,missing=0,positiveStress=0,baseSum=0,stressSum=0,sessionStress=0;
 for(const s of prior){const r=s.results[j];if(!Number.isSafeInteger(r.signals)||r.signals<0||!Number.isSafeInteger(r.completed)||r.completed<0||!Number.isSafeInteger(r.missing)||r.missing<0||r.completed+r.missing!==r.signals||!Array.isArray(r.events)||r.events.length!==r.signals)throw Error("INVALID_OUTCOME_COUNTS");
 const completed=r.events.filter(e=>e.status==="QUOTE_PROXY");if(completed.length!==r.completed)throw Error("INVALID_COMPLETED_COUNT");
 if(!r.signals)continue;sessionsWithSignals++;missing+=r.missing;events+=r.completed;
 let b=0,z=0;
 for(const e of completed){if(!Number.isSafeInteger(e.signalAt)||!Number.isSafeInteger(e.entryAt)||!Number.isSafeInteger(e.exitAt)||e.signalAt<s.start||e.entryAt<e.signalAt+250||e.entryAt>e.signalAt+1000||e.exitAt<e.entryAt+5000||e.exitAt>e.entryAt+5500||e.exitAt>s.end||!Array.isArray(e.costs)||e.costs.length!==2||e.costs[0].bps!==5||e.costs[1].bps!==10||!Number.isFinite(e.costs[0].netBps)||!Number.isFinite(e.costs[1].netBps)||e.costs[1].netBps>=e.costs[0].netBps)throw Error("INVALID_EVENT_ECONOMICS");b+=e.costs[0].netBps;z+=e.costs[1].netBps;}
 if(completed.some((e,k)=>k&&e.signalAt<=completed[k-1].exitAt))throw Error("OVERLAPPING_EVENTS");
 baseSum+=b;stressSum+=z;if(completed.length){const mean=z/completed.length;sessionStress+=mean;if(mean>0)positiveStress++;}
 }
 const baseMean=events?baseSum/events:null,stressMean=events?stressSum/events:null,score=sessionsWithSignals?sessionStress/sessionsWithSignals:null,positiveFraction=sessionsWithSignals?positiveStress/sessionsWithSignals:null;
 if([baseMean,stressMean,score,positiveFraction].some(x=>x!==null&&!Number.isFinite(x)))throw Error("NONFINITE_AGGREGATE");
 const reasons=[];if(sessionsWithSignals<10)reasons.push("INSUFFICIENT_SESSIONS");if(events<100)reasons.push("INSUFFICIENT_EVENTS");if(missing)reasons.push("MISSING_OUTCOMES");if(!(baseMean>0&&stressMean>0))reasons.push("NONPOSITIVE_EXPECTANCY");if(!(positiveFraction>=.7))reasons.push("UNSTABLE_SESSION_ECONOMICS");
 return {hypothesis,sessionsWithSignals,events,missing,baseMeanBps:baseMean,stressMeanBps:stressMean,positiveStressFraction:positiveFraction,scoreBps:score,eligible:reasons.length===0,reasons};
 });
 return {symbol,asOf,priorSessions:prior.length,rows,ranked:rows.filter(r=>r.eligible).sort((a,b)=>b.scoreBps-a.scoreBps||a.hypothesis.localeCompare(b.hypothesis))};
}
export function select(sessions,symbol,asOf,feature,risk){
 const out=(reason,candidate=null)=>({status:"WAIT",reason,researchCandidate:candidate,selectedStrategy:null,probability:null,liveAuthorized:false,paperAuthorized:false});
 let r;try{r=rankSessions(sessions,symbol,asOf)}catch{return out("REGISTRY_VETO")}
 if(!r.ranked.length)return out("NO_ELIGIBLE_PRIOR_EVIDENCE");
 if(!feature||feature.symbol!==symbol||feature.availableAt!==asOf||feature.status!=="DESCRIPTIVE_ONLY"||![feature.flow1sImbalance,feature.depthImbalance,feature.quoteAgeMs,feature.spreadBps,feature.turnover].every(Number.isFinite)||Math.abs(feature.flow1sImbalance)<.75||Math.abs(feature.flow1sImbalance)>1||Math.abs(feature.depthImbalance)<.30||Math.abs(feature.depthImbalance)>1||feature.quoteAgeMs<0||feature.quoteAgeMs>250||feature.spreadBps<=0||feature.spreadBps>3||feature.turnover<10000)return out("MARKET_FEATURE_VETO");
 if(!risk||risk.symbol!==symbol||risk.asOf!==asOf||risk.halted!==false||risk.existingExposure!==false||!Number.isFinite(risk.currentGross)||risk.currentGross<0||!Number.isFinite(risk.proposedGross)||risk.proposedGross<=0||risk.currentGross+risk.proposedGross>.25+1e-12)return out("RISK_VETO");
 const hypothesis=Math.sign(feature.flow1sImbalance)===Math.sign(feature.depthImbalance)?"FLOW_ALIGNMENT":"FLOW_DIVERGENCE",candidate=r.ranked.find(x=>x.hypothesis===hypothesis);
 return candidate?out("INDEPENDENT_VALIDATION_REQUIRED",{symbol,hypothesis,scoreBps:candidate.scoreBps,classification:"RESEARCH_ONLY_NOT_TRADE_SELECTION"}):out("NO_ELIGIBLE_MATCH");
}
