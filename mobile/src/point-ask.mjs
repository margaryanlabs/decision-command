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
 const check=pointCheckQuestion(p.kind,ru);
 if(!check)return null;
 const question=comparison.question+detail+' '+check;
 return question.length<=1600?{symbol:comparison.symbol,question}:null;
}

// Only the existing registered object kinds are supported; labels are presentation, not evidence.
const pointLabels=Object.freeze({support_zone:['Support zone','Зона поддержки'],resistance_zone:['Resistance zone','Зона сопротивления'],trendline:['Trendline','Трендовая линия'],swing:['Swing','Свинг'],structure_event:['Structure event','Событие структуры'],fibonacci:['Fibonacci','Фибоначчи']});
const pointStates=Object.freeze({ACTIVE:['Active','Активен'],BROKEN:['Broken','Пробит'],CONFIRMED:['Registry confirmed','Подтверждён реестром'],CANDIDATE:['Candidate','Кандидат']});
export function pointPresentation(point,ru=false){
 if(!point||!Object.hasOwn(pointLabels,point.kind)||!Object.hasOwn(pointStates,point.state)||!Number.isFinite(point.price)||point.price<=0||!stamp(point.confirmedAt)||!stamp(point.cutoff)||point.confirmedAt>=point.cutoff)return null;
 return {label:pointLabels[point.kind][ru?1:0],state:pointStates[point.state][ru?1:0],price:new Intl.NumberFormat(ru?'ru':'en',{maximumSignificantDigits:10}).format(point.price),confirmed:new Date(point.confirmedAt).toISOString(),cutoff:new Date(point.cutoff).toISOString()};
}
export function pointCheckQuestion(kind,ru=false){
 const checks={support_zone:['What closed-bar tests and invalidation criteria would distinguish a support zone from a failed level?','Какие проверки закрытых свечей и критерии отмены отличают зону поддержки от пробитого уровня?'],resistance_zone:['What closed-bar tests and invalidation criteria would distinguish resistance from a breakout?','Какие проверки закрытых свечей и критерии отмены отличают сопротивление от пробоя?'],trendline:['Which anchors, touches and closed-bar break criteria are needed to test this trendline?','Какие опорные точки, касания и критерии пробоя закрытой свечой нужны для проверки трендовой линии?'],swing:['Which neighboring closed bars and confirmation delay are needed to test this swing?','Какие соседние закрытые свечи и задержка подтверждения нужны для проверки свинга?'],structure_event:['Which preceding swing sequence and closed-bar break rules are needed to test this structure event?','Какие предыдущие свинги и правила пробоя закрытой свечой нужны для проверки события структуры?'],fibonacci:['Which original anchors, ratio and calculation are needed to reproduce this Fibonacci level?','Какие исходные опорные точки, коэффициент и расчёт нужны для воспроизведения уровня Фибоначчи?']};
 return Object.hasOwn(checks,kind)?checks[kind][ru?1:0]:null;
}
