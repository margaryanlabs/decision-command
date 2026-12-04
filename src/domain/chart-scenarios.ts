import { chartSliceKey, type ChartContext } from "./chart-intelligence.ts";
import {chartCandleSourceForSymbol} from "./chart-venue-capabilities.ts";

export type ChartScenario = {
  id: string;
  category: "PRIMARY" | "ALTERNATIVE" | "UNCERTAIN";
  direction: "ABOVE" | "BELOW" | null;
  trigger: number | null;
  confirmation: "TWO_FUTURE_CONSECUTIVE_CLOSES" | "UNAVAILABLE";
  invalidation: number | null;
  horizonBars: 12;
  createdAt: number;
  source: "RECONSTRUCTED_CANDLE_SLICE";
  algorithmVersion: "veto-conditional-scenarios/10.1";
  state: "CONDITIONAL" | "ABSTAIN";
  evidenceObjectId: string | null;
  /** Confirmed opposite zone used for invalidation, never independent trade proof. */
  opposingEvidenceObjectId: string | null;
  contextKey: string;
  historicalOutcome: null;
};

/** These are regenerated hypotheses, not previously issued forecasts or orders. */
export function buildChartScenarios(context: ChartContext): ChartScenario[] {
  const base = {
    horizonBars: 12 as const,
    createdAt: context.asOf,
    source: "RECONSTRUCTED_CANDLE_SLICE" as const,
    algorithmVersion: "veto-conditional-scenarios/10.1" as const,
    contextKey: chartSliceKey(context),
    historicalOutcome: null,
  };
  const uncertain: ChartScenario = {
    ...base,
    id: base.contextKey + ":uncertain",
    category: "UNCERTAIN",
    direction: null,
    trigger: null,
    confirmation: "UNAVAILABLE",
    invalidation: null,
    state: "ABSTAIN",
    evidenceObjectId: null,
    opposingEvidenceObjectId: null,
  };
  if (context.result.status !== "READY") return [uncertain];
  const expectedSource=chartCandleSourceForSymbol(context.symbol);
  // A Binance candle may not inherit Hyperliquid evidence or vice versa.
  // Mixed-source object registries fail closed, not silently filtered.
  if(context.objects.some(o => o.source!==expectedSource ||
     o.symbol!==context.symbol || o.interval!==context.interval))
    return [uncertain];
  const candleTimes = new Set(context.result.rows.map((bar) => bar.closeTime));
  // A caller cannot make a future-confirmed or foreign registry entry available
  // just by supplying a READY result. Scenario provenance is checked here too.
  const eligible = context.objects.filter(
    (o) =>
      o.symbol === context.symbol &&
      o.interval === context.interval &&
      o.source === expectedSource &&
      (o.state === "ACTIVE" || o.state === "CONFIRMED") &&
      Number.isFinite(o.price) &&
      o.price > 0 &&
      Number.isFinite(o.confirmedAt) &&
      o.confirmedAt <= context.asOf &&
      o.anchors.length > 0 &&
      o.anchors.every(
        (a) =>
          candleTimes.has(a.time) &&
          candleTimes.has(a.confirmedAt) &&
          a.confirmedAt <= context.asOf,
      ) &&
      o.candleRefs.every((time) => candleTimes.has(time)),
  );
  const up = context.result.direction !== "DOWN";
  const sides = up ? ["resistance_zone", "support_zone"] : ["support_zone", "resistance_zone"];
  const scenarios = sides.flatMap((kind, i) => {
    const object = eligible
      .filter((o) => o.kind === kind)
      .sort(
        (a, b) =>
          Math.abs(a.price - context.result.latestPrice!) -
          Math.abs(b.price - context.result.latestPrice!),
      )[0];
    const opposing = eligible
      .filter((o) => o.kind === (kind === "support_zone" ? "resistance_zone" : "support_zone"))
      .filter(
        (o) =>
          object != null &&
          (kind === "resistance_zone" ? o.price < object.price : o.price > object.price),
      )
      .sort(
        (a, b) =>
          Math.abs(a.price - context.result.latestPrice!) -
          Math.abs(b.price - context.result.latestPrice!),
      )[0];
    return object
      ? [
          {
            ...base,
            id: object.id + ":scenario:" + context.asOf,
            category:
              i === 0 && context.result.direction !== "RANGE"
                ? ("PRIMARY" as const)
                : ("ALTERNATIVE" as const),
            direction: kind === "resistance_zone" ? ("ABOVE" as const) : ("BELOW" as const),
            trigger: object.price,
            confirmation: "TWO_FUTURE_CONSECUTIVE_CLOSES" as const,
            invalidation: opposing?.price ?? null,
            state: "CONDITIONAL" as const,
            evidenceObjectId: object.id,
            opposingEvidenceObjectId: opposing?.id ?? null,
          },
        ]
      : [];
  });
  return [...scenarios, uncertain];
}

/** Read-only challenge of an exact reconstructed hypothesis, not an outcome or score. */
export function challengeChartScenario(context:ChartContext,scenario:ChartScenario){
  const issues: string[]=[];
  const result=context.result,origin=result.lastCloseTime;
  const unavailable=()=>({state:"UNAVAILABLE" as const,issues:["SCENARIO_NOT_REPRODUCIBLE"],alternative:null,authorizesTrade:false as const});
  if(result.status!=="READY"||origin===null||context.asOf!==origin+1||
     result.rows.at(-1)?.closeTime!==origin||scenario.state!=="CONDITIONAL")return unavailable();
  const candidates=buildChartScenarios(context);
  const keys=["id","contextKey","createdAt","state","category","direction","trigger","invalidation","confirmation","horizonBars","evidenceObjectId","opposingEvidenceObjectId","source","algorithmVersion","historicalOutcome"] as const;
  const matches=candidates.filter(s=>keys.every(k=>s[k]===scenario[k]));
  if(matches.length!==1)return unavailable();
  const times=new Set(result.rows.map(r=>r.closeTime));
  if(times.size!==result.rows.length||result.rows.some((r,i)=>!Number.isSafeInteger(r.closeTime)||r.closeTime>=context.asOf||(i>0&&r.closeTime<=result.rows[i-1]!.closeTime)))return unavailable();
  const exactObject=(id:string|null,kind:string,price:number|null)=>{
    const objects=context.objects.filter(o=>o.id===id);
    if(objects.length!==1)return false;
    const o=objects[0]!;
    return o.kind===kind&&o.price===price&&o.asOf===context.asOf&&
      o.source===chartCandleSourceForSymbol(context.symbol)&&o.symbol===context.symbol&&o.interval===context.interval&&
      (o.state==="ACTIVE"||o.state==="CONFIRMED")&&times.has(o.confirmedAt)&&
      o.candleRefs.length>0&&o.candleRefs.every(t=>times.has(t))&&
      o.anchors.length>0&&o.anchors.every(a=>times.has(a.time)&&times.has(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<=o.confirmedAt);
  };
  const above=scenario.direction==="ABOVE";
  if(!exactObject(scenario.evidenceObjectId,above?"resistance_zone":"support_zone",scenario.trigger))return unavailable();
  if(scenario.invalidation===null)issues.push("INVALIDATION_MISSING");
  else if(!exactObject(scenario.opposingEvidenceObjectId,above?"support_zone":"resistance_zone",scenario.invalidation))return unavailable();
  if(result.direction===null||result.direction==="RANGE")issues.push("DIRECTION_UNRESOLVED");
  else if((above&&result.direction==="DOWN")||(!above&&result.direction==="UP"))issues.push("OPPOSES_DIRECTION");
  const swing=context.structure?.status==="READY"?context.structure.latestSwingState:null;
  if(!swing||swing==="UNAVAILABLE")issues.push("STRUCTURE_UNAVAILABLE");
  else if((above&&swing==="LH / LL")||(!above&&swing==="HH / HL"))issues.push("OPPOSES_SWING_STRUCTURE");
  const other=candidates.find(s=>s.state==="CONDITIONAL"&&s.direction!==scenario.direction&&
    exactObject(s.evidenceObjectId,above?"support_zone":"resistance_zone",s.trigger));
  if(!other)issues.push("ALTERNATIVE_UNAVAILABLE");
  return {state:issues.length?"CHALLENGED" as const:"CONDITIONAL_ONLY" as const,issues,
    alternative:other?{direction:other.direction,trigger:other.trigger,confirmation:other.confirmation}:null,
    authorizesTrade:false as const};
}
const scenarioChallengeLabels:Record<string,[string,string]>={
 SCENARIO_NOT_REPRODUCIBLE:["Scenario cannot be reproduced from this slice","Сценарий не воспроизводится на этом срезе"],
 INVALIDATION_MISSING:["No verified invalidation boundary","Нет проверенной границы отмены"],
 DIRECTION_UNRESOLVED:["Direction unresolved","Направление не определено"],
 OPPOSES_DIRECTION:["Hypothesis opposes measured direction","Гипотеза против измеренного направления"],
 STRUCTURE_UNAVAILABLE:["Swing structure unavailable","Структура свингов недоступна"],
 OPPOSES_SWING_STRUCTURE:["Hypothesis opposes swing structure","Гипотеза против структуры свингов"],
 ALTERNATIVE_UNAVAILABLE:["No verified opposite trigger","Нет проверенного противоположного триггера"],
};
export function scenarioChallengeLabel(code:string,ru:boolean):string{
  return scenarioChallengeLabels[code]?.[ru?1:0]??code;
}

/** The selected scenario belongs to the exact closed-candle revision.
 * A corrected OHLCV snapshot can retain its ID/closeTime but change evidence. */
export type SelectedChartScenario = { id: string; contextKey: string };

export function resolveChartScenarioSelection(
  context: ChartContext,
  selected: SelectedChartScenario | null,
): ChartScenario | null {
  if (!selected || selected.contextKey !== chartSliceKey(context)) return null;
  return (
    buildChartScenarios(context).find(
      (scenario) =>
        scenario.id === selected.id &&
        scenario.contextKey === selected.contextKey &&
        scenario.state === "CONDITIONAL",
    ) ?? null
  );
}


export {displayChartScenarios,chartScenarioDisplayConditions,isScenarioAtClosedSnapshot} from "./chart-scenario-display.ts";
