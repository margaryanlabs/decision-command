// Q040G fixed predecision feature reconstruction, not a signal.
export function diagnose(receipt,archives,context){
 const D=86400000,T=Date.UTC(2023,0,1),M=Date.UTC(2023,6,1),E=Date.UTC(2024,0,1),S=["BCHUSDT","DOGEUSDT","NEARUSDT"],ok=(v,m)=>{if(!v)throw Error(m)},avg=a=>a.reduce((s,x)=>s+x,0)/a.length,sg=Math.sign;
 ok(receipt.classification==="Q040F_PAIRED_FAILURE_ATTRIBUTION_COMPLETE_REJECTION_UNCHANGED"&&receipt.executionAuthorized===false&&receipt.holdoutActivated===false&&receipt.result.rows.length===132,"RECEIPT");
 function bars(k,start,end,vol){ok(k.length===(end-start)/D,"COUNT");return k.map((r,i)=>{const t=start+i*D,[o,h,l,c]=r.slice(1,5).map(Number),v=Number(r[7]);ok(r[0]===t&&r[6]===t+D-1&&[o,h,l,c].every(x=>Number.isFinite(x)&&x>0)&&h>=Math.max(o,l,c)&&l<=Math.min(o,h,c)&&(!vol||Number.isFinite(v)&&v>0),"BAR");return {t,c,v};});}
 ok(context.symbol==="BTCUSDT"&&context.start===T-33*D&&context.end===E&&archives.length===6,"CONTEXT");
 const btc=new Map(bars(context.klines,context.start,context.end,false).map(x=>[x.t,x.c]));
 const results=[];
 for(const [id,start,end] of [["H1",T,M],["H2",M,E]])for(const symbol of S){
 const found=archives.filter(a=>a.symbol===symbol&&a.start===start&&a.end===end);ok(found.length===1,"ARCHIVE");
 const b=bars(found[0].klines,start-32*D,end,true),paired=receipt.result.rows.filter(x=>x.id===id&&x.symbol===symbol&&x.clock==="t"&&x.bps===10);
 const pm=new Map(paired.map(x=>[x.t,x]));ok(pm.size===paired.length,"DUPLICATE");
 function features(i){
 const t=b[i].t,j=i-2,shock=Math.log(b[j].c/b[j-1].c),past=Array.from({length:30},(_,k)=>Math.log(b[j-30+k].c/b[j-31+k].c)),m=avg(past),sd=Math.sqrt(past.reduce((s,x)=>s+(x-m)**2,0)/29),volumeRatio=b[j].v/avg(b.slice(j-30,j).map(x=>x.v));const c=btc.get(t-3*D),p=btc.get(t-10*D),base=btc.get(t-33*D);ok(c>0&&p>0&&base>0,"BTC");
 const btc30=c/base-1,recent=Math.log(c/p),prior=Math.log(p/base),relative=Math.log(b[i-3].c/b[i-10].c)-recent;
 const choice=Math.abs(btc30)<.05?"WAIT":sg(btc30)===sg(shock)?"continuation":"recovery";
 return {shock,shockZ:sd>0?(shock-m)/sd:null,volumeRatio,btc30,btcRecent7:recent,btcPrior23:prior,disagreement:sg(recent)*sg(prior)<0,relative7:relative,choice,qualifies:sd>0&&Math.abs(shock-m)>=2.5*sd&&volumeRatio>=1.5&&sg(shock)!==0};
 }
 let n=0;
 for(let i=33;i+3<b.length;){const t=b[i].t,f=features(i);if(!f.qualifies){i++;continue;}const r=pm.get(t);ok(r&&r.category===f.choice&&r.exit===t+3*D&&Number.isFinite(r.low)&&Number.isFinite(r.high)&&r.low<=r.high,"JOIN");
 // Mutate only post-cutoff prices in a local clone of the feature input.
 const original=b[i].c;b[i].c*=2;const changed=features(i);b[i].c=original;ok(JSON.stringify(f)===JSON.stringify(changed),"FUTURE_INVARIANCE");
 results.push({id,symbol,t,shockCloseAt:t-D-1,contextCloseAt:t-2*D-1,features:f,pairedDifference:{low:r.low,high:r.high}});n++;i+=3;}
 ok(n===paired.length,"COVERAGE");
 }
 ok(results.length===33,"TOTAL");
 const keys=["shockZ","volumeRatio","btc30","btcRecent7","btcPrior23","relative7"],stats=rows=>({n:rows.length,disagreement:rows.filter(x=>x.features.disagreement).length,means:Object.fromEntries(keys.map(k=>[k,rows.length?avg(rows.map(x=>x.features[k])):null])),sumLow:rows.reduce((s,x)=>s+x.pairedDifference.low,0),sumHigh:rows.reduce((s,x)=>s+x.pairedDifference.high,0)});
 const summaries=["H1","H2"].map(id=>{const a=results.filter(x=>x.id===id),r=a.filter(x=>x.features.choice==="recovery");return {id,choices:Object.fromEntries(["WAIT","continuation","recovery"].map(k=>[k,stats(a.filter(x=>x.features.choice===k))])),recoveryByDisagreement:{yes:stats(r.filter(x=>x.features.disagreement)),no:stats(r.filter(x=>!x.features.disagreement))}};});
 return {classification:"PREDECISION_REGIME_DIAGNOSTIC_ONLY",rows:results,summaries,publicationTimingVerified:false,predictiveEvidence:false,executionAuthorized:false,holdoutActivated:false};
}
