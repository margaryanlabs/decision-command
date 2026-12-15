import {
  type ChartCandleSource,
  chartSliceKey,
  type ChartContext,
  buildChartIntelligence,
  type ChartIntelligenceObject,
} from "./chart-intelligence.ts";
import { analyzeAutoChart } from "./auto-chart-analysis.ts";
import { analyzeChartStructure } from "./veto-charts-structure.ts";
import { NATIVE_FIXED_CHART_INTERVALS } from "./chart-native-intervals.ts";
import { analyzeSelectedRange, type RangeSelection } from "./veto-copilot-selected-range.ts";
import { isChartMarketCoin, type VetoMarket } from "./veto-market-catalog.ts";
import { closedSeries, confirmedObjects, objectSummary } from "./veto-chart-evidence.ts";
import { chartCommand } from "./veto-chart-command.ts";
import { calculateChartStudy, readChartStudies, type ChartStudy } from "./chart-studies.ts";
import type { ChartViewport } from "./chart-viewport.ts";
import type { Candle } from "../data/market/market-intelligence.ts";

export type ResearchSnapshot = Readonly<{
  schema: "veto.study/1";
  id: string;
  market: Pick<VetoMarket, "coin" | "venue" | "kind" | "base" | "quote">;
  interval: ChartContext["interval"];
  source: ChartCandleSource;
  cutoff: number;
  retrieved: number;
  rows: Candle[];
  point: number | null;
  range: RangeSelection | null;
  ids: string[];
  studies: ChartStudy[];
  viewport: ChartViewport;
}>;

export function marketAnalysis(
  rows: Candle[],
  symbol: string,
  interval: ResearchSnapshot["interval"],
  source: ChartCandleSource,
  asOf: number,
): ChartContext {
  const result = analyzeAutoChart(rows, interval, asOf);
  const structure = analyzeChartStructure(result);
  return {
    symbol,
    interval,
    asOf,
    result,
    structure,
    replaying: true,
    selectedObjectId: null,
    objects: buildChartIntelligence(result, structure, symbol, interval, asOf, source),
  };
}

// Snapshots never contain identity tokens, account IDs, future rows or a mutable
// reference to a live stream. Rebuild the evidence registry at the same cutoff.
export function captureStudy(
  c: ChartContext,
  source: ChartCandleSource,
  market: VetoMarket,
  retrieved: number,
  range: RangeSelection | null,
  ids: string[],
  studies: ChartStudy[],
  viewport: ChartViewport,
  point: number | null = null,
): ResearchSnapshot | null {
  const { coin, kind, venue, base, quote } = market;
  if (
    venue !== "Hyperliquid" ||
    source !== "Hyperliquid/candleSnapshot" ||
    !isChartMarketCoin(coin) ||
    coin !== c.symbol ||
    !base ||
    !quote ||
    !Number.isSafeInteger(retrieved) ||
    retrieved < c.asOf ||
    c.result.status !== "READY" ||
    c.result.rows.length > 2000 ||
    !closedSeries(c.result.rows, NATIVE_FIXED_CHART_INTERVALS[c.interval], c.asOf)
  )
    return null;
  const rows = c.result.rows.map(
    ({ openTime, closeTime, open, high, low, close, volume, trades }) => ({
      openTime,
      closeTime,
      open,
      high,
      low,
      close,
      volume,
      trades,
    }),
  );
  const frozen = marketAnalysis(rows, coin, c.interval, source, c.asOf);
  const id = chartSliceKey(frozen);
  if (frozen.result.status !== "READY" || chartSliceKey({ ...c, replaying: true }) !== id)
    return null;
  if (point !== null && !rows.some((b) => b.closeTime === point)) return null;
  const selection = range?.last ? { scope: id, first: range.first, last: range.last } : null;
  if (
    selection &&
    !analyzeSelectedRange(rows, selection, id, c.asOf, NATIVE_FIXED_CHART_INTERVALS[c.interval])
  )
    return null;
  const valid = new Set(
    [
      "highlight_key_levels",
      "highlight_support",
      "highlight_resistance",
      "draw_trendline",
      "draw_fibonacci",
      "highlight_structure_event",
    ].flatMap((k) =>
      confirmedObjects(
        frozen,
        source,
        k as NonNullable<ReturnType<typeof chartCommand>>["kind"],
      ).map((o) => o.id),
    ),
  );
  if (ids.some((mark) => !valid.has(mark))) return null;
  return {
    schema: "veto.study/1",
    id,
    market: { coin, venue, kind, base, quote },
    source,
    interval: c.interval,
    cutoff: c.asOf,
    retrieved,
    range: selection,
    point,
    rows,
    ids: [...ids],
    studies: readChartStudies(studies),
    viewport: { ...viewport },
  };
}
export function readStudy(s: ResearchSnapshot) {
  if (
    s.schema !== "veto.study/1" ||
    (s.point !== null && !s.rows.some((b) => b.closeTime === s.point)) ||
    s.source !== "Hyperliquid/candleSnapshot" ||
    s.market.venue !== "Hyperliquid" ||
    !Number.isSafeInteger(s.retrieved) ||
    s.retrieved < s.cutoff
  )
    return null;
  const c = marketAnalysis(s.rows, s.market.coin, s.interval, s.source, s.cutoff);
  if (
    c.result.status !== "READY" ||
    chartSliceKey(c) !== s.id ||
    !closedSeries(s.rows, NATIVE_FIXED_CHART_INTERVALS[s.interval], s.cutoff)
  )
    return null;
  return c;
}
export type ResearchMode = "ask" | "research" | "challenge";
export type Finding = {
  kind: "calculation" | "observation" | "limitation" | "explanation";
  text: string;
  values?: [string, string][];
  refs?: string[];
};
export function describeObject(o: ChartIntelligenceObject, ru: boolean): Finding {
  return {
    kind: "observation",
    text: objectSummary(o, ru),
    refs: [...o.evidenceRefs],
    values: o.anchors.map((a) => [utc(a.time), String(a.price)]),
  };
}
export function utc(stamp: number) {
  return new Date(stamp).toISOString().slice(0, 19).replace("T", " ") + " UTC";
}
export function studyAnswer(
  input: string,
  mode: ResearchMode,
  s: ResearchSnapshot | null,
  ru: boolean,
): Finding {
  const t = (en: string, rus: string) => (ru ? rus : en);
  const q = input.trim().toLowerCase().replace(/ё/g, "е");
  const limit = (text: string): Finding => ({ kind: "limitation", text });
  const question = chartCommand(input);
  if (q.length > 1600 || !q) return limit(t("Check your question.", "Проверьте вопрос."));
  if (/облигац|\bbonds?\b/.test(q) && /ставк|rates?/.test(q))
    return {
      kind: "explanation",
      text: t(
        "When market yields rise, a fixed-rate bond’s future cash flows are discounted more heavily. The price falls, other things equal. A longer duration usually means a larger response. Floating coupons and credit risk can change the result.",
        "При росте рыночной доходности будущие платежи облигации с фиксированным купоном дисконтируются сильнее. При прочих равных цена снижается. Чем больше дюрация, тем сильнее реакция. Плавающая ставка и кредитный риск меняют картину.",
      ),
    };
  if (/спот|\bspot\b/.test(q) && /бессроч|perp/.test(q))
    return {
      kind: "explanation",
      text: t(
        "Spot exchanges the underlying asset. A perpetual contract tracks its price without expiry. Funding, collateral requirements and liquidation risk affect the result. The two markets can trade at different prices.",
        "На споте покупают сам актив. Бессрочный контракт отслеживает цену без даты истечения. На результат влияют ставки финансирования, обеспечение и риск ликвидации. Котировки двух рынков могут различаться.",
      ),
    };
  const pct =
    /^(?:сколько (?:будет|составит) |what is )?(\d{1,8}(?:[.,]\d{1,6})?)\s*%\s*(?:от|of)\s*(\d{1,12}(?:[.,]\d{1,6})?)[?]?$/u.exec(
      q,
    );
  if (pct) {
    const rate = Number(pct[1]!.replace(",", ".")),
      base = Number(pct[2]!.replace(",", "."));
    return {
      kind: "calculation",
      text: base + " × " + rate + " / 100 ≈ " + Number(((base * rate) / 100).toPrecision(12)),
    };
  }
  if (!s)
    return limit(
      t(
        "Attach a chart from Terminal for market calculations. Company filings and current quotes require a verified source.",
        "Для расчётов прикрепите график из Терминала. Отчётность и текущие котировки требуют проверенного источника.",
      ),
    );
  const c = readStudy(s);
  if (!c)
    return limit(
      t("The snapshot no longer matches its evidence.", "Срез не совпадает с исходными данными."),
    );
  const step = NATIVE_FIXED_CHART_INTERVALS[s.interval];
  const last = s.rows.at(-1)!;
  if (question?.kind === "add_indicator") {
    const v = calculateChartStudy(s.rows, step, {
      id: question.study,
      period: question.period,
    })[0]?.at(-1);
    return v != null && Number.isFinite(v)
      ? {
          kind: "calculation",
          text:
            question.study.toUpperCase() +
            " " +
            question.period +
            " · " +
            Number(v.toPrecision(9)) +
            " · " +
            utc(last.closeTime),
        }
      : limit(t("Insufficient history.", "Недостаточно истории."));
  }
  if (question?.kind.startsWith("highlight_") || question?.kind.startsWith("draw_")) {
    const object = confirmedObjects(c, s.source, question.kind)[0];
    return object
      ? describeObject(object, ru)
      : limit(
          t(
            "No eligible confirmed object at this cutoff.",
            "На этом срезе нет подтверждённого объекта.",
          ),
        );
  }
  if (question?.kind === "inspect_candle" || /свеч|candle/.test(q)) {
    const b = s.rows.find((r) => r.closeTime === (s.point ?? s.range?.last)) ?? last;
    return {
      kind: "calculation",
      text: utc(b.closeTime),
      values: [
        ["OHLC", [b.open, b.high, b.low, b.close].join(" / ")],
        [t("Volume", "Объём"), String(b.volume)],
        [t("Body", "Тело"), String(+Math.abs(b.close - b.open).toPrecision(10))],
        [
          t("Upper wick", "Верхняя тень"),
          String(+(b.high - Math.max(b.open, b.close)).toPrecision(10)),
        ],
        [
          t("Lower wick", "Нижняя тень"),
          String(+(Math.min(b.open, b.close) - b.low).toPrecision(10)),
        ],
      ],
      refs: ["candle:" + c.symbol + ":" + c.interval + ":" + b.closeTime],
    };
  }
  if (
    /^(?:риски движения|challenge this move)[?.!]*$/.test(q) ||
    (mode === "challenge" &&
      /^(?:challenge my hypothesis|проверь мою гипотезу|analy[sz]e (?:the )?move|проанализируй движение)[?.!]*$/.test(
        q,
      ))
  ) {
    const up = s.rows.at(-20)?.open;
    if (!up) return limit(t("No comparison window.", "Нет интервала сравнения."));
    const against = confirmedObjects(
      c,
      s.source,
      last.close >= up ? "highlight_support" : "highlight_resistance",
    )[0];
    const observation = against ? describeObject(against, ru) : null;
    return {
      kind: "observation",
      text:
        t(
          "Over the last 20 closed bars, test continuation against a close beyond the opposite boundary. A pivot alone cannot confirm direction. ",
          "Для последних 20 свечей проверьте продолжение движения на случай закрытия за противоположной границей. Один экстремум не подтверждает направление. ",
        ) +
        (observation?.text ??
          t("No opposite zone was confirmed.", "Противоположная зона не подтверждена.")),
      ...(observation?.refs ? { refs: observation.refs } : {}),
    };
  }
  if (
    question?.kind === "analyze_range" ||
    /^(?:analy[sz]e (?:the |this )?(?:move|chart)|what changed|исследуй движение|что изменилось|проанализируй (?:график|движение)|почему|show volatility|покажи волатильность)[?.!]*$/.test(
      q,
    )
  ) {
    if (!s.range && question?.kind === "analyze_range")
      return limit(
        t("Select two closed candles in Terminal.", "Выберите две закрытые свечи в Терминале."),
      );
    const r = analyzeSelectedRange(
      s.rows,
      s.range ?? { scope: s.id, first: s.rows.at(-20)!.closeTime, last: last.closeTime },
      s.id,
      s.cutoff,
      step,
    );
    if (!r) return limit(t("No complete range.", "Неполный диапазон."));
    const values: [string, string][] = [
      [t("Open → close", "Открытие → закрытие"), r.open + " → " + r.close],
      [t("Low – high", "Минимум – максимум"), r.low + " – " + r.high],
      [t("Volume", "Объём"), r.volume.toLocaleString(ru ? "ru" : "en")],
      [t("Realized volatility", "Реализованная волатильность"), r.realizedPct.toFixed(3) + "%"],
    ];
    if (mode === "research")
      values.push(
        [
          t("Up / down / flat", "Рост / снижение / без изменений"),
          [r.up, r.down, r.flat].join(" / "),
        ],
        [
          t("Confirmed highs / lows", "Подтверждённые максимумы / минимумы"),
          r.confirmedHighs + " / " + r.confirmedLows,
        ],
      );
    return {
      kind: "calculation",
      text:
        r.count +
        " × " +
        s.interval +
        " · " +
        (r.changePct >= 0 ? "+" : "") +
        r.changePct.toFixed(2) +
        "% · " +
        t(
          "(close / open − 1) × 100. Prices alone do not explain the cause.",
          "(закрытие / открытие − 1) × 100. По ценам нельзя установить причину.",
        ),
      values,
      refs: [r.first, r.last].map((n) => "candle:" + c.symbol + ":" + c.interval + ":" + n),
    };
  }
  return limit(
    t(
      "This request needs a connected source or a supported calculation. Try “Analyze the chart” or “Show RSI”.",
      "Нужен подключённый источник или поддерживаемый расчёт. Попробуйте «Проанализируй график» или «Покажи RSI».",
    ),
  );
}
