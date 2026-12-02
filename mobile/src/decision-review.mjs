import {verifiedCandles} from "./shared/veto-ai-dialogue.ts";
import {readRegime,readScenario,readReasoning} from "./shared/veto-ai-research-visuals.ts";
import {matchFinancialReference} from "./financial-reference.mjs";
// Existing session evidence only. This is not a Council run or a new inference engine.
export function projectDecisionReview(market,symbol,epoch){
 if(epoch==null||market?.snapshotEpoch!==epoch||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))return null;
 const snapshot=market.snapshots?.[symbol],reply=snapshot?.reply;
 if(!snapshot||snapshot.archived||!Array.isArray(reply?.evidence))return null;
 const source=reply.evidence.find(e=>e.tool==="market")?.payload;
 const chart=verifiedCandles(reply);
 const reference=matchFinancialReference(snapshot.financialReference,symbol,source,chart);
 if(!reference||snapshot.evidenceId!==chart.evidenceId||snapshot.observedMs!==chart.observedMs)return null;
 const challenge=reply.evidence.find(e=>e.tool==="challenge")?.payload;
 const reasoning=readReasoning(challenge,source,symbol),scenario=readScenario(challenge,source,symbol),regime=readRegime(source,symbol);
 return {symbol,reference,reply,reasoning,scenario,regime,decision:"WAIT",authorizesTrade:false,independentCouncil:"NOT_RUN",independentDirectionalSources:1};
}
