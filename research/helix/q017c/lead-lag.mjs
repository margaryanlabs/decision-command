// Q017C locked lagged cross-market regression diagnostic; never trading authority.
export function leadLag(data,start,end){
 const H=14400000,F=2*H,W=start-128*H,I=10000,syms=["BTCUSDT","LINKUSDT","AVAXUSDT"];
 const series=syms.map(symbol=>{
  const v=data[symbol];if(!v||!Array.isArray(v.klines)||v.klines.length!==(end-W)/H||!Array.isArray(v.funding)||v.funding.length!==(end-start)/F)throw Error(symbol+":COUNT");
  const bars=v.klines.map((r,i)=>{const t=W+i*H,[o,h,l,c]=r.slice(1,5).map(Number);if(r[0]!==t||r[6]!==t+H-1||![o,h,l,c].every(x=>Number.isFinite(x)&&x>0)||h<Math.max(o,c)||l>Math.min(o,c))throw Error(symbol+":BAR");return {t,o,c};});
  const funding=v.funding.map((r,i)=>{const t=r.fundingTime,rate=Number(r.fundingRate),mark=Number(r.markPrice);if(r.symbol!==symbol||r.rateType!=="Regular"||!Number.isSafeInteger(t)||t<start||t>=end||Math.abs(t-(start+i*F))>60000||(i&&t<=v.funding[i-1].fundingTime)||typeof r.fundingRate!=="string"||!r.fundingRate.trim()||!Number.isFinite(rate)||Math.abs(rate)>.01||!Number.isFinite(mark)||mark<=0)throw Error(symbol+":FUNDING");return {t,rate,mark};});
  return {bars,funding};
 });
 const [btc,a,b]=series.map(x=>x.bars),x=i=>btc[i-2].c/btc[i-3].c-1,y=i=>a[i+1].o/a[i].o-b[i+1].o/b[i].o;
 const signals=[];
 for(let i=128;i<a.length-1;i++){
  const xs=[],ys=[];for(let j=i-121;j<=i-2;j++){xs.push(x(j));ys.push(y(j));}
  const mx=xs.reduce((s,v)=>s+v,0)/120,my=ys.reduce((s,v)=>s+v,0)/120;
  let xx=0,yy=0,xy=0;for(let k=0;k<120;k++){const u=xs[k]-mx,v=ys[k]-my;xx+=u*u;yy+=v*v;xy+=u*v;}
  if(!(xx>0&&yy>0))continue;
  const corr=xy/Math.sqrt(xx*yy),driver=x(i),forecast=my+xy/xx*(driver-mx);
  if(Math.abs(corr)<.25||Math.abs(driver)<.005||Math.abs(forecast)<.012)continue;
  const momentum=a[i-2].c/a[i-8].c-b[i-2].c/b[i-8].c;
  signals.push({i,t:a[i].t,corr,driver,forecast,side:Math.sign(forecast),baselineSide:Math.sign(momentum)});
 }
 const results=[];
 for(const bps of [10,25])for(const method of ["leadLag","relativeMomentum"]){
  let eq=I,gross=0,fund=0,cost=0,turnover=0,peak=I,dd=0;const events=[],curve=[];
  const by=new Map(signals.map(s=>[s.i,s]));
  for(let i=128;i<a.length-1;i++){
   const s=by.get(i),side=s?(method==="leadLag"?s.side:s.baselineSide):0;
   if(side){
    const entry=eq,n=.125*entry,qa=side*n/a[i].o,qb=-side*n/b[i].o,t=a[i].t,exit=a[i+1].t;
    const g=qa*(a[i+1].o-a[i].o)+qb*(b[i+1].o-b[i].o);
    const f=series[1].funding.filter(r=>r.t>t&&r.t<=exit).reduce((z,r)=>z-qa*r.mark*r.rate,0)+series[2].funding.filter(r=>r.t>t&&r.t<=exit).reduce((z,r)=>z-qb*r.mark*r.rate,0);
    const tr=Math.abs(qa)*(a[i].o+a[i+1].o)+Math.abs(qb)*(b[i].o+b[i+1].o),c=tr*bps/10000,net=g+f-c;
    eq+=net;gross+=g;fund+=f;cost+=c;turnover+=tr;events.push({t,exit,side,grossUsd:g,fundingUsd:f,costUsd:c,turnoverUsd:tr,netUsd:net,netBps:net/(2*n)*10000});
   }
   if(!Number.isFinite(eq)||eq<=0)throw Error("EQUITY");
   peak=Math.max(peak,eq);dd=Math.max(dd,1-eq/peak);curve.push(eq);
  }
  if(Math.abs(eq-I-gross-fund+cost)>1e-7)throw Error("ACCOUNTING");
  results.push({start,end,bps,method,opportunities:signals.length,completed:events.length,grossPct:gross/I*100,fundingPct:fund/I*100,costPct:cost/I*100,netPct:(eq/I-1)*100,turnoverMultiple:turnover/I,drawdownPct:dd*100,meanNetBps:events.length?events.reduce((s,e)=>s+e.netBps,0)/events.length:null,events,curve});
 }
 return {signals,results};
}
