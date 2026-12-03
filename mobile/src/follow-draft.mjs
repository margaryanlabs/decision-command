import {currentChartReference} from './chart-reference-freshness.mjs';
import {pointReference} from './point-ask.mjs';
// An unapplied FOLLOW handoff is a local reference, never server evidence.
function referenceKey(chart,pointOnly,now){
 const c=currentChartReference(chart,now);
 if(!c||c.kind!=='perp'||c.quote!=='USD'||c.base!==c.coin||!['BTC','ETH','SOL'].includes(c.coin))return null;
 const point=pointOnly?pointReference(c,now):null;
 if(pointOnly&&!point)return null;
 return JSON.stringify([c.venue,c.kind,c.coin,c.interval,c.close,point]);
}
export function bindFollowDraft(seed,chart,pointOnly=false,now=Date.now()){
 const key=referenceKey(chart,pointOnly,now);
 if(!seed||!key||seed.symbol!==chart.coin+'USDT')return null;
 return {...seed,followBinding:{key,pointOnly}};
}
export function admittedFollowDraft(seed,chart,mode,now=Date.now()){
 if(!seed)return null;
 if(!Object.hasOwn(seed,'followBinding'))return seed; // PIN and independent explicit drafts
 const binding=seed.followBinding;
 if(mode!=='FOLLOW'||!binding||typeof binding.pointOnly!=='boolean'||typeof binding.key!=='string')return null;
 const key=referenceKey(chart,binding.pointOnly,now);
 return key&&key===binding.key&&seed.symbol===chart.coin+'USDT'?seed:null;
}
