/**
 * VETO CHART / source-bound explanation engine.
 * Shares the exact point-in-time readout shown on the chart; never consults
 * newer candles, client guesses, private decision state or an LLM.
 */
import type { ChartInterval, TechnicalReadout } from "./veto-auto-chart-analysis.ts";

export type VetoChartExplanation={
  answer:string;
  evidence:string[];
  mode:"CHART_RULES_ONLY";
};
const say=(ru:boolean,r:string,e:string)=>ru?r:e;
const price=(value:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:6}).format(value);
const stamp=(at:number)=>new Date(at).toISOString().replace("T"," ").slice(0,16)+" UTC";
const forbidden=/(\b(?:buy|sell|long|short|entry|take.?profit|stop.?loss|leverage|order|trade|signal)\b|\b(?:лонг|шорт|вход|купить|продать|сделк|тейк|стоп|плеч|сигнал))/i;

export function explainVetoChart(
  question:string, analysis:TechnicalReadout,
  context:{symbol:string;interval:ChartInterval},ru:boolean,
):VetoChartExplanation {
  const q=question.trim().slice(0,300).toLowerCase();
  const evidence=[
    context.symbol+"/"+context.interval,
    stamp(analysis.at),
    say(ru,"Проверенные закрытые свечи: ","Verified closed bars: ")+analysis.count,
  ];
  const header=say(ru,"По ","For ")+context.symbol+" · "+context.interval+" · "+stamp(analysis.at)+". ";
  const noTrade=say(ru,
    "Это описание прошлых закрытых свечей, а не рекомендация войти, LONG/SHORT, SL/TP или проверка Decision Engine.",
    "This describes past completed candles, not an entry, LONG/SHORT, SL/TP or Decision Engine approval.");
  const response=(body:string,details:string[]=[]):VetoChartExplanation=>({
    answer:header+body, evidence:[...evidence,...details],mode:"CHART_RULES_ONLY",
  });
  if (!q) return response(say(ru,"Выбери вопрос об индикаторах и уровнях.","Choose a question about indicators or levels."));
  if(forbidden.test(q))return response(say(ru,
    "Торговый допуск не рассчитывается этим модулем. Auto Chart не подключён к Regime, Multimodel или Trade Admission. ",
    "This module cannot issue trading approval. Auto Chart is not connected to Regime, Multimodel or Trade Admission. ")+noTrade);
  if(/rsi/i.test(q)&&/atr/i.test(q)){
    return response("RSI14 = "+(analysis.rsi14===null?"—":price(analysis.rsi14))+
      "; ATR14 = "+(analysis.atr14===null?"—":price(analysis.atr14))+". "+
      say(ru,"RSI измеряет баланс изменений цены; ATR — средний истинный диапазон в ценовых единицах. Ни один не подтверждает вход.",
        "RSI describes the balance of price changes; ATR measures average true range in price units. Neither authorizes an entry."),
      ["RSI_14_WILDER_FROM_CLOSED_BARS","ATR_14_FROM_CLOSED_BARS"]);
  }
  if(/(?:rsi|перекуп|перепрод|импульс)/i.test(q)){
    const r=analysis.rsi14;
    if(r===null)return response(say(ru,"Недостаточно свечей для RSI14.","Insufficient bars for RSI14."));
    const state=r>=70?say(ru,"выше 70 (зона перекупленности)","above 70 (overbought)"):
      r<=30?say(ru,"ниже 30 (зона перепроданности)","below 30 (oversold)"):
      say(ru,"между 30 и 70","between 30 and 70");
    return response("RSI14 = "+price(r)+", "+state+". "+say(ru,
      "Это измеритель недавнего соотношения повышений и понижений, а не вероятность разворота.",
      "It summarizes relative recent gains and losses, not a reversal probability."),
      ["RSI_14_WILDER_FROM_CLOSED_BARS"]);
  }
  if(/(?:fib|фиб|коррекц|retrac)/i.test(q)){
    const f=analysis.fibonacci;
    if(!f)return response(say(ru,"Не определён достаточный диапазон для Fibonacci.","There is no sufficient observed range for Fibonacci."));
    return response(say(ru,"Диапазон последних 55 свечей: ","Observed 55-bar range: ")+
      price(f.low)+"–"+price(f.high)+". "+
      say(ru,"Минимум ","Low ")+stamp(f.lowAt)+", "+say(ru,"максимум ","high ")+stamp(f.highAt)+". "+
      f.levels.map(l=>l.ratio+": "+price(l.price)).join("; ")+". "+
      say(ru,"Это арифметические уровни, не прогноз.","Arithmetic levels, not a forecast."),
      ["FIB_ANCHORED_TO_OBSERVED_55_BAR_EXTREMES"]);
  }
  if(/(?:поддерж|сопротив|уров|зон|level|support|resist|zone)/i.test(q)){
    if(!analysis.bands.length)return response(say(ru,
      "В выбранном окне нет зон минимум с двумя подтверждёнными локальными экстремумами.",
      "There are no zones backed by at least two confirmed local pivots in this window."));
    return response(analysis.bands.map(b=>
      say(ru,b.kind==="support"?"Поддержка ":"Сопротивление ",b.kind==="support"?"Support ":"Resistance ")+
      price(b.price)+" ("+price(b.lower)+"–"+price(b.upper)+"), "+
      say(ru,"касаний ","pivots ")+b.touches+
      " ["+b.proof.map(p=>stamp(p.at)).join("; ")+"]"
    ).join(". ")+". "+say(ru,
      "Каждый экстремум подтверждён двумя последующими закрытыми свечами.",
      "Each pivot is confirmed by two following completed candles."),
      ["PIVOTS_REQUIRE_2_CONFIRMATION_BARS","ZONES_REQUIRE_2_PIVOT_TOUCHES"]);
  }
  if(/(?:тренд|ema|скольз|trend|average|direction)/i.test(q)){
    const ema20=analysis.ema20.at(-1),ema50=analysis.ema50.at(-1);
    return response(say(ru,"EMA-структура: ","EMA structure: ")+
      (analysis.trend==="UP"?say(ru,"восходящая","upward"):analysis.trend==="DOWN"?say(ru,"нисходящая","downward"):say(ru,"неопределённая","inconclusive"))+
      ". EMA20 "+(ema20===null?"—":price(ema20))+", EMA50 "+(ema50===null?"—":price(ema50))+
      ", "+say(ru,"последнее закрытие ","last close ")+price(analysis.latest)+". "+
      say(ru,"Направление вычислено по EMA и цене; сигнал входа из этого не следует.",
        "Direction is derived from EMA and price; it does not imply an entry signal."),
      ["EMA_20_50_FROM_CLOSED_BARS"]);
  }
  if(/(?:atr|волат|размах|volatil|range)/i.test(q)){
    return response("ATR14 = "+(analysis.atr14===null?"—":price(analysis.atr14))+". "+
      say(ru,"Средний истинный диапазон последних периодов в ценовых единицах, не процент прибыли и не предсказание.",
      "Average true range in price units, not expected profit or a prediction."),
      ["ATR_14_FROM_CLOSED_BARS"]);
  }
  if(/(?:источ|доказ|провер|врем|history|source|proof|replay|histor|data)/i.test(q)){
    return response(say(ru,
      "Auto Chart берёт публичные OHLCV из Hyperliquid и исключает незакрытые свечи. Все уровни пересчитаны строго на выбранную дату; будущие свечи не используются. ",
      "Auto Chart uses public Hyperliquid OHLCV and excludes unfinished bars. Levels are recalculated as of the selected candle, without future bars. ")+noTrade,
      ["HYPERLIQUID_PUBLIC_CLOSED",...analysis.evidence]);
  }
  return response(say(ru,
    "Я могу объяснить тренд EMA, RSI, ATR, поддержку/сопротивление, Fibonacci и источник. Выбери конкретный вопрос — неподтверждённый прогноз я не построю.",
    "I can explain EMA trend, RSI, ATR, support/resistance, Fibonacci and the source. Ask a specific question; I won't invent a forecast."));
}
