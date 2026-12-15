import type { WorkspaceInterval } from "./chart-workspace.ts";
import { NATIVE_FIXED_CHART_INTERVALS } from "./chart-native-intervals.ts";

export type OverlayKind =
  | "highlight_support"
  | "highlight_resistance"
  | "highlight_key_levels"
  | "draw_trendline"
  | "draw_fibonacci"
  | "highlight_structure_event";
export type ChartCommand =
  | {
      kind:
        | OverlayKind
        | "hide_ai_objects"
        | "undo_chart_action"
        | "focus_range"
        | "inspect_candle"
        | "analyze_range"
        | "hide_indicators";
    }
  | {
      kind: "add_indicator" | "remove_indicator";
      study: "ema" | "sma" | "rsi" | "macd";
      period: number;
    }
  | { kind: "set_chart_profile"; mode: "clean" | "intelligence" | "forensic" }
  | { kind: "set_timeframe"; interval: WorkspaceInterval }
  | { kind: "set_instrument" | "set_chart_layout"; asset: "BTC" | "ETH" };

// A closed grammar, independent of providers. Match the entire request.
// Never extract a command from quoted text, conditions or multiple instructions.
export function chartCommand(input: string): ChartCommand | null {
  if (!input || input.length > 220 || /\d\s*M(?:[.!?\s]|$)/.test(input)) return null;
  let q = input
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ")
    .replace(/^(?:could you|can you|would you|можешь|можете) /, "")
    .replace(/^(?:please|пожалуйста|теперь|а теперь|now),? /, "")
    .replace(/,? (?:please|пожалуйста)$/, "");
  if (
    /^(undo(?: (?:the )?last (?:action|change))?|отмени(?: последнее действие)?|верни предыдущий вид)$/.test(
      q,
    )
  )
    return { kind: "undo_chart_action" };
  if (
    /^(hide|remove|clear|убери|спрячь|скрой|очисти) (?:all |все )?(?:(?:your|ai|veto ai) (?:drawings|objects|layer|annotations)|(?:свои|твои) (?:рисунки|объекты)|(?:рисунки|объекты|слой) (?:ai|ии|veto ai))$/.test(
      q,
    )
  )
    return { kind: "hide_ai_objects" };
  if (/^(?:hide|скрой|спрячь) (?:all |все )?(?:indicators|индикаторы)$/.test(q))
    return { kind: "hide_indicators" };
  if (
    /^(?:zoom (?:in )?(?:to |on )?(?:the )?(?:selection|selected range)|приблизь (?:выбранн(?:ый диапазон|ую область)|выделение))$/.test(
      q,
    )
  )
    return { kind: "focus_range" };
  if (
    /^(?:explain|inspect|объясни|разбери) (?:this |the |эту |выбранную |selected )?(?:candle|свечу)$/.test(
      q,
    )
  )
    return { kind: "inspect_candle" };
  if (
    /^(?:analy[sz]e|explain|проанализируй|объясни|разбери) (?:the )?(?:selected |выбранный |выделенный )?(?:range|диапазон)$/.test(
      q,
    )
  )
    return { kind: "analyze_range" };
  const tf = q.match(
    /^(?:switch|change|set|переключи|перейди|покажи)(?: (?:the )?(?:timeframe|таймфрейм|график|chart))? (?:to |на )?(\d{1,2})\s*(h|hours?|ч|часа|часов|m|min|мин|d|д)$/,
  );
  if (tf) {
    const interval = tf[1] + (/^(h|ч)/.test(tf[2]!) ? "h" : /^(d|д)/.test(tf[2]!) ? "d" : "m");
    return interval !== "6h" && Object.hasOwn(NATIVE_FIXED_CHART_INTERVALS, interval)
      ? { kind: "set_timeframe", interval: interval as WorkspaceInterval }
      : null;
  }
  const asset = q.match(
    /^(?:open|открой) (?:a )?(?:(second|второй) (?:chart|график) (?:of |for )?)?(btc|bitcoin|биткоин|eth|ethereum|эфир|эфириум)(?: (next to|alongside|рядом с) (btc|bitcoin|биткоин(?:ом)?))?$/,
  );
  if (asset)
    return {
      kind: asset[1] || asset[3] ? "set_chart_layout" : "set_instrument",
      asset: /^(eth|э)/.test(asset[2]!) ? "ETH" : "BTC",
    };
  const profile = q.match(
    /^(?:enable|switch to|turn on|включи) (?:режим )?(price|structure|research|цены|структуры|исследования)(?: mode)?$/,
  );
  if (profile)
    return {
      kind: "set_chart_profile",
      mode: /^(price|ц)/.test(profile[1]!)
        ? "clean"
        : /^(structure|с)/.test(profile[1]!)
          ? "intelligence"
          : "forensic",
    };
  const indicator = q.match(
    /^(add|show|plot|remove|добавь|удали|убери|покажи|нанеси) (?:an? |the |индикатор )?(ema|sma|rsi|macd)(?:[ (]?(\d{1,3})\)?)?(?: на график| on (?:the )?chart)?$/,
  );
  if (indicator) {
    const study = indicator[2] as "ema" | "sma" | "rsi" | "macd";
    const period = indicator[3]
      ? Number(indicator[3])
      : { ema: 21, sma: 20, rsi: 14, macd: 9 }[study];
    return period >= 2 && period <= 240
      ? {
          kind: /^(remove|удали|убери)$/.test(indicator[1]!) ? "remove_indicator" : "add_indicator",
          study,
          period,
        }
      : null;
  }
  const verb =
    /^(?:show|highlight|draw|mark|plot|display|add|покажи(?:те)?|выдели(?:те)?|отметь|нарисуй(?:те)?|отобрази|нанеси|добавь) /;
  if (!verb.test(q) && !/^а? ?(?:сопротивление|поддержку|resistance|support)$/.test(q)) return null;
  q = q
    .replace(verb, "")
    .replace(/^(?:мне|me) /, "")
    .replace(/^(?:the|a) /, "")
    .replace(
      / (?:прямо |непосредственно |directly |right )?(?:на (?:моем |этом )?графике|на график|on (?:the |my |this )?chart)$/,
      "",
    )
    .replace(
      /^(?:ближайш(?:ую|ее|ий|ие)|nearest|closest|confirmed|подтвержденн(?:ую|ое|ый|ые)) /,
      "",
    );
  if (
    /^(?:support(?: (?:zones?|levels?))?|поддержку|(?:уровни|уровень|зону|зоны) поддержки)$/.test(q)
  )
    return { kind: "highlight_support" };
  if (
    /^(?:resistance(?: (?:zones?|levels?))?|сопротивление|(?:уровни|уровень|зону|зоны) сопротивления)$/.test(
      q,
    )
  )
    return { kind: "highlight_resistance" };
  if (
    /^(?:(?:key|strong|major) levels|(?:сильные|ключевые) уровни|support and resistance|поддержку и сопротивление)$/.test(
      q,
    )
  )
    return { kind: "highlight_key_levels" };
  if (/^(?:trend ?line|трендовую линию|линию тренда)$/.test(q)) return { kind: "draw_trendline" };
  if (/^(?:fibonacci(?: retracement)?|фибоначчи|сетку фибоначчи)$/.test(q))
    return { kind: "draw_fibonacci" };
  if (/^(?:latest |last |последний )?bos$/.test(q)) return { kind: "highlight_structure_event" };
  return null;
}
