// Mobile UI adapter for the existing COP-002 session controller. No network authority.
import {createChartContextSession} from "./shared/veto-copilot-context-session.mjs";
import {copilotTarget} from "./copilot-context.mjs";
export {createChartContextSession};
const intervals=new Set(["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d","1w","1M"]);
export function mobileCopilotScope(chart,now=Date.now()){
 if(!chart||chart.state!=="READY"||!copilotTarget(chart)||!intervals.has(chart.interval)||!Number.isSafeInteger(chart.close)||chart.close<1e12||chart.close+1>now||chart.close+1>4102444800000)return null;
 return {venue:"hyperliquid",market_type:"perp",instrument:chart.coin,base:chart.base,quote:chart.quote,timeframe:chart.interval,anchor_close_ms:chart.close+1,replay:false,intent:"REFERENCE"};
}
export function localComparisonDraft(scope,ru){
 if(!scope||scope.replay!==false||scope.venue!=="hyperliquid"||scope.market_type!=="perp"||scope.quote!=="USD"||!["BTC","ETH","SOL"].includes(scope.instrument)||scope.base!==scope.instrument||!intervals.has(scope.timeframe)||scope.intent!=="REFERENCE"||!Number.isSafeInteger(scope.anchor_close_ms)||scope.anchor_close_ms<1e12||scope.anchor_close_ms>4102444800000)return null;
 const symbol=scope.base+"USDT",anchor=new Date(scope.anchor_close_ms).toISOString();
 return {symbol,question:ru?`Исследуй ${symbol} на Binance.US Spot (1h). Отдельный контекст графика: ${scope.instrument} Hyperliquid Perp (${scope.timeframe}), срез ${anchor}. Не считай источники или интервалы эквивалентными. Не утверждай, что проверены данные Hyperliquid.`:`Research ${symbol} on Binance.US Spot (1h). Separate chart context: ${scope.instrument} Hyperliquid Perp (${scope.timeframe}), cutoff ${anchor}. Do not treat sources or intervals as equivalent or claim Hyperliquid data was verified.`};
}
