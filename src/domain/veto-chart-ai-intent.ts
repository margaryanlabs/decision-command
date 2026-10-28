import { AUTO_CHART_SYMBOLS } from "./veto-auto-chart-analysis.ts";

/** A follow-up may reuse the user's still-current Chart evidence only when
 * it is about technical candle research, not unrelated Core or world status.
 */
const chartTerms=/\b(?:ema|rsi|atr|fibonacci|fib|trend|candle|candles|chart|support|resistance|volume|pivot|indicator|indicators|source|sources|history|replay)\b|(?:фибоначчи|фиб|тренд|свеч|график|индикатор|уровн|поддержк|сопротивлен|волатильност|объ[её]м|источн|истори)/i;

export function isChartEvidenceQuestion(question:string,selectedSymbol:string):boolean{
 const q=question.trim().slice(0,300);
 if(!chartTerms.test(q)||!AUTO_CHART_SYMBOLS.some(s=>s===selectedSymbol))return false;
 const upper=q.toUpperCase();
 // Asking for a different asset is a new source request, not a follow-up on
 // the selected asset's historical analysis. Never transplant BTC bars to ETH.
 for(const symbol of AUTO_CHART_SYMBOLS){
  if(symbol===selectedSymbol)continue;
  const token=new RegExp("(^|[^A-Z0-9])"+symbol+"([^A-Z0-9]|$)");
  if(token.test(upper))return false;
 }
 return true;
}
