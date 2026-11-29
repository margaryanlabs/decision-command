// Preregistered Q017A diagnostic; no execution authority.
export function simulate(bars,events,start,end,method,bps){
 const D=86400000,init=10000;let eq=init,qty=0,prior=0,ptr=0,gross=0,funding=0,fees=0,turnover=0,peak=init,dd=0,entries=0,exits=0,held=0,opened=null,holdingDays=0,capExits=0;
 const curve=[],trades=[];while(ptr<events.length&&events[ptr].t<start)ptr++;
 function settle(t){while(ptr<events.length&&events[ptr].t<=t){const x=events[ptr++],d=-qty*x.mark*x.rate;eq+=d;funding+=d;}}
 function mark(p){const v=qty*(p-prior);gross+=v;eq+=v;prior=p;}
 function change(next,p,t){const tr=Math.abs(next-qty)*p,f=tr*bps/10000;turnover+=tr;fees+=f;eq-=f;if(qty===0&&next>0){entries++;opened=t;}if(qty>0&&next===0){exits++;holdingDays+=(t-opened)/D;trades.push({entry:opened,exit:t});opened=null;}qty=next;}
 for(let i=0;i<bars.length;i++){const b=bars[i],t=b.t;if(t<start||t>=end)continue;
 if(i<61)throw Error("warmup");if(!prior)prior=b.open;mark(b.open);settle(t);
 const cap=qty*b.open>eq*.25;
 const week=new Date(t).getUTCDay()===1,first=t===start;
 const sig=bars[i-2].close>bars.slice(i-61,i-1).reduce((s,x)=>s+x.close,0)/60 && bars[i-2].close>bars[i-22].close;
 if(cap){change(0,b.open,t);capExits++;}
 else if(week||first){const on=method==="fixedLong"||method==="swing"&&sig;if(on&&!qty)change(eq*.20/b.open,b.open,t);else if(!on&&qty)change(0,b.open,t);}
 if(qty)held++;
 mark(b.close);settle(t+D-1);if(t+D===end&&qty)change(0,b.close,t+D-1);
 if(!Number.isFinite(eq)||eq<=0)throw Error("invalid equity");peak=Math.max(peak,eq);dd=Math.max(dd,1-eq/peak);curve.push(eq);
 }
 if(curve.length!==(end-start)/D||Math.abs(eq-init-gross-funding+fees)>1e-7)throw Error("reconciliation");
 return {method,bps,start,end,grossPct:gross/init*100,fundingPct:funding/init*100,costPct:fees/init*100,netPct:(eq/init-1)*100,turnoverMultiple:turnover/init,closeDrawdownPct:dd*100,entries,exits,heldDays:held,meanHoldingDays:exits?holdingDays/exits:null,capExits,curve,trades};
}
export function validate(symbol,klines,funding,start,end,warmup){
 const D=86400000,H=28800000;
 if(!Array.isArray(klines)||klines.length!==(end-warmup)/D||!Array.isArray(funding)||funding.length!==(end-start)/H)throw Error(symbol+" data count");
 const bars=klines.map((x,i)=>{const t=x[0],o=Number(x[1]),h=Number(x[2]),l=Number(x[3]),c=Number(x[4]);if(t!==warmup+i*D||x[6]!==t+D-1||![o,h,l,c].every(v=>Number.isFinite(v)&&v>0)||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error(symbol+" candle");return {t,open:o,close:c};});
 const events=funding.map((x,i)=>{const t=x.fundingTime,rate=Number(x.fundingRate),mark=Number(x.markPrice);if(x.symbol!==symbol||!Number.isSafeInteger(t)||t<start||t>=end||Math.abs(t-(start+i*H))>60000||(i&&t<=funding[i-1].fundingTime)||typeof x.fundingRate!=="string"||!x.fundingRate.trim()||!Number.isFinite(rate)||Math.abs(rate)>.01||!Number.isFinite(mark)||mark<=0)throw Error(symbol+" funding coverage");return {t,rate,mark};});
 return {bars,events};
}
