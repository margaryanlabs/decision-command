import type { AutoChartInterval, AutoChartLevel, AutoChartResult } from "./auto-chart-analysis";

export type ChartIntent = "support" | "resistance" | "structure" | "risk" | "fibonacci" | "history" | "delta" | "watch" | "scenario" | "help";
export type ChartAssistantAction = "highlight_support" | "highlight_resistance" | "show_fibonacci" | "start_replay" | "show_delta" | "show_watch" | null;
export type ChartAnswer = {
  intent: ChartIntent;
  title: string;
  lines: string[];
  action: ChartAssistantAction;
  evidence: { symbol: string; interval: string; closedAt: number | null; status: string };
};

const match = (q: string, expressions: RegExp) => expressions.test(q);
const fmt = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value) ? "—" :
    new Intl.NumberFormat("en-US", { maximumFractionDigits: value < 10 ? 4 : value < 100 ? 3 : 2 }).format(value);

export function classifyChartQuestion(question: string): ChartIntent {
  const q = question.trim().toLowerCase();
  if (match(q, /(?:следи|отслеж|наблюд|watch|monitor|alert|уведом)/u)) return "watch";
  if (match(q, /(?:изменил|изменени|измени|разниц|сравн|delta|what changed|compare)/u)) return "delta";
  if (match(q, /(?:фиб|fibo|retracement|коррекци)/u)) return "fibonacci";
  if (match(q, /(?:истори|раньше|прошл|вчера|time machine|replay|past|histor)/u)) return "history";
  if (match(q, /(?:риск|отмен|опроверг|слом|против|ошиб|инвалид|слабост|risk|invalid|wrong|contradict)/u)) return "risk";
  if (match(q, /(?:сценар|вариант|что если|пробо|развити|scenario|breakout|what if)/u)) return "scenario";
  if (match(q, /(?:поддержк|support|снизу|ниже)/u)) return "support";
  if (match(q, /(?:сопротивлен|resistance|сверху|выше)/u)) return "resistance";
  if (match(q, /(?:тренд|структур|режим|направлен|ema|rsi|trend|structure|momentum)/u)) return "structure";
  return "help";
}

export function nearestConfirmedLevel(
  result: AutoChartResult,
  kind: "support" | "resistance",
): AutoChartLevel | null {
  const last = result.latestPrice;
  if (last == null) return null;
  const source = kind === "support" ? result.supports : result.resistances;
  const candidates = source.filter((level) =>
    Number.isFinite(level.price) && (kind === "support" ? level.price < last : level.price > last)
  );
  return candidates.sort((a, b) => Math.abs(a.price - last) - Math.abs(b.price - last))[0] ?? null;
}

export function answerChartQuestion(
  question: string,
  result: AutoChartResult,
  symbol: string,
  interval: AutoChartInterval,
  ru: boolean,
): ChartAnswer {
  const intent = classifyChartQuestion(question);
  const evidence = { symbol, interval, closedAt: result.lastCloseTime, status: result.status };
  const reply = (title: string, lines: string[], action: ChartAssistantAction = null): ChartAnswer =>
    ({ intent, title, lines, action, evidence });
  if (result.status !== "READY" || !result.rows.length) {
    return reply(
      ru ? "Нельзя подтвердить анализ" : "Analysis cannot be verified",
      [ru
        ? "Источник недостаточен или устарел. VETO не использует выдуманные уровни и не трактует устаревшие свечи как текущий рынок."
        : "The source is missing or stale. VETO will not invent levels or interpret stale bars as current evidence.",
      ru ? "Обновите источник или выберите исторический срез с проверенной последовательностью свечей."
        : "Refresh the source or select a validated historical window."],
    );
  }
  const support = nearestConfirmedLevel(result, "support");
  const resistance = nearestConfirmedLevel(result, "resistance");
  if (intent === "support" || intent === "resistance") {
    const level = intent === "support" ? support : resistance;
    if (!level) return reply(ru ? "Уровень не подтверждён" : "No confirmed level",
      [ru ? "На доступной истории нет подтверждённого уровня по эту сторону текущей цены." :
        "No confirmed level was found on that side of the current price."]);
    return reply(
      (intent === "support" ? (ru ? "Ближайшая поддержка: " : "Nearest support: ") :
        (ru ? "Ближайшее сопротивление: " : "Nearest resistance: ")) + fmt(level.price),
      [
        (ru ? "Подтверждённых экстремумов: " : "Confirmed pivots: ") + level.touches + ".",
        (ru ? "Первая наблюдаемая точка: " : "First observed pivot: ") + new Date(level.firstTime).toISOString(),
        (ru ? "Последняя наблюдаемая точка: " : "Last observed pivot: ") + new Date(level.lastTime).toISOString(),
        ru ? "Нажмите на выделенную линию для просмотра подтверждающих свечей. Это технический уровень, не торговая рекомендация." :
          "Select the highlighted line to inspect its source bars. A technical level is not trade advice.",
      ],
      intent === "support" ? "highlight_support" : "highlight_resistance",
    );
  }
  if (intent === "fibonacci") {
    return reply(ru ? "Fibonacci на наблюдаемом движении" : "Fibonacci from observed swing",
      [ru ? "Включаю слой Fibonacci. Линии рассчитываются от выбранного алгоритмом исторического движения." :
        "Enabling Fibonacci derived from the algorithm's observed swing.",
      ru ? "Уровни коррекции сами по себе не являются прогнозами или вероятностями." :
        "Retracement levels are not forecasts or probabilities."], "show_fibonacci");
  }
  if (intent === "watch") {
    return reply(ru ? "Наблюдение за условием" : "Watch a confirmation condition",
      [ru ? "Открываю Scenario Watch. Выбери подтверждённый уровень и одно или два закрытия подряд — наблюдение создаётся только после твоего нажатия." :
        "Opening Scenario Watch. Choose a confirmed level and one or two consecutive closed bars; a watch starts only when you click Create.",
       ru ? "Проверка работает при открытой странице и только по новым свечам после создания. Фоновых уведомлений нет." :
        "Checks run only while the page is open and for bars closing after creation; no background notifications."],
      "show_watch");
  }
  if (intent === "delta") {
    return reply(ru ? "Что изменилось на графике" : "What changed on the chart",
      [ru ? "Открываю Decision Delta: сравнение двух реконструированных состояний на основе закрытых свечей." :
        "Opening Decision Delta: two reconstructed point-in-time states based on closed bars.",
       ru ? "Это не сохранённый прогноз, не доказанная точность и не прогноз будущей доходности." :
        "This is not a saved forecast, verified accuracy or a prediction of future profit."],
      "show_delta");
  }
  if (intent === "history") {
    return reply(ru ? "История без будущих данных" : "Point-in-time analysis",
      [ru ? "Time Machine пересчитывает показатели и подтверждённые точки на выбранном срезе. Будущие свечи исключаются." :
        "Time Machine recomputes indicators and confirmed pivots on the selected window, excluding future bars.",
      ru ? "Это воспроизведение рынка, а не сохранённый серверный журнал прогнозов." :
        "This is a replay, not a server-signed prediction history."], "start_replay");
  }
  if (intent === "structure") {
    const direction = result.direction === "UP" ? (ru ? "восходящий уклон" : "upward bias") :
      result.direction === "DOWN" ? (ru ? "нисходящий уклон" : "downward bias") :
      (ru ? "неопределённость / диапазон" : "neutral / range");
    return reply(ru ? "Текущая структура" : "Current structure", [
      (ru ? "По закрытым свечам: " : "Based on closed bars: ") + direction + ".",
      "RSI 14: " + fmt(result.rsi14) + " · ATR 14: " + fmt(result.atr14) + ".",
      ru ? "Направление рассчитано на выбранном таймфрейме, а не подтверждено на всех периодах." :
        "This direction applies only to the selected timeframe, not every timeframe.",
    ]);
  }
  if (intent === "risk") {
    return reply(ru ? "Что способно опровергнуть вывод" : "What contradicts the thesis", [
      (ru ? "Текущая структура: " : "Observed structure: ") + String(result.direction ?? "RANGE") + ".",
      support ? (ru ? "Ближайшая нижняя граница: " : "Nearest lower boundary: ") + fmt(support.price) + "." :
        (ru ? "Подтверждённой поддержки ниже текущей цены нет." : "No confirmed support below price."),
      resistance ? (ru ? "Ближайшая верхняя граница: " : "Nearest upper boundary: ") + fmt(resistance.price) + "." :
        (ru ? "Подтверждённого сопротивления выше текущей цены нет." : "No confirmed resistance above price."),
      ru ? "Пробой уровня требует отдельного определения закрытия, горизонта и повторного подтверждения. Этот прототип не вычисляет вероятность исхода." :
        "A breakout needs a defined close, horizon and reconfirmation. No outcome probability is estimated.",
    ]);
  }
  if (intent === "scenario") {
    return reply(ru ? "Условные сценарии, не сигналы" : "Conditional scenarios, not trade signals", [
      resistance ? (ru ? "Выше " : "Above ") + fmt(resistance.price) +
        (ru ? ": проверить закрепление закрытой свечи и пересчитать структуру." :
          ": check a closed-bar confirmation and recompute structure.") :
        (ru ? "Сценарий пробоя вверх без подтверждённого сопротивления не сформирован." :
          "No upward breakout level is confirmed."),
      support ? (ru ? "Ниже " : "Below ") + fmt(support.price) +
        (ru ? ": проверить подтверждение нарушения поддержки." :
          ": check the confirmation of support loss.") :
        (ru ? "Сценарий пробоя вниз без подтверждённой поддержки не сформирован." :
          "No downward breakout level is confirmed."),
      ru ? "VETO не назначает проценты вероятности или TP/SL без отдельной валидации." :
        "VETO does not invent probabilities or TP/SL targets.",
    ]);
  }
  return reply(ru ? "Спросите VETO о графике" : "Ask VETO about this chart", [
    ru ? "Я могу показать поддержку, сопротивление, структуру, риски и условные сценарии, включить Fibonacci или открыть Time Machine." :
      "I can explain levels, structure, risks and conditional scenarios, enable Fibonacci or open Time Machine.",
    ru ? "Сейчас это проверяемый evidence-ассистент, не свободная языковая модель. Его ответы берутся из расчётного снимка графика." :
      "This is an evidence-grounded assistant, not a general language model. Responses come from the chart snapshot.",
  ]);
}
