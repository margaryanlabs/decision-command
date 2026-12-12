// Accounting-only offline variant of V1, never import into worker.
import {advanceHelixPaper,HELIX_PAPER_POLICY} from "../../../src/domain/veto-helix-paper-simulator.ts";
import {modeledMark} from "../q047a/preflight.mjs";
export function advanceMarkedPaper(run,quote,verdict,decisionId,risk=null){
 const transition=advanceHelixPaper(run,quote,verdict,decisionId,risk);
 if(transition.state!=="RECORDED"||transition.action!=="OPEN")return transition;
 if(!transition.next.open||transition.fill?.kind!=="OPEN")throw Error("OPEN_TRANSITION_INCONSISTENT");
 const mark=modeledMark(transition.next,quote,HELIX_PAPER_POLICY.assumedTakerFeeBps,HELIX_PAPER_POLICY.assumedAdverseSlippageBps);
 if(mark.status!=="MODELED_MARK"||!Number.isFinite(mark.equity)||!Number.isFinite(transition.estimatedEquityUsd)||mark.equity>transition.estimatedEquityUsd)throw Error("OPEN_MARK_UNAVAILABLE");
 return {...transition,estimatedEquityUsd:mark.equity};
}
