// Offline schema prototype, no network, account, wallet, or trade actions.
// l2Book snapshots are not sequence-numbered Binance diffs; trade tid is not monotonic.
export function normalizeHyperliquid(frame,coin){
 const reject=reason=>({status:"REJECTED",reason,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
 const positive=x=>typeof x==="string"&&/^\d+(?:\.\d+)?$/.test(x)&&Number.isFinite(Number(x))&&Number(x)>0;
 const time=x=>Number.isSafeInteger(x)&&x>0;
 if(!["BTC","ETH","SOL"].includes(coin)||!frame||typeof frame!=="object")return reject("INPUT");
 const d=frame.data;
 if(frame.channel==="l2Book"){
  if(!d||d.coin!==coin||!time(d.time)||!Array.isArray(d.levels)||d.levels.length!==2)return reject("BOOK_SCHEMA");
  for(const [i,side] of d.levels.entries()){
   if(!Array.isArray(side)||!side.length||side.length>1000||side.some((v,j)=>!v||!positive(v.px)||!positive(v.sz)||!Number.isSafeInteger(v.n)||v.n<1||(j>0&&(i===0?Number(side[j-1].px)<=Number(v.px):Number(side[j-1].px)>=Number(v.px)))))return reject("BOOK_LEVEL");
  }
  if(Number(d.levels[0][0].px)>=Number(d.levels[1][0].px))return reject("CROSSED_BOOK");
  return {status:"SCHEMA_PASS_ONLY",venue:"HYPERLIQUID",coin,kind:"BOOK_SNAPSHOT",exchangeTime:d.time,bids:d.levels[0].map(x=>[x.px,x.sz,x.n]),asks:d.levels[1].map(x=>[x.px,x.sz,x.n]),sequenceContinuityProven:false,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
 }
 if(frame.channel==="trades"){
  if(!Array.isArray(d)||!d.length||d.length>10000)return reject("TRADE_SCHEMA");
  const seen=new Set(),trades=[];
  for(const v of d){
   if(!v||v.coin!==coin||!time(v.time)||!Number.isSafeInteger(v.tid)||v.tid<0||v.tid>=2**50||!positive(v.px)||!positive(v.sz)||typeof v.side!=="string"||!v.side||typeof v.hash!=="string"||!v.hash)return reject("TRADE_FIELD");
   const id=JSON.stringify([v.time,v.coin,v.tid]);if(seen.has(id))return reject("DUPLICATE_TRADE");seen.add(id);
   trades.push({id,exchangeTime:v.time,price:v.px,size:v.sz,sourceSide:v.side,transactionHash:v.hash});
  }
  return {status:"SCHEMA_PASS_ONLY",venue:"HYPERLIQUID",coin,kind:"TRADE_BATCH",trades,sequenceContinuityProven:false,aggressorSideVerified:false,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
 }
 return reject("UNSUPPORTED_CHANNEL");
}
