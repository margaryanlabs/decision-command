// Q044D: research mode only. Reuse existing causal diagnostics; no order API.
import {crisisContext,POLICY} from "../q044a/crisis-context.mjs";
import {earlyRegime,advanceRegime,H,SCOPE} from "../q044c/early-regime.mjs";
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const output=(mode,reason,extra={})=>Object.freeze({mode,reason,...extra,executionDecision:"WAIT",selectedStrategy:null,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false,executionPolicyUnchanged:true});
export function adaptiveObservation({rows,crisisInput,cutoff,previous}={}){
 if(!stamp(cutoff)||cutoff%H!==0||!Array.isArray(rows)||!crisisInput||crisisInput.scope!==SCOPE||POLICY.scope!==SCOPE)return output("VETO","INVALID_SCOPE_OR_INPUT",{earlyWarning:null,regimeState:null});
 const raw=earlyRegime(rows,cutoff),crisis=crisisContext(crisisInput,cutoff),state=advanceRegime(previous,raw,cutoff);
 const regimeState=Object.freeze({...state});
 const warning=raw.structural==="BREAK_DOWN"||crisis.reviewRequired===true&&crisis.state!=="INSUFFICIENT_DATA";
 const context={cutoff,earlyWarning:warning,structural:raw.structural,rawDirection:raw.direction,stableDirection:state.stable,crisisState:crisis.state,regimeState};
 if(raw.direction==="UNKNOWN"||crisis.state==="INSUFFICIENT_DATA")return output("WAIT","REQUIRED_CONTEXT_UNAVAILABLE",{...context,earlyWarning:warning?true:null,regimeState:Object.freeze({...advanceRegime(null,null,cutoff)})});
 if(raw.cutoff!==cutoff||crisis.cutoff!==cutoff||raw.latestBarEnd!==crisis.target)return output("VETO","CLOCK_MISMATCH",{...context,regimeState:null});
 // Both modules use the same hourly close. Never join divergent price series.
 const shared=crisisInput.samples.filter(r=>r?.at===crisis.target&&r.availableAt<=cutoff);
 if(shared.length!==1||shared[0].close!==raw.features.close)return output("VETO","PRICE_LINEAGE_MISMATCH",{...context,regimeState:null});
 if(state.stable==="UP"&&raw.direction==="UP"&&raw.structural==="BREAK_UP"&&crisis.state==="NO_PATTERN_OBSERVED")return output("LONG_RESEARCH","ALIGNED_UP_BREAK",context);
 if(state.stable==="DOWN"&&raw.direction==="DOWN"&&raw.structural==="BREAK_DOWN")return output("SHORT_RESEARCH","ALIGNED_DOWN_BREAK",context);
 if(warning)return output("DEFENSIVE","DOWNSIDE_REVIEW_WITHOUT_CONFIRMED_ENTRY",context);
 return output("WAIT","NO_ALIGNED_STRUCTURAL_CANDIDATE",context);
}
