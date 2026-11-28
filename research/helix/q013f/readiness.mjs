export function readiness(e){
 const gates=[];
 const add=(id,ok,reason,kind="BLOCKING")=>gates.push({id,status:ok?"PASS":kind==="BLOCKING"?"BLOCKED":"NOT_CONFIRMED",kind,reason});
 const valid=(x,c)=>x?.classification===c&&x.paperAuthorized===false&&x.liveAuthorized===false;
 const h=e?.historical,i=e?.integration,n=e?.network,c=e?.economics,p=e?.prospective;
 const hist=valid(h,"CONNECTOR_ISOLATE_RETROSPECTIVE_RECOMPUTATION")&&h.sourceHashesChecked===24&&h.windowsCompared===18&&h.exactReplayMatch===true&&h.exactStabilityMatch===true&&Array.isArray(h.differences)&&h.differences.length===0;
 const integ=valid(i,"NATIVE_SYNTHETIC_END_TO_END_ACCEPTANCE")&&i.nativeTests?.total===6&&i.nativeTests?.passed===6&&i.nativeTests?.failed===0&&i.syntheticSession===true&&i.actualNativeSHA256===true&&i.mockedDependencies===false;
 const cost=valid(c,"RETROSPECTIVE_COST_ATTRIBUTION_ONLY")&&c.metrics?.windows===18&&c.metrics?.positivePooledBase===0&&c.metrics?.positivePooledStress===0&&c.status==="WAIT";
 const prospective=valid(p,"PROSPECTIVE_LEDGER_IMPLEMENTED_NOT_ACTIVATED")&&p.experimentActivated===false&&p.holdoutConsumed===false&&p.acceptedDevelopmentSessions===0&&p.eligibleCandidates===0;
 const network=valid(n,"NATIVE_PARTIAL_REPRODUCIBILITY_NETWORK_BLOCKED")&&n.network?.bothSocketsOpened===false&&n.liveSocketCapture===false;
 add("HISTORICAL_CROSSCHECK",hist,hist?"18 historical window records match; not native full replay":"Missing or inconsistent recorded historical evidence","DIAGNOSTIC");
 add("SYNTHETIC_INTEGRATION",integ,integ?"6 recorded native integration tests passed on fixtures":"Missing or inconsistent recorded synthetic evidence","DIAGNOSTIC");
 add("ECONOMIC_RECONCILIATION",cost,cost?"Recorded attribution: no positive pooled base/stress result":"Missing or inconsistent attribution","DIAGNOSTIC");
 add("FULL_NATIVE_REPLAY",false,"Full native historical archive replay is not established by this audit");
 add("REAL_SYNCHRONIZED_CAPTURE",false,network?"Recorded WebSocket probe did not open both sockets":"No authenticated uninterrupted capture supplied");
 add("ECONOMIC_ELIGIBILITY",false,cost?"0/6 pooled historical hypotheses positive at modeled base/stress cost":"No eligible strategy established");
 add("PROSPECTIVE_EVIDENCE",false,prospective?"0 accepted development sessions; experiment not activated":"No independent experiment established");
 add("PAPER_RUNTIME_ACCEPTANCE",false,"Runtime isolation, dispatch, ledger reconciliation, restart and kill switch not audited end to end");
 add("OWNER_RELEASE_AUTHORIZATION",false,"Research audit is not owner authorization for paper or live execution");
 return {classification:"RESEARCH_PAPER_READINESS_AUDIT_ONLY",status:"WAIT",gates,diagnosticPasses:gates.filter(g=>g.kind==="DIAGNOSTIC"&&g.status==="PASS").length,blockingGates:gates.filter(g=>g.kind==="BLOCKING"&&g.status==="BLOCKED").length,selectedStrategy:null,paperReady:false,paperAuthorized:false,liveAuthorized:false,independentValidation:false};
}
