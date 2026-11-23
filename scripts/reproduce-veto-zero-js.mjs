/** VETO ZERO: offline independent JS four-fold replay. No network, orders or alpha claim. */
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
const H=3600000, SYMS=["BTC","ETH","SOL"], FOLDS=4, WINDOW=96;
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)));};
const clip=(x,l,h)=>Math.min(h,Math.max(l,x));
const sig=x=>x>=0?1/(1+Math.exp(-x)):Math.exp(x)/(1+Math.exp(x));
const sha=x=>createHash("sha256").update(x).digest("hex");
const fail=m=>{throw Error("VETO_ZERO_REJECTED:"+m);};
const iso=x=>new Date(x).toISOString();
const load=p=>JSON.parse(readFileSync(p,"utf8"));
export function loadFrozen(folder){
 const manifest=load(join(folder,"manifest.json"));
 if(manifest.schema!=="veto-zero-closed-historical-benchmark-v1"||
    manifest.source_archive_attestation!=="NONE_PUBLIC_API_UNATTESTED"||
    manifest.scientific_validated!==false||manifest.profitability_claim!==false||
    JSON.stringify(manifest.frozen_universe)!==JSON.stringify(SYMS.map(s=>s+"USDT")))
    fail("BAD_MANIFEST");
 const cutoff=Date.parse(manifest.snapshot_cutoff_utc);
 if(!Number.isSafeInteger(cutoff)||cutoff%H)fail("BAD_CUTOFF");
 const data={},source_sha256={},git_blobs={};
 let timeline;
 for(const sym of SYMS){
  const key=sym+"USDT",bytes=readFileSync(join(folder,key+".json")),meta=manifest.files?.[key];
  if(!meta||sha(bytes)!==meta.sha256||bytes.length!==meta.bytes)fail("BAD_SOURCE_DIGEST_"+sym);
  const json=JSON.parse(bytes.toString("utf8"));
  if(!Array.isArray(json)||json.length<700||json.length!==meta.count)fail("BAD_ROW_COUNT_"+sym);
  const bars=json.map((row,i)=>{
   if(!Array.isArray(row)||row.length<8||!Number.isSafeInteger(row[0])||row[0]%H)fail("BAD_TIME_"+sym);
   if(!Number.isSafeInteger(row[6])||row[6]!==row[0]+H-1)fail("BAD_CANDLE_CLOSE_TIME_"+sym);
   const o=+row[1],h=+row[2],l=+row[3],c=+row[4],v=+row[7];
   if(![o,h,l,c,v].every(Number.isFinite)||Math.min(o,h,l,c,v)<=0||
      l>Math.min(o,c)||h<Math.max(o,c)||h<l||row[0]+H>cutoff||
      i>0&&row[0]!==json[i-1][0]+H)fail("BAD_OHLCV_"+sym);
   return {t:row[0],o,h,l,c,v};
  });
  if(iso(bars[0].t)!==meta.first_open_utc||iso(bars.at(-1).t+H)!==meta.last_close_utc)
   fail("BAD_CLOCK_BOUND_"+sym);
  const times=bars.map(x=>x.t);
  if(timeline&&times.some((x,i)=>x!==timeline[i]))fail("CROSS_ASSET_TIME_MISMATCH");
  timeline=times;
  data[sym]=bars;source_sha256[sym]=sha(bytes);
  git_blobs[sym]=createHash("sha1").update(Buffer.concat([Buffer.from("blob "+bytes.length+"\0"),bytes])).digest("hex");
 }
 return {data,source_sha256,git_blobs};
}
function features(b,i){
 const returns=[];for(let j=i-23;j<=i;j++)returns.push(Math.log(b[j].c/b[j-1].c));
 const sigma=Math.sqrt(mean(returns.map(x=>x*x)));
 if(sigma<=1e-12)fail("ZERO_VOL");
 const vols=[];for(let j=i-24;j<i;j++)vols.push(Math.log1p(b[j].v));
 const x=[clip(Math.abs(returns.at(-1))/sigma,0,10),
          clip(Math.log(b[i].h/b[i].l)/sigma,0,12),
          clip(sigma*1000,0,100),
          clip((Math.log1p(b[i].v)-mean(vols))/(sd(vols)+.1),-6,6)];
 return {x,sigma};
}
function fit(train,indices){
 const rate=mean(train.map(r=>r.y));
 if(rate<=.001||rate>=.999)fail("TRAIN_CLASS_COLLAPSE");
 const av=indices.map(j=>mean(train.map(r=>r.x[j])));
 const dev=indices.map((j,k)=>Math.max(.0001,sd(train.map(r=>r.x[j]))));
 const X=train.map(r=>[1,...indices.map((j,k)=>clip((r.x[j]-av[k])/dev[k],-6,6))]);
 const w=[Math.log(rate/(1-rate)),...indices.map(()=>0)];
 for(let it=0;it<550;it++){
  const g=w.map(()=>0);
  for(let i=0;i<train.length;i++){
   const err=sig(w.reduce((s,v,k)=>s+v*X[i][k],0))-train[i].y;
   for(let k=0;k<w.length;k++)g[k]+=err*X[i][k];
  }
  for(let k=0;k<w.length;k++)w[k]-=.12*(g[k]/train.length+(k>0?.02*w[k]:0));
 }
 const predict=x=>sig(w.reduce((s,v,k)=>s+v*(k===0?1:clip((x[indices[k-1]]-av[k-1])/dev[k-1],-6,6)),0));
 return {rate,predict};
}
const brier=(rows,key)=>mean(rows.map(r=>(r[key]-r.y)**2));
export function reproduce({data,git_blobs,source_sha256}){
 const len=data.BTC.length;
 const step=Math.floor((len-1-96-(299+2))/3);
 if(step<97||SYMS.some(s=>data[s].length!==len))fail("BAD_FOLD_WINDOW");
 const folds=[],all=[];
 for(let fold=0;fold<4;fold++){
  const endTrain=299+step*fold,start=endTrain+2,stop=start+96;
  if(stop>=len)fail("FUTURE_FOLD");
  const train=[];
  for(const sym of SYMS){
   const bars=data[sym];
   for(let i=24;i<endTrain;i++){
    const {x,sigma}=features(bars,i);
    train.push({x,y:+(Math.abs(Math.log(bars[i+1].c/bars[i].c))>1.5*sigma)});
   }
  }
  const model=fit(train,[0,1,2,3]),range=fit(train,[1]),rows=[];
  for(let i=start;i<stop;i++)for(const sym of SYMS){
   const bars=data[sym],{x,sigma}=features(bars,i);
   rows.push({sym,y:+(Math.abs(Math.log(bars[i+1].c/bars[i].c))>1.5*sigma),
    constant:model.rate,four:model.predict(x),range:range.predict(x)});
  }
  const metrics=Object.fromEntries(["constant","range","four"].map(k=>[k,brier(rows,k)]));
  const bySym=Object.fromEntries(SYMS.map(s=>{
   const rr=rows.filter(r=>r.sym===s);
   return [s,{four:brier(rr,"four"),range:brier(rr,"range"),events:rr.reduce((a,r)=>a+r.y,0)}];
  }));
  folds.push({fold:fold+1,test_first_asof_utc:iso(data.BTC[start].t+H),
    test_last_target_utc:iso(data.BTC[stop-1].t+2*H),test_rows:rows.length,
    events:rows.reduce((a,r)=>a+r.y,0),brier:metrics,four_minus_range:metrics.four-metrics.range,bySym});
  all.push(...rows);
 }
 const scores=Object.fromEntries(["constant","range","four"].map(k=>[k,brier(all,k)]));
 return {protocol:"veto-zero-frozen-archive-js-independent-method-crosscheck-20261101",
  source_git_blobs:git_blobs,source_sha256,source_signed_by_exchange:false,
  source_read_from_github:false,bar_count_per_asset:len,folds,
  pooled:{test_rows:all.length,events:all.reduce((a,r)=>a+r.y,0),brier:scores,
   four_minus_range:scores.four-scores.range,
   four_better_folds:folds.filter(f=>f.four_minus_range<0).length},
  validated_alpha:false,trade_execution_enabled:false,independent_replication:false,
  conclusion:"RETROSPECTIVE_ONLY_NO_TRADING_OR_ALPHA_CLAIM"};
}
export function verifyPublished(computed,published,tolerance=1e-7){
 const errors=[],eq=(a,b,key)=>{
  if(typeof a!=="number"||typeof b!=="number"||!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>tolerance)errors.push(key);
 };
 if(computed.protocol!==published.protocol||published.validated_alpha!==false||
    published.trade_execution_enabled!==false||published.folds?.length!==4)errors.push("PROTOCOL");
 for(const s of SYMS)if(computed.source_git_blobs[s]!==published.source_git_blobs?.[s])errors.push("SOURCE_"+s);
 for(let i=0;i<4&&published.folds?.length===4;i++){
  const a=computed.folds[i],b=published.folds[i];
  if(a.events!==b.events||a.test_rows!==b.test_rows||
     a.test_first_asof_utc!==new Date(b.test_first_asof_utc).toISOString()||
     a.test_last_target_utc!==new Date(b.test_last_target_utc).toISOString())errors.push("FOLD_TIME_EVENTS_"+i);
  for(const k of ["constant","range","four"])eq(a.brier[k],b.brier?.[k],"FOLD_BRIER_"+i+"_"+k);
  for(const s of SYMS){
   if(a.bySym[s].events!==b.bySym?.[s]?.events)errors.push("ASSET_EVENTS_"+i+"_"+s);
   for(const k of ["four","range"])eq(a.bySym[s][k],b.bySym?.[s]?.[k],"ASSET_BRIER_"+i+"_"+s+"_"+k);
  }
 }
 for(const k of ["constant","range","four"])eq(computed.pooled.brier[k],published.pooled?.brier?.[k],"POOLED_"+k);
 if(computed.pooled.events!==published.pooled?.events||
    computed.pooled.four_better_folds!==published.pooled?.four_better_folds)errors.push("POOLED_COUNTS");
 return {parity:errors.length?"FAIL":"PASS",errors,trading_admission:"DENIED",validated_alpha:false};
}
function main(args){
 const opts={};
 for(let i=0;i<args.length;i+=2){
  if(!["--archive-dir","--reference","--out"].includes(args[i])||!args[i+1])fail("CLI_ARGUMENTS");
  opts[args[i].slice(2)]=args[i+1];
 }
 if(!opts["archive-dir"])fail("ARCHIVE_DIR_REQUIRED");
 const result=reproduce(loadFrozen(resolve(opts["archive-dir"])));
 const reference=opts.reference?load(opts.reference):null;
 const check=reference?verifyPublished(result,reference):null;
 const output={...result,published_diagnostic_check:check};
 if(opts.out)writeFileSync(opts.out,JSON.stringify(output,null,2)+"\n",{flag:"wx"});
 console.log(JSON.stringify({folds:result.folds.length,pooled:result.pooled,
  verdict:check?.parity??"UNVERIFIED_REFERENCE",trading_admission:"DENIED"},null,2));
 if(check?.parity==="FAIL")process.exitCode=2;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{main(process.argv.slice(2));}catch(e){console.error(String(e));process.exitCode=2;}
}
