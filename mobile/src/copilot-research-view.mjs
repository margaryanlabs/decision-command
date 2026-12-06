// Read-only projection of a separate, owner-scoped Binance.US Spot research receipt.
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
export function copilotResearchView({scope,mode,market,reference,epoch,authorized,now},validators){
 if(authorized!==true||!Number.isSafeInteger(epoch)||epoch!==market?.snapshotEpoch||!['FOLLOW','PIN'].includes(mode)||scope?.venue!=='hyperliquid'||scope.market_type!=='perp'||scope.quote!=='USD'||scope.replay!==false||!['BTC','ETH','SOL'].includes(scope.instrument)||scope.base!==scope.instrument||!stamp(scope.anchor_close_ms)||!stamp(now)||scope.anchor_close_ms>now)return null;
 const asset=scope.instrument+'USDT',snapshot=market.snapshots?.[asset],reply=snapshot?.reply;
 if(!snapshot||snapshot.archived!==false||!reference||snapshot.financialReference!==reference||!Array.isArray(reply?.evidence)||(reply.decision!==undefined&&reply.decision!=='WAIT')||(reply.grants_execution_authority!==undefined&&reply.grants_execution_authority!==false))return null;
 const validate=(key,...args)=>{try{return typeof validators?.[key]==='function'?validators[key](...args):null}catch{return null}};
 const facts=validate('financial',reference,asset,reply);
 if(!facts||facts.decision!=='WAIT'||facts.receiptId!==snapshot.evidenceId||facts.observedMs!==snapshot.observedMs||!stamp(facts.receivedMs)||facts.receivedMs>now||!stamp(facts.availableMs)||facts.availableMs>facts.receivedMs)return null;
 // PIN must not import later research into an earlier chart context.
 if(mode==='PIN'&&facts.receivedMs>scope.anchor_close_ms)return null;
 const unique=tool=>{const rows=reply.evidence.filter(e=>e?.tool===tool);return rows.length===1?rows[0].payload:null};
 const m=unique('market'),c=unique('challenge'),memory=unique('memory');
 if(!m)return null;
 const scenario=c?validate('scenario',c,m,asset):null;
 const book=scenario?validate('book',m,c,scenario,asset,now):null;
 const checkpoint=memory?validate('checkpoint',memory,m,asset):null;
 return {asset,reply,reference,book,checkpoint,observed:facts.observedMs,received:facts.receivedMs,risk:scenario?'NOT_EVALUATED':'UNAVAILABLE'};
}
