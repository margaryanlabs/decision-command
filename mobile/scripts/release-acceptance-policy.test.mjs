import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptanceStages,supportedNode,machineAcceptance,stageEnvironment} from './release-acceptance-policy.mjs';
test('release uses the package Node minimum',()=>{
 for(const x of ['v22.16.0','v22.21.0','v20.99.99','bad','22.21.1-rc.1'])assert.equal(supportedNode(x),false);
 for(const x of ['v22.21.1','v22.22.0','v24.0.0'])assert.equal(supportedNode(x),true);
});
test('missing or blocked stages cannot produce machine PASS',()=>{
 const rows=acceptanceStages.map(({id})=>({id,state:'PASS'}));assert.equal(machineAcceptance(rows),'PASS');
 assert.equal(machineAcceptance(rows.slice(0,-1)),'HOLD');assert.equal(machineAcceptance(rows.map(r=>r.id==='BROWSER'?{...r,state:'BLOCKED'}:r)),'HOLD');assert.equal(machineAcceptance([]),'HOLD');
});
test('live acceptance cannot inherit disabled performance and touch checks',()=>{
 const flags={VETO_MOBILE_CHART_LIVE_QA:'false',VETO_MOBILE_CHART_PERF_QA:'false',VETO_MOBILE_CHART_INTERACTION_QA:'false'};
 const actual=stageEnvironment(flags,'/qa',true);
 for(const key of Object.keys(flags)){assert.equal(actual[key],'true');assert.equal(flags[key],'false');assert.equal(stageEnvironment({},'/qa',false)[key],'false');}
 assert.equal(actual.VETO_MOBILE_QA_SCREENSHOTS,'/qa');
});
