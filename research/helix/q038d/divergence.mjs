import {transitions} from '../q038c/transitions.mjs';
function divergence(rows,validateTransitions){
 validateTransitions(rows);
 const H=3600000,T=Date.UTC(2026,10,20,6),S=["BTCUSDT","ETHUSDT","SOLUSDT"],ok=(v,m)=>{if(!v)throw Error(m)},sign=Math.sign;
 const range=a=>Math.max(...a)-Math.min(...a),mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
 const byTime=Array.from({length:66},(_,i)=>S.map(symbol=>rows.find(x=>x.symbol===symbol&&x.t===T+i*H)));
 const timeRows=byTime.map(a=>{const p=a.map(x=>sign(x.priceBps)),o=a.map(x=>sign(x.oiBps)),samePrice=new Set(p).size===1,opposed=o.includes(-1)&&o.includes(1),sameOi=new Set(o).size===1;return {t:a[0].t,group:!samePrice?"OTHER_PRICE_PATTERN":opposed?"PRICE_ALIGNED_OI_DIVERGENT":sameOi?"PRICE_ALIGNED_OI_ALIGNED":"PRICE_ALIGNED_OI_OTHER",priceRangeBps:range(a.map(x=>x.priceBps)),oiRangeBps:range(a.map(x=>x.oiBps)),basisRangeBps:range(a.map(x=>x.basisBps)),longShareRangePp:100*range(a.map(x=>x.longAccount))};});
 const timeSummary=["PRICE_ALIGNED_OI_DIVERGENT","PRICE_ALIGNED_OI_ALIGNED","PRICE_ALIGNED_OI_OTHER","OTHER_PRICE_PATTERN"].map(group=>{const a=timeRows.filter(x=>x.group===group);return {group,n:a.length,...Object.fromEntries(["priceRangeBps","oiRangeBps","basisRangeBps","longShareRangePp"].map(k=>[k,mean(a.map(x=>x[k]))]))};});
 const pairRows=[];
 for(let k=1;k<=16;k++){const a=byTime[k*4],b=byTime[(k-1)*4];for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){const x=a[i],y=a[j],px=b[i],py=b[j];const oiDifference=x.oiBps-y.oiBps,priceDifference=x.priceBps-y.priceBps,longShareChangeDifferencePp=100*((x.longAccount-px.longAccount)-(y.longAccount-py.longAccount)),basisChangeDifferenceBps=(x.basisBps-px.basisBps)-(y.basisBps-py.basisBps),fundingChangeDifferenceBps=(x.fundingBps-px.fundingBps)-(y.fundingBps-py.fundingBps);pairRows.push({t:x.t,pair:x.symbol+"/"+y.symbol,priceAlignedOiOpposed:sign(x.priceBps)===sign(y.priceBps)&&sign(x.oiBps)*sign(y.oiBps)===-1,oiDifference,priceDifference,longShareChangeDifferencePp,basisChangeDifferenceBps,fundingChangeDifferenceBps});}}
 ok(pairRows.length===48&&timeSummary.reduce((s,x)=>s+x.n,0)===66,"COUNTS");
 const pairSummary=[{group:"ALL",rows:pairRows},{group:"PRICE_ALIGNED_OI_OPPOSED",rows:pairRows.filter(x=>x.priceAlignedOiOpposed)}].map(g=>({group:g.group,n:g.rows.length,comparisons:Object.fromEntries(["priceDifference","longShareChangeDifferencePp","basisChangeDifferenceBps","fundingChangeDifferenceBps"].map(key=>{let same=0,opposite=0,zero=0;for(const x of g.rows){const s=sign(x.oiDifference)*sign(x[key]);if(s===1)same++;else if(s===-1)opposite++;else zero++;}return [key,{same,opposite,zero}];}))}));
 return {classification:"DESCRIPTIVE_DIVERGENCE_ONLY",timeSummary,pairSummary,timeRows,pairRows,independentValidation:false,publicationTimingVerified:false,executionAuthorized:false,holdoutActivated:false};
}
export function analyze(rows){return divergence(rows,transitions);}
