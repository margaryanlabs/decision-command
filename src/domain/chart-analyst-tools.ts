import { answerChartQuestion, classifyChartQuestion } from "./veto-charts-assistant.ts";
import { advanceScenarioWatch, createScenarioWatch, isScenarioWatch } from "./veto-charts-scenario-watch.ts";
import type { Candle } from "../data/market/market-intelligence.ts";
import { canEvaluateLocalChartWatch } from "./veto-charts-watch-center.ts";
import { computeDecisionDelta } from "./veto-charts-decision-delta.ts";
import { buildChartScenarios, challengeChartScenario, scenarioChallengeLabel } from "./chart-scenarios.ts";
import {chartCandleSourceForSymbol} from "./chart-venue-capabilities.ts";
import {
  chartContextKey,
  legacyLevelRef,
  type ChartContext,
  type ChartIntelligenceObject,
  type ChartUIAction,
} from "./chart-intelligence.ts";

export const CHART_TOOL_NAMES = [
  "get_market_slice",
  "get_structure",
  "get_object_evidence",
  "compare_states",
  "find_bos",
  "get_scenarios",
  "open_replay",
  "highlight_object",
  "set_layer",
  "compare_timeframes",
] as const;
export type ChartToolName = (typeof CHART_TOOL_NAMES)[number];
export type ChartToolRequest = {
  name: ChartToolName;
  objectId?: string;
  barsBack?: number;
  time?: number;
};
/**
 * Runtime boundary for untrusted future LLM tool calls.
 * TypeScript types are erased: the server must validate the exact JSON shape
 * before anything reaches our market analysis functions.
 */
export function parseChartToolRequest(value: unknown): ChartToolRequest | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const name = input["name"];
  if (typeof name !== "string" || !CHART_TOOL_NAMES.some((supported) => supported === name))
    return null;
  // Explicitly narrow after the runtime allowlist; .some() is not a TS type guard.
  const toolName = name as ChartToolName;
  const keys = Object.keys(input);
  const exact = (...extra: string[]) => keys.every((key) => key === "name" || extra.includes(key));
  if (name === "get_object_evidence" || name === "highlight_object") {
    if (
      !exact("objectId") ||
      (input["objectId"] !== undefined &&
        (typeof input["objectId"] !== "string" ||
          !input["objectId"] ||
          input["objectId"].length > 200))
    )
      return null;
    return input["objectId"] === undefined
      ? { name: toolName }
      : { name: toolName, objectId: input["objectId"] as string };
  }
  if (name === "compare_states") {
    if (
      !exact("barsBack") ||
      (input["barsBack"] !== undefined &&
        (typeof input["barsBack"] !== "number" ||
          !Number.isInteger(input["barsBack"]) ||
          input["barsBack"] < 1 ||
          input["barsBack"] > 60))
    )
      return null;
    return input["barsBack"] === undefined
      ? { name: toolName }
      : { name: toolName, barsBack: input["barsBack"] as number };
  }
  if (name === "open_replay") {
    if (
      !exact("time") ||
      (input["time"] !== undefined &&
        (typeof input["time"] !== "number" ||
          !Number.isSafeInteger(input["time"]) ||
          input["time"] <= 0))
    )
      return null;
    return input["time"] === undefined
      ? { name: toolName }
      : { name: toolName, time: input["time"] as number };
  }
  return exact() ? { name: name as ChartToolName } : null;
}

export type ChartToolResult = {
  status: "OK" | "UNAVAILABLE";
  data: unknown;
  evidenceIds: string[];
};
export function runChartTool(request: ChartToolRequest, context: ChartContext): ChartToolResult {
  // Do not rely exclusively on callers to apply the runtime JSON guard.
  const safe = parseChartToolRequest(request);
  if (!safe) return { status: "UNAVAILABLE", data: "INVALID_TOOL_REQUEST", evidenceIds: [] };
  if (context.result.status !== "READY")
    return { status: "UNAVAILABLE", data: context.result.status, evidenceIds: [] };
  const expectedSource=chartCandleSourceForSymbol(context.symbol);
  if(context.objects.some(o=>o.source!==expectedSource ||
     o.symbol!==context.symbol || o.interval!==context.interval))
    return {status:"UNAVAILABLE",data:"MIXED_SOURCE_EVIDENCE",evidenceIds:[]};
  const selected = context.objects.find(
    (o) => o.id === (safe.objectId ?? context.selectedObjectId),
  );
  switch (safe.name) {
    case "get_market_slice":
      return {
        status: "OK",
        data: {
          symbol: context.symbol,
          interval: context.interval,
          asOf: context.asOf,
          priceType: "LAST_CLOSED_CANDLE",
          price: context.result.latestPrice,
          bars: context.result.rows.length,
          source: expectedSource,
          reconstructed: context.replaying,
          visibleWindow: context.visibleWindow ?? null,
          analysisScope: context.replaying ? "POINT_IN_TIME_PREFIX" : "FULL_CLOSED_SLICE",
          activeScenarioId: context.activeScenarioId ?? null,
        },
        evidenceIds: [],
      };
    case "get_structure":
      return {
        status: "OK",
        data: context.structure,
        evidenceIds: context.objects.map((o) => o.id),
      };
    case "get_object_evidence":
      return selected
        ? { status: "OK", data: selected, evidenceIds: [selected.id] }
        : { status: "UNAVAILABLE", data: "OBJECT_NOT_AVAILABLE_IN_SLICE", evidenceIds: [] };
    case "compare_states": {
      const delta = computeDecisionDelta(
        context.result.rows,
        context.interval,
        context.asOf,
        safe.barsBack ?? 24,
      );
      return {
        status: delta.status === "READY" ? "OK" : "UNAVAILABLE",
        data: delta,
        evidenceIds: [],
      };
    }
    case "find_bos": {
      // A shift *candidate* is a different kind of evidence from a BOS.
      const confirmedBos = context.objects.filter(
        (o) => o.kind === "structure_event" && o.label.startsWith("BOS_"),
      );
      return {
        status: confirmedBos.length ? "OK" : "UNAVAILABLE",
        data: confirmedBos.length ? confirmedBos : "NO_CONFIRMED_BOS_IN_SLICE",
        evidenceIds: confirmedBos.map((o) => o.id),
      };
    }
    case "get_scenarios": {
      const scenarios = buildChartScenarios(context);
      return {
        status: "OK",
        data: scenarios,
        // Cite only the zones actually used in these conditional hypotheses.
        evidenceIds: [
          ...new Set(
            scenarios.map((s) => s.evidenceObjectId).filter((id): id is string => id !== null),
          ),
        ],
      };
    }
    case "open_replay":
      if (safe.time != null && !context.result.rows.some((c) => c.closeTime === safe.time))
        return { status: "UNAVAILABLE", data: "REPLAY_TIME_NOT_IN_SLICE", evidenceIds: [] };
      return {
        status: "OK",
        data: safe.time ?? context.result.rows.map((c) => c.closeTime),
        evidenceIds: [],
      };
    case "highlight_object":
      return selected
        ? { status: "OK", data: selected.id, evidenceIds: [selected.id] }
        : { status: "UNAVAILABLE", data: "OBJECT_UNAVAILABLE", evidenceIds: [] };
    case "set_layer":
      return {
        status: "OK",
        data: ["levels", "ema", "fibonacci", "pivots", "trendlines", "structure"],
        evidenceIds: [],
      };
    case "compare_timeframes":
      return { status: "UNAVAILABLE", data: "SECOND_VERIFIED_TIMEFRAME_REQUIRED", evidenceIds: [] };
  }
}

export function describeChartObject(object: ChartIntelligenceObject, ru: boolean) {
  const f = (n: number) =>
    new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 4 }).format(n);
  const anchors = object.anchors.map(
    (a, i) =>
      `${String.fromCharCode(65 + i)}: ${f(a.price)} · ${new Date(a.time).toISOString()} · #${a.index}`,
  );
  const conclusion =
    object.kind === "trendline"
      ? ru
        ? "Линия через два подтверждённых swing. Продолжение геометрическое."
        : "Line through two confirmed swings. Its extension is geometric."
      : object.kind.endsWith("zone")
        ? ru
          ? "Техническая зона из точных участников кластера подтверждённых экстремумов."
          : "Technical zone from the exact members of a confirmed pivot cluster."
        : object.kind === "fibonacci"
          ? ru
            ? "Коррекция измерена между двумя подтверждёнными разнонаправленными swing."
            : "Retracement measured between two confirmed alternating swings."
          : object.kind === "structure_event"
            ? object.state === "CANDIDATE"
              ? ru
                ? "Обнаружено закрытие за подтверждённым swing против предыдущего направления. SHIFT? — только кандидат на смену структуры, не подтверждённый разворот."
                : "Close observed beyond a confirmed swing against prior direction. SHIFT? is a structure-change candidate, not a confirmed reversal."
              : ru
                ? "BOS: наблюдаемое закрытие за ранее подтверждённым swing. Это не прогноз продолжения."
                : "BOS: an observed close beyond a previously confirmed swing, not a continuation forecast."
            : ru
              ? "Локальный экстремум подтверждён тремя закрытыми свечами справа."
              : "A local pivot confirmed by three closed right-hand bars.";
  const invalidation =
    object.kind === "trendline"
      ? ru
        ? "Два последовательных закрытия за линией с допуском 0,12 ATR. ATR фиксируется при подтверждении второй опоры."
        : "Two consecutive closes beyond the line plus 0.12 ATR, frozen at confirmation of the second anchor."
      : object.kind.endsWith("zone")
        ? ru
          ? "Кластер пересчитывается на новом срезе. Исчезновение не доказывает пробой; для фиксированной границы используйте Scenario Watch."
          : "Cluster is recomputed at each slice. Disappearance does not prove a breach; Scenario Watch freezes a boundary."
        : object.kind === "fibonacci"
          ? ru
            ? "Новая пара опор применяется только после подтверждения. Линии Fibonacci не являются ценовыми целями."
            : "Reanchored only after confirmation. Fibonacci lines are not price targets."
          : ru
            ? "Наблюдаемое событие сохраняет исторический смысл; оно не подтверждает будущий разворот или прибыль."
            : "An observed event is historical evidence, not proof of a future reversal or profit.";
  return {
    conclusion,
    anchors,
    invalidation,
    limitation: ru
      ? "OHLCV описывает сделки в свече. Это не биржевой стакан, ликвидность или вероятность успеха."
      : "OHLCV describes candle trades, not order-book liquidity or outcome probability.",
  };
}
export type EvidenceReply = {
  conclusion: string;
  evidence: string[];
  limitations: string;
  evidenceIds: string[];
  action: ChartUIAction | null;
  contextKey: string;
  tool: ChartToolName;
  snapshot: { symbol: string; interval: string; asOf: number; status: string };
};

/** Account and market identity are deliberately independent of candle revisions. */
export function pinnedLevelScope(context:Pick<ChartContext,"symbol"|"interval"|"replaying">,owner:string):string{
 return JSON.stringify([owner,context.symbol,context.interval,context.replaying,chartCandleSourceForSymbol(context.symbol)]);
}
export const selectedLevelQuestion = (ru: boolean) =>
  ru ? "Пробит ли закреплённый уровень?" : "Has the pinned level been broken?";

export function isSelectedLevelBreakoutQuestion(question: string) {
  return /(?:проверь|подтвердился ли|есть ли)\s+пробо[йя]\s+(?:(?:этого|выбранного|закреплённого|закрепленного)\s+)?уровня|пробит ли (?:(?:этот|выбранный|закреплённый|закрепленный) )?уровень|уровень (?:уже )?пробит/iu.test(question) ||
    /\b(?:has (?:the (?:selected|pinned)|this) level been broken|did price break (?:the (?:selected|pinned)|this) level|check (?:the )?breakout (?:of|at) (?:the (?:selected|pinned)|this) level)\b/iu.test(question);
}

const candleValues = (bar: Candle) =>
  [bar.openTime, bar.closeTime, bar.open, bar.high, bar.low, bar.close, bar.volume, bar.trades].join("|");

export function pinChartLevel(context: ChartContext) {
  const { lastCloseTime, rows, status, supports, resistances } = context.result;
  const origin = rows.at(-1);
  if (context.replaying || status !== "READY" || !origin || origin.closeTime !== lastCloseTime ||
    context.asOf !== lastCloseTime + 1 || context.asOf > 8.64e15) return null;
  const selected = context.objects.filter(object => object.id === context.selectedObjectId);
  const object = selected[0];
  const source = chartCandleSourceForSymbol(context.symbol);
  if (selected.length !== 1 || !object ||
    (object.kind !== "support_zone" && object.kind !== "resistance_zone") ||
    (object.state !== "ACTIVE" && object.state !== "CONFIRMED") ||
    object.symbol !== context.symbol || object.interval !== context.interval ||
    object.source !== source || object.asOf !== context.asOf ||
    !Number.isSafeInteger(object.confirmedAt) || object.confirmedAt > lastCloseTime ||
    !object.anchors.length || object.anchors.some(anchor =>
      !Number.isSafeInteger(anchor.time) || !Number.isSafeInteger(anchor.confirmedAt) ||
      anchor.time > anchor.confirmedAt || anchor.confirmedAt > object.confirmedAt)) return null;
  const candidates = object.kind === "support_zone" ? supports : resistances;
  const matching = candidates.filter(level => level.price === object.price && legacyLevelRef(level) === object.legacyRef);
  if (matching.length !== 1 || !matching[0]) return null;
  const watch = createScenarioWatch({
    id: object.id, symbol: context.symbol, interval: context.interval, level: matching[0],
    confirmationBars: 2, createdAt: context.asOf, anchorCloseTime: lastCloseTime,
  });
  return watch && { watch, source, originValues: candleValues(origin) };
}

export type PinnedChartLevel = NonNullable<ReturnType<typeof pinChartLevel>>;

type PinnedReconstruction = {ok:false;reason:"SCOPE"|"INVALID"|"ORIGIN"|"GAP"} |
  {ok:true;watch:PinnedChartLevel["watch"];observed:PinnedChartLevel["watch"];closed:readonly Candle[]};

/** Replay the original, unadvanced hypothesis against the supplied snapshot.
 * Never use the previously displayed conclusion as evidence. */
function reconstructPinnedLevel(context:ChartContext,pinned:PinnedChartLevel|null):PinnedReconstruction{
  if(context.replaying||context.result.status!=="READY"||!pinned||
    pinned.watch.symbol!==context.symbol||pinned.watch.interval!==context.interval||
    pinned.source!==chartCandleSourceForSymbol(context.symbol)||
    (context.selectedObjectId!==null&&context.selectedObjectId!==pinned.watch.id))
    return {ok:false,reason:"SCOPE"};
  const {watch}=pinned;
  if(!isScenarioWatch(watch)||watch.status!=="WATCHING"||watch.confirmationBars!==2||
    watch.lastEvaluatedAt!==watch.anchorCloseTime||watch.consecutiveCloses!==0)
    return {ok:false,reason:"INVALID"};
  const {lastCloseTime,rows}=context.result;
  const origin=rows.filter(row=>row.closeTime===watch.anchorCloseTime);
  if(lastCloseTime===null||context.asOf!==lastCloseTime+1||context.asOf>8.64e15||
    lastCloseTime<watch.anchorCloseTime||origin.length!==1||!origin[0]||
    candleValues(origin[0])!==pinned.originValues)
    return {ok:false,reason:"ORIGIN"};
  const closed=rows.filter(row=>row.closeTime<context.asOf);
  const observed=advanceScenarioWatch(watch,closed);
  if(observed.status==="DATA_GAP"||
    (observed.status==="WATCHING"&&observed.lastEvaluatedAt!==lastCloseTime))
    return {ok:false,reason:"GAP"};
  return {ok:true,watch,observed,closed};
}

/** Session-only Observer projection. A stale READY snapshot cannot report a
 * current confirmation. The terminal timestamp describes condition history,
 * not a guarantee that the breakout still holds or a trading instruction. */
export function reviewPinnedChartLevel(context:ChartContext,pinned:PinnedChartLevel|null,now:number){
  const unavailable=(state:"UNAVAILABLE"|"STALE")=>({state,observedAt:null,lastEvaluatedAt:null,
    confirmedAt:null,confirmingBars:[] as readonly number[],persisted:false as const,authorizesTrade:false as const});
  if(!pinned||context.replaying||context.result.status!=="READY")return unavailable("UNAVAILABLE");
  if(!canEvaluateLocalChartWatch(context.result,context.interval,now))return unavailable("STALE");
  const reviewed=reconstructPinnedLevel(context,pinned);
  if(!reviewed.ok)return unavailable("UNAVAILABLE");
  const {observed}=reviewed;
  return {state:observed.status==="CONFIRMED"?"CONFIRMED" as const:observed.consecutiveCloses===1?"ONE_CLOSE" as const:"WAITING" as const,
    observedAt:context.asOf,lastEvaluatedAt:observed.lastEvaluatedAt,confirmedAt:observed.confirmedAt,
    confirmingBars:Object.freeze([...observed.confirmingBars]),persisted:false as const,authorizesTrade:false as const};
}

export type PinnedEvidenceReceipt = Readonly<{
  identity:string;cutoff:number;state:"WAITING"|"ONE_CLOSE"|"CONFIRMED";
  confirmedAt:number|null;bars:readonly Readonly<{time:number;values:string}>[];
}>;
export type PinnedEvidenceChange = "FIRST_CHECK"|"UNCHANGED"|"EXTENDED"|"STATE_CHANGED"|"REVISED"|"CLOCK_REGRESSION"|"UNAVAILABLE"|"RECOVERED"|"DIFFERENT_HYPOTHESIS";

/** Exact session receipt, bounded to evaluated candles. No persisted verdict,
 * hash authentication or inference about prices after the terminal condition. */
export function capturePinnedEvidence(context:ChartContext,pinned:PinnedChartLevel|null,now:number,owner:string):PinnedEvidenceReceipt|null{
  if(!pinned||!canEvaluateLocalChartWatch(context.result,context.interval,now))return null;
  const r=reconstructPinnedLevel(context,pinned);
  if(!r.ok)return null;
  const bars=r.closed.filter(row=>row.closeTime>=r.watch.anchorCloseTime&&row.closeTime<=r.observed.lastEvaluatedAt);
  if(!bars.length||bars.length>2048)return null;
  const span=bars[1]?bars[1].closeTime-bars[0]!.closeTime:null;
  if(bars[0]!.closeTime!==r.watch.anchorCloseTime||bars.at(-1)?.closeTime!==r.observed.lastEvaluatedAt||
    bars.some((bar,i)=>i>0&&bar.closeTime-bars[i-1]!.closeTime!==span))return null;
  return Object.freeze({identity:JSON.stringify([pinnedLevelScope(context,owner),r.watch.id,r.watch.levelKind,r.watch.threshold,r.watch.createdAt,r.watch.confirmationBars,pinned.originValues]),
    cutoff:context.asOf,state:r.observed.status==="CONFIRMED"?"CONFIRMED":r.observed.consecutiveCloses===1?"ONE_CLOSE":"WAITING",
    confirmedAt:r.observed.confirmedAt,bars:Object.freeze(bars.map(bar=>Object.freeze({time:bar.closeTime,values:candleValues(bar)})))});
}
export function comparePinnedEvidence(previous:PinnedEvidenceReceipt|null,current:PinnedEvidenceReceipt|null,wasUnavailable=false):PinnedEvidenceChange{
  if(!current)return "UNAVAILABLE";
  if(!previous)return "FIRST_CHECK";
  if(previous.identity!==current.identity)return "DIFFERENT_HYPOTHESIS";
  if(current.cutoff<previous.cutoff)return "CLOCK_REGRESSION";
  const byTime=new Map(current.bars.map(bar=>[bar.time,bar.values]));
  if(previous.bars.some(bar=>byTime.get(bar.time)!==bar.values))return "REVISED";
  if(previous.state!==current.state||previous.confirmedAt!==current.confirmedAt)return "STATE_CHANGED";
  if(wasUnavailable)return "RECOVERED";
  return current.bars.length>previous.bars.length?"EXTENDED":"UNCHANGED";
}

function selectedLevelBreakout(context: ChartContext, ru: boolean, pinned: PinnedChartLevel | null, now?:number) {
  const unavailable = (conclusion: string) => ({ conclusion, evidence: [], evidenceIds: [] });
  if (context.replaying)
    return unavailable(ru ? "Закрепление уровня доступно на текущем графике." : "Pinning a level is available on the live chart.");
  if(now!==undefined&&pinned&&!canEvaluateLocalChartWatch(context.result,context.interval,now))
    return unavailable(ru?"Срез графика устарел или недоступен. Обновите закрытые свечи.":"The chart snapshot is stale or unavailable. Refresh closed candles.");
  const reviewed=reconstructPinnedLevel(context,pinned);
  if(!reviewed.ok){
    switch(reviewed.reason){
      case "INVALID":return unavailable(ru?"Исходное наблюдение недействительно.":"The original observation is invalid.");
      case "ORIGIN":return unavailable(ru?"Свеча, на которой закреплён уровень, недоступна или изменена.":"The candle at which the level was pinned is missing or has been revised.");
      case "GAP":return unavailable(ru?"В данных после закрепления есть пропуск или расхождение.":"The candles after pinning contain a gap or conflicting data.");
      default:return unavailable(ru?"Закрепите выбранную зону поддержки или сопротивления в Ask VETO.":"Pin the selected support or resistance zone in Ask VETO.");
    }
  }
  const {watch,observed,closed}=reviewed;
  const evidence = [
    (ru ? "Закреплённый порог" : "Pinned threshold") + " · " +
      (watch.levelKind === "resistance" ? ">" : "<") + " " + watch.threshold,
    (ru ? "Закреплён по закрытию" : "Pinned at candle close") + " · " +
      new Date(watch.anchorCloseTime + 1).toISOString(),
  ];
  const timestamps = observed.confirmingBars.length > 0 ? observed.confirmingBars :
    observed.lastEvaluatedAt > watch.anchorCloseTime ? [observed.lastEvaluatedAt] : [];
  for (const time of timestamps) {
    const candle = closed.find(row => row.closeTime === time);
    if (!candle) return unavailable(ru ? "Свеча для проверки недоступна." : "A required candle is missing.");
    evidence.push(new Date(time + 1).toISOString() + " · " + candle.close);
  }
  const conclusion = observed.status === "CONFIRMED"
    ? (ru ? "Два закрытия подряд за закреплённым уровнем." : "Two consecutive closes beyond the pinned level.")
    : observed.consecutiveCloses === 1
      ? (ru ? "Одно закрытие за уровнем. Для подтверждения нужно ещё одно." : "One close beyond the level. A second close is needed.")
      : (ru ? "После закрепления двух закрытий за уровнем пока нет." : "The pinned level is still awaiting two closes beyond it.");
  const linked = context.objects.some(object => object.id === watch.id && object.price === watch.threshold &&
    object.symbol === watch.symbol && object.interval === watch.interval && object.source === chartCandleSourceForSymbol(context.symbol) &&
    object.asOf === context.asOf);
  return { conclusion, evidence, evidenceIds: linked ? [watch.id] : [] };
}

/** Honest deterministic fallback. No provider calls and no LLM impersonation. */
export function askChartEvidence(
  question: string,
  context: ChartContext,
  ru: boolean,
  pinnedLevel: PinnedChartLevel | null = null,
  observedAt?:number,
): EvidenceReply {
  const intent = classifyChartQuestion(question);
  const contextKey = chartContextKey(context);
  const base = {
    contextKey,
    snapshot: {
      symbol: context.symbol,
      interval: context.interval,
      asOf: context.asOf,
      status: context.result.status,
    },
    action: null,
    evidenceIds: [] as string[],
    tool: "get_market_slice" as ChartToolName,
    limitations: ru
      ? "Evidence Assistant: ограниченный режим правил, LLM не подключена."
      : "Evidence Assistant: limited rule-based mode; no LLM connected.",
  };
  if (context.result.status !== "READY")
    return {
      ...base,
      conclusion: ru ? "Анализ нельзя подтвердить." : "Analysis cannot be verified.",
      evidence: [context.result.status],
    };
  if (isSelectedLevelBreakoutQuestion(question)) {
    return {
      ...base,
      ...selectedLevelBreakout(context, ru, pinnedLevel, observedAt),
      tool: "get_object_evidence",
      limitations: ru ? "Проверяются закрытия после закрепления, на этом рынке и таймфрейме. Сохранённые сценарии доступны в Decision Cockpit."
        : "Checks closes after pinning on this market and timeframe. Saved scenarios are available in Decision Cockpit.",
    };
  }
  const selected = context.objects.find((o) => o.id === context.selectedObjectId);
  if (/видим.*окн|visible.*window|на экране|on screen/iu.test(question))
    return {
      ...base,
      conclusion: ru
        ? "Видимое окно и расчётный срез различаются."
        : "Visible window and analysis slice have separate scopes.",
      evidence: context.visibleWindow
        ? [
            `${context.visibleWindow.bars} ${ru ? "видимых закрытых свечей" : "visible closed bars"}`,
            `${context.visibleWindow.firstCloseTime == null ? "—" : new Date(context.visibleWindow.firstCloseTime).toISOString()} — ${context.visibleWindow.lastCloseTime == null ? "—" : new Date(context.visibleWindow.lastCloseTime).toISOString()}`,
            context.replaying ? "POINT_IN_TIME_PREFIX" : "FULL_CLOSED_SLICE",
          ]
        : [ru ? "Видимое окно недоступно." : "Visible window unavailable."],
    };
  if (/последн.*час|last hour|past hour/iu.test(question)) {
    const minutes = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 }[context.interval];
    if (minutes > 60)
      return {
        ...base,
        tool: "compare_states",
        conclusion: ru
          ? "Таймфрейм не позволяет проверить изменение за час."
          : "This timeframe cannot resolve a one-hour change.",
        evidence: [
          ru
            ? "Выберите 1h, 15m или 5m. Минутные данные не загружены."
            : "Choose 1h, 15m or 5m. Finer candles are not loaded.",
        ],
      };
    const delta = computeDecisionDelta(
      context.result.rows,
      context.interval,
      context.asOf,
      60 / minutes,
    );
    const value = (number: number | null) => (number == null ? "—" : number.toFixed(2));
    return {
      ...base,
      tool: "compare_states",
      conclusion:
        delta.status === "READY"
          ? ru
            ? "Сравнение закрытых свечей за один час."
            : "One-hour closed-candle comparison."
          : ru
            ? "Недостаточно данных для часового сравнения."
            : "Insufficient data for a one-hour comparison.",
      evidence:
        delta.status === "READY"
          ? [
              `${ru ? "Изменение close" : "Close change"}: ${value(delta.change.pricePct)}%`,
              `RSI: ${value(delta.change.rsiPoints)} ${ru ? "пунктов" : "points"}; ATR: ${value(delta.change.atrPct)}%`,
            ]
          : [
              ru
                ? "Недостаточно непрерывных закрытых свечей."
                : "Insufficient contiguous closed candles.",
            ],
    };
  }
  if (
    intent === "scenario" ||
    intent === "watch" ||
    /подтвержден.*рост|подтверждени.*рост|confirm.*(?:growth|rise)|отмен.*сценар|invalidat.*scenario/iu.test(
      question,
    )
  ) {
    const scenarios = buildChartScenarios(context).filter((s) => s.state === "CONDITIONAL");
    const active = scenarios.find((s) => s.id === context.activeScenarioId);
    const alternatives = /alternative|альтернатив/iu.test(question);
    const growth = /подтвержден.*рост|подтверждени.*рост|confirm.*(?:growth|rise)/iu.test(question);
    const relevant = alternatives
      ? scenarios.filter((s) => s.id !== active?.id)
      : growth
        ? scenarios.filter((s) => s.direction === "ABOVE")
        : active
          ? [active]
          : scenarios;
    const reviewed=relevant.map(s=>({s,challenge:challengeChartScenario(context,s)}));
    return {
      ...base,
      tool: "get_scenarios",
      conclusion: reviewed.some(r=>r.challenge.state!=="UNAVAILABLE")
        ? ru
          ? "Проверяемые условия сценария, без вероятностей."
          : "Verifiable scenario conditions; no probabilities."
        : ru
          ? "Подтверждённых границ недостаточно."
          : "Confirmed boundaries are unavailable.",
      evidence: reviewed.flatMap(({s,challenge}) => {
        const side = s.direction === "ABOVE" ? ">" : "<";
        const opposite = s.direction === "ABOVE" ? "<" : ">";
        const condition = `${ru ? "Активация: два будущих закрытия" : "Activation: two future closes"} ${side} ${s.trigger}; ${ru ? "инвалидация: закрытие" : "invalidation: close"} ${opposite} ${s.invalidation ?? (ru ? "недоступна" : "unavailable")}; 12 ${context.interval} ${ru ? "свечей" : "bars"}.`;
        const notes=challenge.issues.map(issue=>(ru?"Проверка гипотезы: ":"Scenario challenge: ")+scenarioChallengeLabel(issue,ru));
        return challenge.state==="UNAVAILABLE"?notes:[condition,...notes];
      }),
      evidenceIds: [
        ...new Set(
          reviewed.filter(r=>r.challenge.state!=="UNAVAILABLE").map(r=>r.s)
            .flatMap((s) => [s.evidenceObjectId, s.opposingEvidenceObjectId])
            .filter((id): id is string => id != null),
        ),
      ],
    };
  }
  const asksAboutShift = /(?:shift\??|choch|смен.*структур|сдвиг.*структур)/iu.test(question);
  const candidate = asksAboutShift
    ? selected?.kind === "structure_event"
      ? selected
      : context.objects
          .filter((o) => o.kind === "structure_event" && o.state === "CANDIDATE")
          .sort((a, b) => b.confirmedAt - a.confirmedAt)[0]
    : intent === "trendline"
      ? selected?.kind === "trendline"
        ? selected
        : context.objects.find((o) => o.kind === "trendline")
      : intent === "break"
        ? context.objects
            .filter((o) => o.kind === "structure_event" && o.label.startsWith("BOS_"))
            .sort((a, b) => b.confirmedAt - a.confirmedAt)[0]
        : intent === "support" || intent === "resistance"
          ? context.objects
              .filter((o) => o.kind === intent + "_zone")
              .sort(
                (a, b) =>
                  Math.abs(a.price - context.result.latestPrice!) -
                  Math.abs(b.price - context.result.latestPrice!),
              )[0]
          : /почему|why|опор|evidence|объясн|опроверг|инвалид|отмен|наруш|invalidate|invalidation/iu.test(
                question,
              )
            ? selected
            : undefined;
  if (candidate) {
    runChartTool({ name: "get_object_evidence", objectId: candidate.id }, context);
    const description = describeChartObject(candidate, ru);
    return {
      ...base,
      tool: "get_object_evidence",
      conclusion: description.conclusion,
      evidence: [...description.anchors, description.invalidation],
      limitations: base.limitations + " " + description.limitation,
      evidenceIds: [candidate.id],
      action: { type: "highlight", objectId: candidate.id, contextKey },
    };
  }
  if (intent === "break" && !candidate)
    return {
      ...base,
      tool: "find_bos",
      conclusion: ru
        ? "В этом проверенном срезе нет подтверждённого BOS."
        : "No confirmed BOS is available in this verified slice.",
      evidence: [
        ru
          ? "Кандидат SHIFT? не является подтверждённым BOS."
          : "A SHIFT? candidate is not a confirmed BOS.",
      ],
    };
  if (/таймфрейм|timeframe|multi.?time/iu.test(question))
    return {
      ...base,
      tool: "compare_timeframes",
      conclusion: ru
        ? "Второй проверенный таймфрейм не загружен."
        : "A second verified timeframe is not loaded.",
      evidence: ["SECOND_VERIFIED_TIMEFRAME_REQUIRED"],
    };
  const old = answerChartQuestion(
    question,
    context.result,
    context.symbol,
    context.interval,
    ru,
    context.structure,
  );
  const action: ChartUIAction | null =
    intent === "fibonacci"
      ? { type: "layers", layer: "fibonacci", enabled: true, contextKey }
      : intent === "history"
        ? {
            type: "replay",
            time: context.result.rows[Math.max(59, context.result.rows.length - 25)]!.closeTime,
            contextKey,
          }
        : null;
  const tool: ChartToolName =
    intent === "delta"
      ? "compare_states"
      : intent === "break"
        ? "find_bos"
        : intent === "history"
          ? "open_replay"
          : intent === "fibonacci"
            ? "set_layer"
            : "get_structure";
  const output = runChartTool({ name: tool }, context);
  return {
    ...base,
    tool,
    conclusion: old.title,
    evidence: old.lines,
    evidenceIds: output.evidenceIds.slice(0, 4),
    action,
  };
}
