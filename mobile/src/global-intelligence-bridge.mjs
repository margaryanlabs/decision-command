import {localComparisonDraft} from "./mobile-copilot-session.mjs";
import {spotHandoff,sourceFreshness} from "./eye-mobile.mjs";
export function copilotReceipt(scope,market){
 const draft=localComparisonDraft(scope,false);
 if(!draft)return null;
 const snapshot=market?.snapshots?.[draft.symbol],reference=snapshot?.financialReference;
 if(!snapshot||snapshot.archived||reference?.context?.instrument?.id!=="spot:binance_us:"+draft.symbol||reference?.research?.receiptId!==snapshot.evidenceId||reference?.authorizesTrade!==false||reference?.sourceVerification!=="SERVER_REPORTED")return null;
 return reference;
}
export function eyeComparisonDraft(report,load,symbol,ru,now=Date.now()){
 const target=spotHandoff(symbol);
 if(!target||report?.source!=="Hyperliquid"||!Number.isSafeInteger(now)||!Number.isSafeInteger(report.observedAt)||report.observedAt<1e12||report.observedAt>now||!["recent","partial"].includes(sourceFreshness(report,load,now)))return null;
 const rows=report.markets?.filter(row=>row.symbol===symbol);
 if(rows?.length!==1||rows[0].priceObservedAt!==report.observedAt)return null;
 const at=new Date(report.observedAt).toISOString();
 return {symbol:target,eyeReference:{symbol,source:"Hyperliquid",observedAt:report.observedAt,freshness:sourceFreshness(report,load,now)},question:ru?`Исследуй ${target} на Binance.US Spot (1h). В VETO EYE наблюдался ${symbol} Hyperliquid Perp, срез ${at}. Это отдельный рынок и часы наблюдения. Не считай данные EYE переданными или независимо проверенными; не выводи причинность или торговый сигнал.`:`Research ${target} on Binance.US Spot (1h). VETO EYE observed ${symbol} Hyperliquid Perp at ${at}. This is a separate market and observation clock. Do not treat EYE data as supplied or independently verified; do not infer causality or a trade signal.`};
}
export function sessionDraft(draft,epoch,id){
 if(!draft||typeof draft.symbol!=="string"||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(draft.symbol)||typeof draft.question!=="string"||!draft.question.trim()||draft.question.length>1600||typeof id!=="string"||!id||id.length>128||!Number.isSafeInteger(epoch)||epoch<0)return null;
 return {id,symbol:draft.symbol,question:draft.question,epoch};
}
export function visibleSessionDraft(seed,epoch){return Number.isSafeInteger(epoch)&&epoch>=0&&seed&&seed.epoch===epoch?seed:null}

// Extended research currently has no validated mobile chart receipt. Its Ask
// action is an explicit independent draft, never a FOLLOW/PIN evidence handoff.
export function extendedResearchDraft(reference,ru=false){
 if(reference?.mode!=="extended"||reference.venue!=="Hyperliquid"||reference.kind!=="perp"||reference.quote!=="USD"||!["BTC","ETH","SOL"].includes(reference.coin)||reference.base!==reference.coin||!["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d","3d","1w","1M"].includes(reference.interval))return null;
 const symbol=reference.coin+"USDT";
 return {symbol,question:ru?`Исследуй ${symbol} на Binance.US Spot (1h). Я выбрал ${reference.coin} Hyperliquid Perp (${reference.interval}) в расширенном графике. Это только указание инструмента и интервала: свечи и доказательства этого графика не переданы. Не считай рынки или интервалы эквивалентными и не утверждай, что проверены данные выбранного графика.`:`Research ${symbol} on Binance.US Spot (1h). I selected ${reference.coin} Hyperliquid Perp (${reference.interval}) in extended research. This is only an instrument and interval reference: no candles or evidence from that chart are supplied. Do not treat markets or intervals as equivalent or claim to have verified the selected chart.`};
}
