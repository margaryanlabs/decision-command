export type CrossWindow={hours:24|48;samples:number;start:number;end:number;leftReturn:number;rightReturn:number;relative:number;correlation:number|null;agreement:number};
export type CrossPair={peer:string;leftId:string;rightId:string;leftAvailable:number;rightAvailable:number;windows:CrossWindow[]};
export type CrossMarket={status:'READY'|'PARTIAL'|'UNAVAILABLE';observed:number;cutoff:number;pairs:CrossPair[];missing:string[]};
const STEP=3600000;
const SYMBOLS=['BTCUSDT','ETHUSDT','SOLUSDT'];
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const stamp=(v:unknown):v is number=>finite(v)&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const near=(a:number,b:number)=>Number.isFinite(b)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
export function parseCrossMarket(input:unknown,anchor:string,observed:number,now:number):CrossMarket|null{
  const c=obj(input),missing=obj(c?.['missing']),cutoff=c?.['as_of_ms'];
  if(!c||!missing||!SYMBOLS.includes(anchor)||!stamp(observed)||observed%STEP!==0||!stamp(now)||!stamp(cutoff)||c['observed_ms']!==observed||observed>cutoff||cutoff>now||now-observed>=2*STEP||c['version']!=='cross-market-v1'||c['anchor']!==anchor||c['venue']!=='binance_us'||c['market_type']!=='spot'||c['quote']!=='USDT'||c['timeframe']!=='1h'||c['causal_attribution']!==false||c['used_for_hypothesis']!==false||c['grants_execution_authority']!==false||c['decision']!=='WAIT'||!Array.isArray(c['pairs'])||c['pairs'].length>2)return null;
  const pairs:CrossPair[]=[],seen=new Set<string>(),rightIds=new Set<string>();
  let commonId:string|undefined,commonAvailable:number|undefined;
  for(const item of c['pairs']){
    const p=obj(item),peer=p?.['right'],lid=p?.['left_evidence_id'],rid=p?.['right_evidence_id'],la=p?.['left_available_ms'],ra=p?.['right_available_ms'];
    if(!p||p['left']!==anchor||typeof peer!=='string'||peer===anchor||!SYMBOLS.includes(peer)||seen.has(peer)||!id(lid)||!id(rid)||lid===rid||rightIds.has(rid)||!stamp(la)||!stamp(ra)||la<observed||ra<observed||la>cutoff||ra>cutoff||(commonId!==undefined&&(commonId!==lid||commonAvailable!==la))||!Array.isArray(p['windows'])||p['windows'].length!==2)return null;
    commonId=lid;commonAvailable=la;seen.add(peer);rightIds.add(rid);
    const windows:CrossWindow[]=[];
    for(const hours of [24,48] as const){
      const matches=p['windows'].filter(x=>obj(x)?.['hours']===hours),w=matches.length===1?obj(matches[0]):null;
      if(!w||w['samples']!==hours||w['start_ms']!==observed-hours*STEP||w['end_ms']!==observed)return null;
      const l=w['left_return_pct'],r=w['right_return_pct'],rel=w['relative_return_pp'],corr=w['correlation'],agree=w['direction_agreement'];
      if(!finite(l)||!finite(r)||l< -100||r< -100||!finite(rel)||!near(rel,l-r)||(corr!==null&&(!finite(corr)||corr< -1||corr>1))||!finite(agree)||agree<0||agree>1||!near(agree*hours,Math.round(agree*hours)))return null;
      windows.push({hours,samples:hours,start:observed-hours*STEP,end:observed,leftReturn:l,rightReturn:r,relative:rel,correlation:corr,agreement:agree});
    }
    pairs.push({peer,leftId:lid,rightId:rid,leftAvailable:la,rightAvailable:ra,windows});
  }
  const absent=SYMBOLS.filter(s=>s!==anchor&&!seen.has(s));
  if(Object.keys(missing).length!==absent.length||absent.some(s=>missing[s]!=='NO_SYNCHRONIZED_EVIDENCE'))return null;
  const status=pairs.length===2?'READY':pairs.length===1?'PARTIAL':'UNAVAILABLE';
  if(c['status']!==status)return null;
  return {status,observed,cutoff,pairs,missing:absent};
}
