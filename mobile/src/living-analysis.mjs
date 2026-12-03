// Compare two recorded market observations, not two verdicts on the same fact.
const H=3600000;
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const number=v=>typeof v==='number'&&Number.isFinite(v);
function snapshot(turn){
 if(!turn||turn.pending||turn.error||!['BTCUSDT','ETHUSDT','SOLUSDT'].includes(turn.asset)||!Array.isArray(turn.reply?.evidence))return null;
 const rows=turn.reply.evidence.filter(e=>e?.tool==='market');if(rows.length!==1)return null;
 const p=rows[0].payload,c=p?.context,f=p?.facts;
 if(!p||!['OBSERVED','HISTORICAL_STALE'].includes(p.state)||p.decision!=='WAIT'||c?.instrument!==turn.asset||c.venue!=='binance_us'||c.market_type!=='spot'||c.quote!=='USDT'||c.timeframe!=='1h'||!hash(p.evidence_id)||!hash(p.artifact_id)||!stamp(p.observed_ms)||p.observed_ms%H!==0||!stamp(p.available_ms)||p.available_ms<p.observed_ms||!number(f?.close)||f.close<=0||!number(f.return_24h_pct))return null;
 return {symbol:turn.asset,id:p.evidence_id,artifact:p.artifact_id,observed:p.observed_ms,available:p.available_ms,close:f.close,direction:f.return_24h_pct>0?'UP':f.return_24h_pct<0?'DOWN':'FLAT',historical:turn.archived===true||p.state==='HISTORICAL_STALE'};
}
export function compareDialogueObservations(turns,index){
 if(!Array.isArray(turns)||turns.length>20||!Number.isInteger(index)||index<1||index>=turns.length)return null;
 const current=snapshot(turns[index]);if(!current)return null;
 // Use the nearest preceding valid observation of the same instrument, never another conversation.
 let before=null;
 for(let i=index-1;i>=0;i--){const candidate=snapshot(turns[i]);if(candidate?.symbol===current.symbol){before=candidate;break;}}
 if(!before)return null;
 const base={before,current,tradeAuthorized:false,scope:'DIALOGUE_OBSERVATIONS_ONLY'};
 if(current.observed===before.observed)return {...base,state:current.id===before.id&&current.artifact===before.artifact&&current.close===before.close&&current.direction===before.direction&&current.available===before.available?'SAME_OBSERVATION':'REVIEW_REQUIRED'};
 if(current.observed<before.observed||current.available<=before.available||current.id===before.id||current.artifact===before.artifact)return {...base,state:'REVIEW_REQUIRED'};
 const change=100*(current.close/before.close-1);if(!number(change))return {...base,state:'REVIEW_REQUIRED'};
 return {...base,state:'NEW_OBSERVATION',changePct:change,hoursBetween:(current.observed-before.observed)/H,directionChanged:current.direction!==before.direction};
}
