import type {
  VetoScanCandidate,
  VetoScanReason,
} from "./veto-opportunity-scanner.ts";

/**
 * Trader-facing language for the deterministic Opportunity Scanner.
 * NO forecasting, financial advice, simulated PNL, market calls or order routing.
 * Pure localization of a source-verified research verdict.
 */
export type VetoScanLanguage = "ru" | "en";
type Copy = {ru: string; en: string};
export type VetoScanExplanation = {
  state: VetoScanCandidate["state"];
  headline: string;
  reasons: string[];
  nextStep: string;
  caveat: string;
};

const reasonCopy: Record<VetoScanReason, Copy> = {
  UNVERIFIED_SOURCE: {
    ru: "Биржевой источник не подтверждён.",
    en: "The exchange data source is not verified.",
  },
  INVALID_MARKET_ID: {
    ru: "Невозможно однозначно определить инструмент и площадку.",
    en: "The instrument and trading venue cannot be identified reliably.",
  },
  REPLAY_NOT_LIVE: {
    ru: "Это историческое воспроизведение, а не текущий рынок.",
    en: "This is historical replay, not a current market observation.",
  },
  SOURCE_STALE: {
    ru: "Источник давно не обновлялся; актуальность котировок не подтверждена.",
    en: "The source is delayed; quote freshness is not verified.",
  },
  CANDLE_STALE: {
    ru: "Нет свежей подтверждённой закрытой свечи.",
    en: "A recent verified closed candle is unavailable.",
  },
  MISSING_HISTORY: {
    ru: "Недостаточно закрытых свечей для независимой проверки условий.",
    en: "There are not enough closed candles to validate the conditions.",
  },
  BAR_GAPS: {
    ru: "В истории свечей обнаружены пропуски или противоречия.",
    en: "The candle history contains gaps or conflicting observations.",
  },
  INVALID_METRIC: {
    ru: "Показатели или параметры проверки некорректны.",
    en: "The evidence metrics or scan settings are invalid.",
  },
  BREAKOUT_NOT_CONFIRMED: {
    ru: "Свеча не закрылась выше максимумов выбранного периода.",
    en: "The candle did not close above the lookback highs.",
  },
  BREAKDOWN_NOT_CONFIRMED: {
    ru: "Свеча не закрылась ниже минимумов выбранного периода.",
    en: "The candle did not close below the lookback lows.",
  },
  TREND_NOT_ALIGNED: {
    ru: "Направление цены не подтверждается соотношением EMA20 и EMA50.",
    en: "Price direction is not confirmed by EMA20 and EMA50.",
  },
  VOLUME_NOT_CONFIRMED: {
    ru: "Объём закрытой свечи ниже заданного порога.",
    en: "Closed-candle volume is below the required threshold.",
  },
  VOLATILITY_OUT_OF_RANGE: {
    ru: "Волатильность ATR выходит за выбранный диапазон риска.",
    en: "ATR volatility is outside the selected risk range.",
  },
};

const text = (copy: Copy, language: VetoScanLanguage): string => copy[language];

export function explainVetoOpportunity(
  candidate: VetoScanCandidate,
  language: VetoScanLanguage = "ru",
): VetoScanExplanation {
  const reasons = candidate.reasons.map(reason =>
    text(reasonCopy[reason], language));

  // Candidates have passed a narrow technical filter, NOT a profit test.
  // Do not present them as BUY/SELL orders or a recommendation to trade.
  if (candidate.state === "CANDIDATE" && candidate.direction !== null) {
    const long = candidate.direction === "LONG_RESEARCH";
    return {
      state: candidate.state,
      headline: text(long
        ? {ru:"Подтверждены условия восходящего сценария",en:"Upward scenario conditions confirmed"}
        : {ru:"Подтверждены условия нисходящего сценария",en:"Downward scenario conditions confirmed"},language),
      reasons: [],
      nextStep: text({
        ru: "Проверьте риск, точку отмены и независимые данные перед любым решением.",
        en: "Review risk, invalidation and independent evidence before making any decision.",
      },language),
      caveat: text({
        ru: "Исследовательский результат, не сигнал к сделке и не прогноз прибыли.",
        en: "Research observation, not a trade signal or profit forecast.",
      },language),
    };
  }
  if (candidate.state === "WAIT") {
    return {
      state: candidate.state,
      headline: text({ru:"Условия ещё не подтверждены",en:"Conditions are not confirmed"},language),
      reasons,
      nextStep: text({
        ru: "Дождитесь новой закрытой свечи или пересмотрите правила фильтра.",
        en: "Wait for the next closed candle or review the filter criteria.",
      },language),
      caveat: text({
        ru: "Отсутствие подтверждения означает WAIT, а не торговую рекомендацию.",
        en: "Unconfirmed conditions mean WAIT, not a trade recommendation.",
      },language),
    };
  }
  return {
    state: "UNAVAILABLE",
    headline: text({ru:"Недостаточно надёжных данных",en:"Reliable data are unavailable"},language),
    reasons,
    nextStep: text({
      ru: "Проверьте источник, инструмент и свежесть данных; не используйте этот сценарий для торговли.",
      en: "Check the source, instrument and data freshness; do not trade on this research result.",
    },language),
    caveat: text({
      ru: "Непроверенные или устаревшие данные не должны выдавать уверенный вывод.",
      en: "Missing or stale evidence must not produce a confident conclusion.",
    },language),
  };
}
