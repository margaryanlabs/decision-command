/**
 * V195: user-facing source semantics for the chart's headline price.
 * A book MID is indicative, not an execution quote. Closed bars may be
 * historical or stale. No calculation, market permission or polling changes.
 */
export type V195SourceState =
  | "ready" | "replay" | "stale" | "error" | "loading" | "insufficient";

export function v195QuoteSourceCaption(input: {
  state: V195SourceState;
  midAvailable: boolean;
  midEnabled: boolean;
  ru: boolean;
}): string {
  const {state,midAvailable,midEnabled,ru}=input;
  if(midAvailable && state==="ready") return ru?"Ориентир MID · Hyperliquid":"Indicative MID · Hyperliquid";
  switch(state){
    case "replay": return ru?"Исторический срез · не live":"Historical replay · not live";
    case "stale": return ru?"Устаревшие свечи · не live":"Stale bars · not live";
    case "error": return ru?"Источник недоступен · не live":"Source unavailable · not live";
    case "loading": return ru?"Проверка данных · не live":"Checking source · not live";
    case "insufficient": return ru?"Недостаточно данных · не live":"Insufficient data · not live";
    case "ready":
      return midEnabled
        ? (ru?"MID недоступен · закрытая свеча (не live)":"MID unavailable · closed bar (not live)")
        : (ru?"Закрытая свеча · не live":"Closed bar · not live");
  }
}
