// Q035C frozen research-only signal; no market/network/order integration.
export function admission(input){
 const D=86400000;
 const fail=reason=>({status:"INVALID",reason,executionAuthorized:false});
 if(!input||!["BCHUSDT","DOGEUSDT","NEARUSDT"].includes(input.symbol)||input.contextSymbol!=="BTCUSDT"||!Number.isSafeInteger(input.t)||input.t%D!==0||input.t<33*D)return fail("IDENTITY");
 const {t}=input;
 const numeric=x=>typeof x==="number"&&Number.isFinite(x)||typeof x==="string"&&x.trim()!==""&&Number.isFinite(Number(x));
 function parse(rows){
  if(!Array.isArray(rows)||rows.length!==32)return null;
  const out=[];
  for(let i=0;i<32;i++){
   const r=rows[i],time=t-(33-i)*D;
   if(!Array.isArray(r)||r[0]!==time||r[6]!==time+D-1||![r[1],r[2],r[3],r[4],r[7]].every(numeric))return null;
   const [o,h,l,c,v]=[r[1],r[2],r[3],r[4],r[7]].map(Number);
   if(!(o>0&&h>0&&l>0&&c>0&&v>0&&h>=Math.max(o,c,l)&&l<=Math.min(o,c)))return null;
   out.push({c,v});
  }
  return out;
 }
 const asset=parse(input.asset),btc=parse(input.btc);
 if(!asset||!btc)return fail("CLOSED_BAR_INTEGRITY");
 const avg=a=>a.reduce((s,x)=>s+x,0)/a.length,logRatio=(x,y)=>Math.log(x)-Math.log(y);
 const returns=Array.from({length:30},(_,i)=>logRatio(asset[i+1].c,asset[i].c));
 const m=avg(returns),sd=Math.sqrt(returns.reduce((s,r)=>s+(r-m)**2,0)/29);
 const shock=logRatio(asset[31].c,asset[30].c),ratio=asset[31].v/avg(asset.slice(1,31).map(x=>x.v));
 const trend=btc[30].c/btc[0].c-1,relative=logRatio(asset[30].c,asset[0].c)-logRatio(btc[30].c,btc[0].c);
 if(![m,sd,shock,ratio,trend,relative].every(Number.isFinite))return fail("NONFINITE_FEATURE");
 const z=sd>0?(shock-m)/sd:null;
 const qualified=sd>0&&Math.abs(shock-m)>=2.5*sd&&ratio>=1.5&&shock!==0;
 const features={shock,mean:m,sd,z,volumeRatio:ratio,btcTrend:trend,relativeLogReturn:relative,latestInputOpen:t-2*D,latestInputClose:t-D-1};
 if(!qualified)return {status:"NO_OPPORTUNITY",features,executionAuthorized:false};
 const neutral=Math.abs(trend)<.05,sign=Math.sign(shock);
 const original=neutral?"WAIT":Math.sign(trend)===sign?"CONTINUATION":"RECOVERY";
 const candidate=neutral&&sign*relative>0?"CONTINUATION":original;
 const position=choice=>choice==="WAIT"?0:choice==="CONTINUATION"?sign:-sign;
 const choices={original,candidate,alwaysContinuation:"CONTINUATION",neutralContinuation:neutral?"CONTINUATION":original,cash:"WAIT"};
 return {status:"RESEARCH_OPPORTUNITY",neutral,features,choices,directions:Object.fromEntries(Object.entries(choices).map(([k,v])=>[k,position(v)])),reserveUntil:t+3*D,executionAuthorized:false};
}
export function selfTest(){
 const D=86400000,t=Date.UTC(2026,11,1);
 function rows(rate,shock,volume=2,pattern=true){
  let c=100;const r=[];
  for(let i=0;i<32;i++){
   const o=c;if(i>0)c=i===31?c*Math.exp(shock):c*Math.exp(rate+(pattern?(i%2?.001:-.001):0));
   const time=t-(33-i)*D;r.push([time,o,Math.max(o,c),Math.min(o,c),c,1,time+D-1,i===31?volume*100:100]);
  }return r;
 }
 const mk=(ar=.001,s=.08,br=0,v=2)=>({symbol:"BCHUSDT",contextSymbol:"BTCUSDT",t,asset:rows(ar,s,v),btc:rows(br,.001)});
 const cases=[
 ["neutral aligned long",()=>admission(mk()),r=>r.neutral&&r.choices.original==="WAIT"&&r.directions.candidate===1],
 ["neutral aligned short",()=>admission(mk(-.001,-.08)),r=>r.neutral&&r.directions.candidate===-1],
 ["neutral opposite relative trend",()=>admission(mk(-.001,.08)),r=>r.choices.candidate==="WAIT"],
 ["zero relative trend",()=>admission(mk(0,.08)),r=>r.features.relativeLogReturn===0&&r.choices.candidate==="WAIT"],
 ["nonneutral continuation unchanged",()=>admission(mk(.001,.08,.003)),r=>!r.neutral&&r.choices.candidate===r.choices.original&&r.directions.candidate===1],
 ["nonneutral recovery unchanged",()=>admission(mk(.001,-.08,.003)),r=>!r.neutral&&r.choices.candidate==="RECOVERY"&&r.directions.candidate===1],
 ["volume reject",()=>admission(mk(.001,.08,0,1.49)),r=>r.status==="NO_OPPORTUNITY"],
 ["small shock reject",()=>admission(mk(.001,.001)),r=>r.status==="NO_OPPORTUNITY"],
 ["future bar reject",()=>{const i=mk();i.asset[31][0]+=D;return admission(i)},r=>r.status==="INVALID"],
 ["missing bar reject",()=>{const i=mk();i.btc.pop();return admission(i)},r=>r.status==="INVALID"],
 ["bad close time reject",()=>{const i=mk();i.asset[31][6]++;return admission(i)},r=>r.status==="INVALID"],
 ["bad OHLC reject",()=>{const i=mk();i.asset[0][2]=1;return admission(i)},r=>r.status==="INVALID"],
 ["invalid volume reject",()=>{const i=mk();i.asset[0][7]="";return admission(i)},r=>r.status==="INVALID"],
 ["unknown instrument reject",()=>admission({...mk(),symbol:"TRXUSDT"}),r=>r.status==="INVALID"],
 ["wrong context reject",()=>admission({...mk(),contextSymbol:"ETHUSDT"}),r=>r.status==="INVALID"],
 ["off-grid timestamp reject",()=>admission({...mk(),t:t+1}),r=>r.status==="INVALID"],
 ["fixed horizon and controls",()=>admission(mk()),r=>r.reserveUntil===t+3*D&&r.directions.cash===0&&r.directions.neutralContinuation===1&&r.features.latestInputClose===t-D-1],
 ["exact volume threshold",()=>admission(mk(.001,.08,0,1.5)),r=>r.status==="RESEARCH_OPPORTUNITY"]
 ];
 return cases.map(([name,run,check])=>{const r=run();if(!check(r)||r.executionAuthorized!==false)throw Error("TEST "+name+" "+JSON.stringify(r));return {name,passed:true};});
}
