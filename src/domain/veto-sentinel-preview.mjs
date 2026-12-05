// Preview-only gate and current V71 observation descriptor.
// Not an archive receipt or evidence admitted to SRI/AI/HELIX.
export function sentinelPreviewEnabled(env){
 return env?.VITE_CHARTS_REVIEW==="true"&&env.VITE_VETO_COPILOT_REVIEW==="true"&&env.VITE_VETO_SENTINEL_REVIEW==="true";
}
export function currentLiquidityReference({symbol,quote,market,enabled,bookCurrent,liquidity,now}){
 const fail=()=>({state:"INSUFFICIENT_DATA",observedAt:null,archiveState:"NOT_PERSISTED",score:null,tradeAuthorized:false});
 if(enabled!==true||bookCurrent!==true||!market||market.venue!=="Hyperliquid"||market.kind!=="perp"||market.dex||market.coin!==symbol||market.base!==symbol||market.assetClass!=="crypto"||!["BTC","ETH","SOL"].includes(symbol)||market.quote!==quote||quote!=="USD"||!Number.isSafeInteger(now)||now<1e12)return fail();
 const q=liquidity;
 if(!q||q.state!=="OBSERVED"||q.reason!=="REPEATED_L2_SNAPSHOTS"||q.venue!=="HYPERLIQUID_L2"||q.snapshotCount!==3||q.bandBps!==50||q.exchangeWide!==false||q.historicalReplay!==false||q.tradingAuthorized!==false||!Number.isSafeInteger(q.observedFrom)||!Number.isSafeInteger(q.observedTo)||q.observedFrom>=q.observedTo||q.observedTo>now||now-q.observedFrom>15000||!Number.isFinite(q.spreadBps)||q.spreadBps<=0||q.spreadBps>=10000||![q.bidQuoteWithinBand,q.askQuoteWithinBand].every(v=>Number.isFinite(v)&&v>=0)||!Number.isFinite(q.bidQuoteWithinBand+q.askQuoteWithinBand)||q.bidQuoteWithinBand+q.askQuoteWithinBand<=0)return fail();
 return {state:"LOCAL_CURRENT_OBSERVATION",observedAt:q.observedTo,archiveState:"NOT_PERSISTED",score:null,tradeAuthorized:false};
}
