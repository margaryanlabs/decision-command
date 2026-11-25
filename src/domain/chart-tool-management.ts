import { DRAWING_TOOLS, type ManualChartDrawing } from "./chart-drawings.ts";
import { CHART_STUDIES, readChartStudies, type ChartStudy } from "./chart-studies.ts";

export type DrawingFilter = "all" | "visible" | "hidden" | "locked";
export function filterChartDrawings(drawings: readonly ManualChartDrawing[], query: string, filter: DrawingFilter): ManualChartDrawing[] {
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return drawings.filter(d=>{
    if(filter==="visible"&&d.hidden || filter==="hidden"&&!d.hidden || filter==="locked"&&!d.locked)return false;
    const spec=DRAWING_TOOLS[d.kind];
    const haystack=[spec.en,spec.ru,d.kind,...d.points.map(p=>String(p.price))].join(" ").toLowerCase();
    return terms.every(term=>haystack.includes(term));
  });
}
export function editChartStudy(studies: readonly ChartStudy[], index: number, candidate: ChartStudy): ChartStudy[] | null {
  if(!Number.isInteger(index)||index<0||index>=studies.length)return null;
  const parsed=readChartStudies([candidate]);
  if(parsed.length!==1)return null;
  const next=parsed[0]!;
  if(studies.some((s,i)=>i!==index&&s.id===next.id&&s.period===next.period))return null;
  return studies.map((s,i)=>i===index?next:s);
}
export const STUDY_TEMPLATE_KEY="veto-chart-indicator-template-v1";
export function readStudyTemplate(value: unknown): ChartStudy[] | null {
  if(!Array.isArray(value)||value.length>8)return null;
  const parsed=readChartStudies(value);
  return parsed.length===value.length?parsed:null;
}
export function searchChartStudy(query:string) {
  const aliases: Partial<Record<ChartStudy["id"],string>> = {
    sma:"simple moving average простая скользящая средняя",
    ema:"exponential moving average экспоненциальная скользящая средняя",
    wma:"weighted moving average взвешенная средняя",
    vwma:"volume weighted moving average объем объём",
    bollinger:"волатильность полосы боллинджера bb",
    rsi:"relative strength index относительная сила",
    atr:"average true range волатильность",
    macd:"тренд импульс",
    adx:"directional trend сила тренда",
    "stoch-rsi":"стохастик осциллятор",
    supertrend:"супертренд",
    "volume-ma":"объем объём средняя",
    obv:"объем объём балансовый",
    donchian:"канал дончиана",
    vwap:"объем объём средневзвешенная цена",
    "anchored-vwap":"объем объём якорный",
  };
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return CHART_STUDIES.filter(spec=>terms.every(term=>(spec.id+" "+spec.name+" "+(aliases[spec.id]??"")).toLowerCase().includes(term)));
}
