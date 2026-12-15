import type { Candle } from "../data/market/market-intelligence.ts";

export const CHART_STUDIES = [
  { id: "sma", name: "SMA", period: 20, color: "#8CB8D4" },
  { id: "ema", name: "EMA", period: 21, color: "#A8C2D6" },
  { id: "wma", name: "WMA", period: 20, color: "#9AADA7" },
  { id: "vwma", name: "VWMA", period: 20, color: "#A5B7C6" },
  { id: "bollinger", name: "Bollinger Bands", period: 20, color: "#949FAE" },
  { id: "rsi", name: "RSI (Wilder)", period: 14, color: "#A8C2D6" },
  { id: "atr", name: "ATR (Wilder)", period: 14, color: "#9CB5A7" },
  { id: "macd", name: "MACD (12/26)", period: 9, color: "#9AAEBC" },
  { id: "adx", name: "ADX / DMI (Wilder)", period: 14, color: "#9CB5A7" },
  { id: "stochastic", name: "Stochastic (%K / %D 3)", period: 14, color: "#9AAEBC" },
  { id: "stoch-rsi", name: "Stochastic RSI (3/3)", period: 14, color: "#9AAEBC" },
  { id: "supertrend", name: "Supertrend (3 × ATR)", period: 10, color: "#A5B7C6" },
  { id: "volume-ma", name: "Volume MA", period: 20, color: "#A8C2D6" },
  { id: "obv", name: "On-Balance Volume", period: 1, color: "#9AADA7" },
  { id: "donchian", name: "Donchian Channels", period: 20, color: "#9AAEBC" },
  { id: "vwap", name: "VWAP (HLC3 · UTC)", period: 1, color: "#9BBDCB" },
  {
    id: "anchored-vwap",
    name: "Anchored VWAP (HLC3)",
    period: 1,
    color: "#C0C9CF",
  },
] as const;

type StudyId = (typeof CHART_STUDIES)[number]["id"];
export type ChartStudy = {
  id: StudyId;
  period: number;
  color: string;
  dashed: boolean;
  width?: number;
  hidden?: boolean;
};
export type StudyValues = Array<number | null>;
const MAX_STUDIES = 8;

export function readChartStudies(value: unknown): ChartStudy[] {
  if (!Array.isArray(value)) return [];
  const result: ChartStudy[] = [];
  for (const item of value.slice(0, MAX_STUDIES)) {
    if (!item || typeof item !== "object") continue;
    const spec = CHART_STUDIES.find(({ id }) => id === item.id);
    if (
      !spec ||
      !Number.isInteger(item.period) ||
      item.period < 1 ||
      item.period > 240 ||
      typeof item.color !== "string" ||
      !/^#[0-9a-f]{6}$/i.test(item.color) ||
      typeof item.dashed !== "boolean"
    )
      continue;
    if (
      result.some(
        (study) => study.id === spec.id && study.period === item.period,
      )
    )
      continue;
    result.push({
      id: spec.id,
      period: item.period,
      color: item.color,
      dashed: item.dashed,
      ...(typeof item.width === "number" && Number.isFinite(item.width) &&
        item.width >= 1 && item.width <= 4 ? { width: item.width } : {}),
      ...(item.hidden === true ? { hidden: true } : {}),
    });
  }
  return result;
}

export function isPaneStudy(id: ChartStudy["id"]): boolean {
  return id === "rsi" || id === "atr" || id === "macd" || id === "adx" ||
    id === "stochastic" || id === "stoch-rsi" || id === "volume-ma" || id === "obv";
}

function wilderSeries(values: StudyValues, period: number) {
  let prior: number | null = null;
  let seed = 0;
  let count = 0;
  return values.map(value => {
    if (value === null || !Number.isFinite(value)) {
      seed = 0;
      prior = null;
      count = 0;
      return null;
    }
    if (prior !== null) {
      prior += (value - prior) / period;
      return prior;
    }
    // Wilder seeds are means of nonnegative magnitudes. Online mean avoids
    // overflowing a finite ATR/RSI/ADX seed through an intermediate sum.
    count++;
    seed += (value - seed) / count;
    if (count === period) prior = seed;
    return prior;
  });
}

/** Convex interpolation without overflowing a difference of opposite signs. */
function blendStudyValues(a:number,b:number,w:number):number{
  return Math.sign(a)===Math.sign(b)||a===0||b===0
    ? a+(b-a)*w : a*(1-w)+b*w;
}
function finiteStudyValue(v:number):number|null{
  return Number.isFinite(v)?v:null;
}

function paneStudy(rows: readonly Candle[], step: number, id: ChartStudy["id"], period: number): StudyValues[] {
  if (id === "macd") {
    const fast = calculateChartStudy(rows, step, { id: "ema", period: 12 })[0]!;
    const slow = calculateChartStudy(rows, step, { id: "ema", period: 26 })[0]!;
    const line = fast.map((value, i) => value == null || slow[i] == null ? null : value - slow[i]!);
    let ema: number | null = null;
    let seed = 0;
    let count = 0;
    const signal = line.map(value => {
      if (value === null || !Number.isFinite(value)) { ema = null; seed = 0; count = 0; return null; }
      if (ema === null) {
        count++;
        seed = blendStudyValues(seed,value,1/count);
        if (count === period) ema = seed;
      } else ema = blendStudyValues(ema,value,2/(period+1));
      return ema;
    });
    return [line, signal, line.map((value, i) => value == null || signal[i] == null ? null : finiteStudyValue(value - signal[i]!))];
  }
  if (id === "stochastic") {
    // Fast %K, with a three-period SMA of contiguous valid %K values.
    // A flat window has no defined rank.
    let run=0;
    const k=rows.map((b,i)=>{
      if(!Number.isSafeInteger(b.openTime)||b.closeTime!==b.openTime+step-1||
        ![b.open,b.high,b.low,b.close].every(x=>Number.isFinite(x)&&x>0)||
        b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)){run=0;return null;}
      run=i&&rows[i-1]!.closeTime+1===b.openTime?run+1:1;
      if(run<period)return null;
      const window=rows.slice(i+1-period,i+1);
      const low=Math.min(...window.map(r=>r.low)),high=Math.max(...window.map(r=>r.high));
      return high===low?null:(b.close-low)/(high-low)*100;
    });
    return [k,k.map((v,i)=>v==null||k[i-1]==null||k[i-2]==null?null:(v+k[i-1]!+k[i-2]!)/3)];
  }
  if (id === "stoch-rsi") {
    const rsi = paneStudy(rows, step, "rsi", period)[0]!;
    const raw = rsi.map((value, i) => {
      const window = rsi.slice(Math.max(0, i - period + 1), i + 1);
      if (value === null || window.length !== period || window.some(item => item === null)) return null;
      const valid = window as number[];
      const low = Math.min(...valid);
      const high = Math.max(...valid);
      return high === low ? null : (value - low) / (high - low) * 100;
    });
    const mean3 = (values: StudyValues) => values.map((_, i) => {
      const a = values[i - 2], b = values[i - 1], c = values[i];
      return a == null || b == null || c == null ? null : (a + b + c) / 3;
    });
    const k = mean3(raw);
    return [k, mean3(k)];
  }
  if (id === "obv") {
    let balance = 0;
    return [rows.map((row, i) => {
      const previous = rows[i - 1];
      if (!previous || row.openTime - previous.openTime !== step) {
        balance = 0;
        return null;
      }
      balance += Math.sign(row.close - previous.close) * row.volume;
      return balance;
    })];
  }
  if (id === "volume-ma") {
    let start = 0;
    return [rows.map((row, i) => {
      const previous = rows[i - 1];
      if (!Number.isFinite(row.volume) || row.volume < 0) {
        start = i + 1;
        return null;
      }
      if (!previous || row.openTime - previous.openTime !== step) start = i;
      if (i - start + 1 < period) return null;
      // Bounded window mean: no overflowing rolling sum or poisoned future bars.
      let mean = 0;
      for (let j = 0; j < period; j++)
        mean += (rows[i - period + 1 + j]!.volume - mean) / (j + 1);
      return Number.isFinite(mean) ? mean : null;
    })];
  }
  const moves = rows.map((row, index) => {
    const previous = rows[index - 1];
    if (!previous || row.openTime - previous.openTime !== step) return null;
    return row.close - previous.close;
  });
  if (id === "rsi") {
    const up = wilderSeries(moves.map(value => value !== null ? Math.max(0, value) : null), period);
    const down = wilderSeries(moves.map(value => value !== null ? Math.max(0, -value) : null), period);
    return [up.map((value, i) => {
      const loss = down[i];
      if (value === null || loss == null) return null;
      if (loss === 0) return value === 0 ? 50 : 100;
      return 100 - 100 / (1 + value / loss);
    })];
  }
  const atr = wilderSeries(rows.map((row, i) => {
    const previous = rows[i - 1];
    return !previous || moves[i] === null ? null : Math.max(
      row.high - row.low, Math.abs(row.high - previous.close), Math.abs(row.low - previous.close),
    );
  }), period);
  if (id !== "adx") return [atr];
  const directional = (upward: boolean) => wilderSeries(rows.map((row, i) => {
    const previous = rows[i - 1];
    if (!previous || moves[i] === null) return null;
    const up = row.high - previous.high;
    const down = previous.low - row.low;
    return upward ? (up > down && up > 0 ? up : 0) : (down > up && down > 0 ? down : 0);
  }), period).map((value, i) => {
    const range = atr[i];
    return range == null || value === null ? null : range === 0 ? 0 : (value / range) * 100;
  });
  const plus = directional(true);
  const minus = directional(false);
  const dx = plus.map((up, i) => {
    const down = minus[i];
    return up === null || down == null ? null : up + down === 0 ? 0 : 100 * Math.abs(up - down) / (up + down);
  });
  return [wilderSeries(dx, period), plus, minus];
}

/**
 * Values align one-to-one with finalized source candles, including warm-up nulls.
 * EMA uses an SMA seed, Bollinger uses population variance and two deviations.
 * Volume-weighted averages require base volume. HLC3 VWAP is a bar approximation.
 */
export function calculateChartStudy(
  rows: readonly Candle[],
  step: number,
  study: Pick<ChartStudy, "id" | "period">,
  anchorCloseTime: number | null = null,
): StudyValues[] {
  const { id, period } = study;
  const bands = id === "bollinger" || id === "donchian";
  const anchored = id === "anchored-vwap";
  const volumeAverage = id === "vwap" || anchored;
  const middle: StudyValues = [];
  const upper: StudyValues = [];
  const lower: StudyValues = [];
  if (
    !Number.isSafeInteger(period) ||
    period < 1 ||
    period > 240 ||
    !Number.isFinite(step) ||
    step <= 0
  )
    return bands ? [middle, upper, lower] : [middle];

  if (isPaneStudy(id)) return paneStudy(rows, step, id, period);
  if (id === "supertrend") {
    const atr = paneStudy(rows, step, "atr", period)[0]!;
    let upperBand: number | null = null;
    let lowerBand: number | null = null;
    let rising = false;
    return [rows.map((row, i) => {
      const range = atr[i];
      const previous = rows[i - 1];
      if (range == null || !previous) {
        upperBand = null;
        lowerBand = null;
        rising = false;
        return null;
      }
      const mid = row.low + (row.high - row.low) / 2;
      const upper = mid + 3 * range;
      const lower = mid - 3 * range;
      if (![mid,upper,lower].every(Number.isFinite)) {
        upperBand=null;lowerBand=null;rising=false;
        return null;
      }
      upperBand = upperBand === null || upper < upperBand || previous.close > upperBand ? upper : upperBand;
      lowerBand = lowerBand === null || lower > lowerBand || previous.close < lowerBand ? lower : lowerBand;
      rising = rising ? row.close >= lowerBand : row.close > upperBand;
      return rising ? lowerBand : upperBand;
    })];
  }

  let start = 0;
  let weightedMean = 0;
  let weight = 0;
  let volumeScale = 0;
  let ema: number | null = null;
  let anchorIntact = false;
  let sessionIntact = false;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const previous = rows[i - 1];
    const gap = !previous || row.openTime - previous.openTime !== step;
    const day = Math.floor(row.openTime / 86_400_000);
    if (gap) {
      start = i;
      ema = null;
      anchorIntact = false;
      sessionIntact = false;
    }
    let mid: number | null = null;
    let hi: number | null = null;
    let lo: number | null = null;
    if (volumeAverage) {
      if (anchored && row.closeTime === anchorCloseTime) {
        anchorIntact = true;
        weightedMean = 0;
        weight = 0;
        volumeScale = 0;
      } else if (!anchored && row.openTime === day * 86_400_000) {
        sessionIntact = true;
        weightedMean = 0;
        weight = 0;
        volumeScale = 0;
      }
      if (anchored ? anchorIntact : sessionIntact) {
        if (![row.high,row.low,row.close].every(v=>Number.isFinite(v)&&v>0) ||
            row.high<row.close||row.low>row.close||!Number.isFinite(row.volume)||row.volume<0) {
          anchorIntact=false;
          sessionIntact=false;
        } else {
          // A normalized cumulative weight avoids both price*volume overflow
          // and overflow of the cumulative base volume itself.
          if(row.volume>volumeScale){
            weight*=volumeScale/row.volume;
            volumeScale=row.volume;
          }
          const w=volumeScale>0?row.volume/volumeScale:0;
          if(w>0){
            const price=row.low+(row.high-row.low)/3+(row.close-row.low)/3;
            const next=weight+w;
            weightedMean+=(price-weightedMean)*(w/next);
            weight=next;
          }
          if(weight>0&&Number.isFinite(weightedMean))mid=weightedMean;
        }
      }
    } else if (!Number.isFinite(row.close)||row.close<=0) {
      start=i+1;
      ema=null;
    } else if (i - start + 1 >= period) {
      if (id === "ema" && ema !== null) {
        mid = blendStudyValues(ema,row.close,2/(period+1));
      } else {
        const window = rows.slice(i - period + 1, i + 1);
        let mean=0;
        for(let j=0;j<window.length;j++){
          const w=id==="wma"?2/(j+2):1/(j+1);
          mean=blendStudyValues(mean,window[j]!.close,w);
        }
        mid=mean;
        if (id === "vwma") {
          const scale=Math.max(...window.map(bar=>bar.volume));
          mid=null;
          if(scale>0&&Number.isFinite(scale)&&window.every(bar=>Number.isFinite(bar.volume)&&bar.volume>=0&&Number.isFinite(bar.close)&&bar.close>0)){
            let total=0,mean=0;
            for(const bar of window){
              const w=bar.volume/scale;
              if(w===0)continue;
              total+=w;
              mean+=(bar.close-mean)*(w/total);
            }
            if(total>0&&Number.isFinite(mean))mid=mean;
          }
        }
        if (id === "bollinger") {
          const mean = mid!;
          // hypot scales its inputs, avoiding the overflowing squared sum.
          // Divide before accumulating to keep a representable deviation finite.
          const deviation = Math.hypot(...window.map(bar=>(bar.close-mean)/Math.sqrt(period)));
          hi = finiteStudyValue(mean + 2 * deviation);
          lo = finiteStudyValue(mean - 2 * deviation);
        }
        if (id === "donchian") {
          hi = Math.max(...window.map((bar) => bar.high));
          lo = Math.min(...window.map((bar) => bar.low));
          mid = lo + (hi - lo) / 2;
        }
      }
      if (id === "ema") ema = mid;
    }
    middle.push(mid===null?null:finiteStudyValue(mid));
    if (bands) {
      upper.push(hi===null?null:finiteStudyValue(hi));
      lower.push(lo===null?null:finiteStudyValue(lo));
    }
  }
  return bands ? [middle, upper, lower] : [middle];
}

/** Build visible paths while preserving the alignment of the full calculation. */
export function studyPath(
  values: readonly (number | null)[],
  start: number,
  end: number,
  x: (index: number) => number,
  y: (price: number) => number,
): string {
  let path = "";
  for (let index = start; index <= end; index++) {
    const value = values[index];
    if (value == null) continue;
    path +=
      (index === start || values[index - 1] == null ? "M" : "L") +
      x(index).toFixed(2) +
      "," +
      y(value).toFixed(2);
  }
  return path;
}


/** Shared reference guides; display only, not a signal or trading threshold. */
export function chartStudyReferenceLevels(id:ChartStudy["id"]):readonly number[]{
  switch(id){
    case "rsi": return [30,70];
    case "stochastic":
    case "stoch-rsi": return [20,80];
    case "adx": return [25];
    case "atr": case "macd": case "volume-ma": case "obv": return [0];
    default: return [];
  }
}
