// Offline reconciliation only. No activation or external source verification.
import {audit} from '../q035j/outcomes.mjs';
import {runIntegrated} from '../q035f/integrated.mjs';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const E=Date.UTC(2027,5,1),P=['original','candidate','alwaysContinuation','neutralContinuation','cash'];
const ok=(v,m)=>{if(!v)throw Error(m)},read=(d,i)=>JSON.parse(readFileSync(join(d,String(i).padStart(6,'0')+'.json'),'utf8'));
export function reconcile(decisionDir,outcomeDir,marks,asOf,checkpoints){
 const a=audit(decisionDir,outcomeDir,asOf,checkpoints);
 ok(asOf>=E&&a.completeLocal&&!a.missingDays&&!a.missingOutcomes,'INCOMPLETE_CUSTODY');
 const settled=new Map();
 for(let i=0;i<a.outcome.count;i++){const e=read(outcomeDir,i);ok(e.status==='SETTLED','FAILED_OUTCOME');settled.set(e.symbol+'/'+e.t,e);}
 const rows=[];
 for(let i=0;i<a.decision.count;i++){const e=read(decisionDir,i);for(const r of e.rows){ok(r.status==='INPUT','FAILED_DECISION');const x=settled.get(r.symbol+'/'+e.t);const row={input:r.input};if(x){const d=x.data;row.economics={symbol:x.symbol,entryOpenTime:x.t,exitOpenTime:x.exit,entryOpen:d.entryOpen,exitOpen:d.exitOpen,priceReceipt:d.priceHash,scheduleReceipt:d.scheduleHash,fundingReceipt:d.fundingHash,expectedSettlementTimes:d.expectedTimes,funding:d.funding.map(f=>({...f,symbol:x.symbol}))};}rows.push(row);}}
 const b=runIntegrated(rows,marks),map=new Map(b.ledger.events.map(e=>[e.symbol+'/'+e.t,e]));
 ok(map.size===a.results.length&&map.size===settled.size,'EVENT_COUNT');
 for(const x of a.results){const e=map.get(x.symbol+'/'+x.t);ok(e&&e.exit===x.exit&&P.every(p=>e.directions[p]===x.directions[p]),'EVENT_ID');for(const c of [10,25])for(const p of P)for(const k of ['gross','funding','cost','net'])ok(Math.abs(e.outcomes[c][p][k+'Bps']-x.outcomes[c][p][k])<1e-7,'ECONOMIC_MISMATCH');}
 ok(b.risk.runs.length===20&&b.risk.runs.every(r=>Math.abs(r.finalEquity-10000-r.realized-r.funding+r.fees)<1e-6),'PORTFOLIO_RECONCILIATION');
 return {classification:'LOCAL_RECONCILIATION_ONLY',decisions:a.decision.count,events:map.size,pairedComponents:map.size*2*5*4,portfolioRuns:b.risk.runs.length,decisionHead:a.decision.head,outcomeHead:a.outcome.head,externalSourcesVerified:false,independentValidation:false,holdoutActivated:false,executionAuthorized:false};
}
