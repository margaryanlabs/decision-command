// Bounded local reference only; never authorize an exact-object server query.
const kinds=new Set(['support_zone','resistance_zone','trendline','swing','structure_event','fibonacci']);
const states=new Set(['ACTIVE','BROKEN','CONFIRMED','CANDIDATE']);
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
export function pointReference(chart,now=Date.now()){
 const p=chart?.point;
 if(!chart||chart.state!=='READY'||chart.venue!=='Hyperliquid'||chart.kind!=='perp'||chart.quote!=='USD'||!['BTC','ETH','SOL'].includes(chart.coin)||chart.base!==chart.coin||!stamp(chart.close)||chart.close>=now||!p||p.id!==chart.selected||typeof p.id!=='string'||!p.id||p.id.length>200||!kinds.has(p.kind)||!states.has(p.state)||p.source!=='Hyperliquid/candleSnapshot'||p.symbol!==chart.coin||p.interval!==chart.interval||p.asOf!==chart.close+1||!stamp(p.confirmedAt)||p.confirmedAt>chart.close||!Number.isFinite(p.price)||p.price<=0)return null;
 return Object.freeze({id:p.id,kind:p.kind,state:p.state,price:p.price,confirmedAt:p.confirmedAt,cutoff:p.asOf,instrument:chart.coin,timeframe:chart.interval});
}
export function pointDraft(chart,comparison,ru,now=Date.now()){
 const p=pointReference(chart,now);
 if(!p||comparison?.symbol!==p.instrument+'USDT'||typeof comparison.question!=='string')return null;
 const detail=ru?` Выбранный объект графика (локальная ссылка, не доказательство): ${p.kind}, состояние ${p.state}, цена ${p.price}, время подтверждения в реестре ${new Date(p.confirmedAt).toISOString()}. Объясни, какие отдельные данные нужны для проверки этого объекта; не подтверждай его по спотовому рынку.`:` Selected chart object (local reference, not evidence): ${p.kind}, state ${p.state}, price ${p.price}, registry confirmation time ${new Date(p.confirmedAt).toISOString()}. Explain what separate data would be required to test this object; do not validate it using the spot market.`;
 const question=comparison.question+detail;
 return question.length<=1600?{symbol:comparison.symbol,question}:null;
}
