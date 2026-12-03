// Commercial machine checks do not replace physical-device or authenticated acceptance.
export const acceptanceStages=Object.freeze([
 {id:'UNIT',script:'test'},
 {id:'BUILD',script:'qa:compile'},
 {id:'HTTP',file:'scripts/pwa-http-smoke.mjs'},
 {id:'BROWSER',file:'scripts/pwa-browser-smoke.mjs',live:true},
 {id:'API',script:'qa:api:release'}
]);
export function supportedNode(version){
 const m=/^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
 if(!m)return false;
 const [,major,minor,patch]=m.map(Number);
 return major>22||major===22&&(minor>21||minor===21&&patch>=1);
}
export function machineAcceptance(stages){
 return acceptanceStages.every(({id})=>stages.some(s=>s.id===id&&s.state==='PASS'))?'PASS':'HOLD';
}
export function stageEnvironment(env,out,live){
 const next={...env,VETO_MOBILE_CHART_LIVE_QA:live?'true':'false',VETO_MOBILE_CHART_PERF_QA:live?'true':'false',VETO_MOBILE_CHART_INTERACTION_QA:live?'true':'false',VETO_MOBILE_QA_SCREENSHOTS:out};
 return next;
}
