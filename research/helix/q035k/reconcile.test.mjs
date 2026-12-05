import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {appendSynthetic} from '../q035i/journal.mjs';
import {appendSyntheticOutcome,audit} from '../q035j/outcomes.mjs';
import {reconcile} from './reconcile.mjs';
const D=86400000,T=Date.UTC(2026,11,1),E=Date.UTC(2027,5,1),S=['BCHUSDT','DOGEUSDT','NEARUSDT'];
test('full synthetic custody to portfolio reconciliation',()=>{
 const root=mkdtempSync(join(tmpdir(),'q035k-')),d=join(root,'d'),o=join(root,'o');mkdirSync(d);mkdirSync(o);
 try{
 const h=new Map(),marks=[];
 for(const [j,s] of ['BTCUSDT',...S].entries()){let close=100;for(let t=T-33*D;t<E;t+=D){const i=(t-T)/D,open=close,shock=j>0&&i>=-2&&(i+2+j*3)%14===0;close=open*Math.exp(shock?(j===2?-.12:.12):(j===2?-1:1)*(j===0?0:.001)+(i%2===0?.0005:-.0005));const bar=[t,open,Math.max(open,close),Math.min(open,close),close,1,t+D-1,shock?200:100];h.set(s+'/'+t,bar);if(j&&t>=T)marks.push({symbol:s,t,open,close});}}
 assert.throws(()=>reconcile(d,o,marks,T,{}),/INCOMPLETE_CUSTODY/);
 for(let t=T;t<E;t+=D){if(t+3*D<E){const rows=S.map(symbol=>{const asset=[],btc=[];for(let k=33;k>=2;k--){asset.push(h.get(symbol+'/'+(t-k*D)));btc.push(h.get('BTCUSDT/'+(t-k*D)));}return {symbol,status:'INPUT',input:{symbol,contextSymbol:'BTCUSDT',t,asset,btc}}});appendSynthetic(d,rows,t-1);}
 let a=audit(d,o,t);while(a.next&&a.next.exit<=t){const x=a.next,expectedTimes=Array.from({length:9},(_,i)=>x.t+(i+1)*D/3);a=appendSyntheticOutcome(d,o,t,{status:'SETTLED',reason:null,data:{entryOpen:h.get(x.symbol+'/'+x.t)[1],exitOpen:h.get(x.symbol+'/'+x.exit)[1],priceHash:'a'.repeat(64),scheduleHash:'b'.repeat(64),fundingHash:'c'.repeat(64),expectedTimes,funding:expectedTimes.map(t=>({t,rate:.0001,mark:h.get(x.symbol+'/'+Math.floor(t/D)*D)[1]}))}});}}
 const a=audit(d,o,E),checkpoint={decision:a.decision,outcome:a.outcome};const r=reconcile(d,o,marks,E,checkpoint);assert.equal(r.decisions,179);assert.equal(r.events,38);assert.equal(r.pairedComponents,1520);assert.equal(r.portfolioRuns,20);assert.equal(r.independentValidation,false);assert.equal(r.executionAuthorized,false);assert.throws(()=>reconcile(d,o,marks.slice(1),E,checkpoint),/MARK|COVERAGE/);assert.throws(()=>reconcile(d,o,marks,E,{decision:{count:179,head:'wrong'}}),/CHECKPOINT/);console.log(JSON.stringify(r));
 }finally{rmSync(root,{recursive:true,force:true})}
});
