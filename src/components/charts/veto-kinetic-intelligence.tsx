import { useEffect, useRef, useState } from "react";

/**
 * Lightweight, deterministic vector sculpture for the public VETO story.
 * It is illustrative artwork, never a substitute for sourced market evidence.
 * No heavyweight rendering context, tracking loops or invented live telemetry.
 */
type Kind = "memory" | "workflow" | "decision" | "risk" | "strategy" | "eye";
type Props = {
  kind: Kind;
  ru: boolean;
  active?: number;
  state?: "within" | "rejected" | "incomplete";
  riskRatio?: number;
  candles?: ReadonlyArray<{ open: number; high: number; low: number; close: number }>;
  support?: number;
};

const paths = [
  "M122 182 C195 180 220 143 278 161 S373 194 425 128 S531 99 586 116 S675 84 766 65",
  "M124 197 L274 197 L274 166 L400 166 L400 176 L499 176 L499 104 L607 104 L607 73 L772 73",
  "M126 80 C224 88 237 226 334 215 S470 80 556 129 S686 231 764 167",
  "M124 204 C205 152 237 196 319 133 S446 186 528 105 S654 133 764 66",
];


const memoryStages = [
  { name: ["MARKET", "РЫНОК"], stages: [["Candles", "Свечи"], ["Structure", "Структура"], ["Level", "Уровень"]] },
  { name: ["STRATEGY", "СТРАТЕГИЯ"], stages: [["Context", "Контекст"], ["Rule", "Правило"], ["Verdict", "Решение"]] },
  { name: ["PAPER", "PAPER"], stages: [["Mandate", "Мандат"], ["Simulation", "Симуляция"], ["Journal", "Журнал"]] },
  { name: ["MEMORY", "ПАМЯТЬ"], stages: [["Evidence", "Данные"], ["Decision", "Решение"], ["Review", "Разбор"]] },
] as const;
const workflowStages = [
  { name: ["Market", "Рынок"], stages: [["Venue", "Биржа"], ["Closed candle", "Свеча"], ["Source check", "Проверка"]] },
  { name: ["Evidence", "Данные"], stages: [["Swing", "Экстремум"], ["Confirm", "Подтверждение"], ["Level", "Уровень"]] },
  { name: ["Decision", "Решение"], stages: [["Thesis", "Гипотеза"], ["Challenge", "Проверка"], ["WAIT", "WAIT"]] },
  { name: ["Risk", "Риск"], stages: [["Exposure", "Позиция"], ["Loss estimate", "Убыток"], ["Limit", "Лимит"]] },
  { name: ["Paper", "Paper"], stages: [["Strategy", "Стратегия"], ["Simulate", "Симуляция"], ["Journal", "Журнал"]] },
  { name: ["Outcome", "Результат"], stages: [["Decision", "Решение"], ["Observed", "Наблюдение"], ["Review", "Разбор"]] },
  { name: ["Memory", "История"], stages: [["Evidence", "Данные"], ["Archive", "Архив"], ["Revisit", "Возврат"]] },
] as const;
const sceneIndex = (index: number, length: number) => ((index % length) + length) % length;

/** Three explicit stages, arranged in depth like a precision instrument instead of a decorative knot. */
function useSceneVisibility() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      entries => setVisible(Boolean(entries[0]?.isIntersecting)),
      { rootMargin: "90px 0px 90px 0px", threshold: 0 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, visible };
}

function ProcessFigure({ active, workflow = false }: { active: number; workflow?: boolean }) {
  const stage = sceneIndex(active, workflow ? workflowStages.length : memoryStages.length);
  const centers = [206, 450, 694] as const;
  return <>
    <g className="vl-kinetic__process-depth">
      <path d="M116 237 L779 237 L826 213 M116 237 L162 213 M779 237 L779 77" className="vl-kinetic__contour"/>
      <path d="M172 80 H728" className="vl-kinetic__scaffold"/>
      <path d="M281 151 H376 M526 151 H621" className="vl-kinetic__flow-line"/>
      <path d="M366 143 L380 151 L366 159 M611 143 L625 151 L611 159" className="vl-kinetic__flow-arrow"/>
    </g>
    {centers.map((cx, i) => <g key={i} className={i === 1 ? "vl-kinetic__process-node is-active" : "vl-kinetic__process-node"}>
      <path d={"M" + (cx - 79) + " 112 L" + (cx - 57) + " 95 H" + (cx + 85) + " L" + (cx + 69) + " 112"} className="vl-kinetic__process-roof"/>
      <rect x={cx - 79} y={112} width={148} height={79} rx={8} className="vl-kinetic__process-face"/>
      <path d={"M" + (cx + 69) + " 112 L" + (cx + 85) + " 95 V174 L" + (cx + 69) + " 191 Z"} className="vl-kinetic__process-side"/>
      <text x={cx - 57} y={144} className="vl-kinetic__process-index">0{i + 1}</text>
      {i === 0 && <g className="vl-kinetic__process-symbol"><path d={"M" + (cx - 54) + " 168 L" + (cx - 31) + " 154 L" + (cx - 10) + " 161 L" + (cx + 20) + " 146 L" + (cx + 42) + " 151"}/></g>}
      {i === 1 && <g className="vl-kinetic__process-symbol"><path d={"M" + (cx - 40) + " 157 L" + (cx - 15) + " 169 L" + (cx + 12) + " 151 L" + (cx + 38) + " 157"}/><circle cx={cx + 12} cy={151} r={5}/></g>}
      {i === 2 && <g className="vl-kinetic__process-symbol"><path d={"M" + (cx - 39) + " 151 H" + (cx + 38) + " M" + (cx - 39) + " 163 H" + (cx + 16) + " M" + (cx - 39) + " 175 H" + (cx + 27)}/></g>}
    </g>)}
    <g className="vl-kinetic__process-rail">
      <circle cx="206" cy="221" r="3"/><circle cx="450" cy="221" r="4"/><circle cx="694" cy="221" r="3"/>
      <path d="M206 221 H694"/>
    </g>
    {workflow && <text x="450" y="65" textAnchor="middle" className="vl-kinetic__process-step">0{stage + 1} / 07</text>}
  </>;
}

function MemoryFigure({ active }: { active: number }) {
  return <ProcessFigure active={active}/>;
}

function WorkflowFigure({ active }: { active: number }) {
  return <ProcessFigure active={active} workflow/>;
}

function DecisionFigure({
  active, candles, support,
}: { active: number; candles?: Props["candles"] | undefined; support?: number | undefined }) {
  const all = candles ?? [];
  const valid = all.length === 3 && typeof support === "number" && Number.isFinite(support) &&
    support > 0 && all.every(c => [c.open, c.high, c.low, c.close].every(Number.isFinite));
  if (!valid || support == null) return null;
  const step = Math.max(0, Math.min(2, active));
  const bars = all.slice(0, step + 1);

  // Fixed support-anchored range: no future price or wick can change the historical scale.
  const y = (price: number) => 225 - ((price - support * .97) / (support * .06)) * 144;
  const xs = [220, 450, 680];
  const levelY = y(support);
  return <>
    <g className="vl-kinetic__grid">
      {[91, 141, 191, 241].map(yGrid => <path key={yGrid} d={"M124 " + yGrid + " H778" />)}
      {xs.map(x => <path key={x} d={"M" + x + " 66 V249"} />)}
    </g>
    <path d={"M116 " + levelY + " H786"} className="vl-kinetic__boundary vl-kinetic__support-line" strokeDasharray="6 9"/>
    <text x="126" y={levelY - 12} className="vl-kinetic__chart-label">SUPPORT · {support.toLocaleString("en-US", { maximumFractionDigits: 0 })}</text>
    {bars.map((c, index) => {
      const x = xs[index]!;
      const top = Math.min(y(c.open), y(c.close));
      const height = Math.max(2, Math.abs(y(c.open) - y(c.close)));
      return <g key={index} className={index === step ? "vl-kinetic__node is-active" : "vl-kinetic__node"}>
        <line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} className="vl-kinetic__wick" />
        <rect x={x - 15} y={top} width="30" height={height} rx="1.5"
          className="vl-kinetic__candle" data-direction={c.close >= c.open ? "up" : "down"}/>
        <circle cx={x} cy={y(c.close)} r={index === step ? 14 : 7} className="vl-kinetic__node-halo"/>
        <circle cx={x} cy={y(c.close)} r="3.5" className="vl-kinetic__node-core"/>
        <text x={x} y="272" className="vl-kinetic__chart-tick" textAnchor="middle">0{index + 1}</text>
      </g>;
    })}
  </>;
}

function RiskFigure({ state, ratio }: { state?: Props["state"] | undefined; ratio?: number | undefined }) {
  const relative = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio!)) : 0;
  return <>
    <g className="vl-kinetic__orbit">
      <ellipse cx="450" cy="150" rx="290" ry="88" transform="rotate(-19 450 150)" className="vl-kinetic__contour" />
      <ellipse cx="450" cy="150" rx="196" ry="117" transform="rotate(27 450 150)" className="vl-kinetic__contour" />
      <ellipse cx="450" cy="150" rx="144" ry="121" className="vl-kinetic__contour" />
      <path d="M450 31 L548 87 L548 190 Q541 228 450 265 Q359 228 352 190 L352 87 Z" className="vl-kinetic__boundary" />
      <circle cx="450" cy="150" r="70" className="vl-kinetic__core-ring" />
      <circle cx="450" cy="150" r="70" className="vl-kinetic__risk-fill" pathLength={100}
        strokeDasharray={String(relative * 100) + " 100"} transform="rotate(-90 450 150)" />
      {state === "within" && <path d="M410 148 L441 177 L493 119" className="vl-kinetic__core-mark" />}
      {state === "rejected" && <path d="M421 119 L479 181 M479 119 L421 181" className="vl-kinetic__core-mark vl-kinetic__core-mark--blocked" />}
      {state === "incomplete" && <path d="M418 150 H482" className="vl-kinetic__core-mark" />}
    </g>
    <path d="M168 150 H330 M570 150 H732" className="vl-kinetic__trace" pathLength={1} />
    <circle cx="450" cy="150" r="5" className="vl-kinetic__core-dot" />
    {state === "rejected" && <circle cx="450" cy="150" r="84" className="vl-kinetic__outer-warning"/>}
  </>;
}

function StrategyFigure({ active }: { active: number }) {
  const path = paths[((active % paths.length) + paths.length) % paths.length]!;
  return <>
    <g className="vl-kinetic__grid">
      {[83, 135, 187, 239].map(yGrid => <path key={yGrid} d={"M107 " + yGrid + " H793"} />)}
      {[182, 314, 446, 578, 710].map(x => <path key={x} d={"M" + x + " 44 V260"} />)}
    </g>
    <g className="vl-kinetic__orbit">
      <ellipse cx="450" cy="150" rx="278" ry="93" className="vl-kinetic__contour" transform="rotate(-16 450 150)" />
      <ellipse cx="450" cy="150" rx="190" ry="120" className="vl-kinetic__contour" transform="rotate(24 450 150)" />
    </g>
    <path key={active} d={path} className="vl-kinetic__trace vl-kinetic__strategy-trace" pathLength={1}/>
    <path d="M112 150 H790" className="vl-kinetic__boundary" strokeDasharray="4 9"/>
    <circle cx="450" cy="150" r="8" className="vl-kinetic__node-halo" />
    <circle cx="450" cy="150" r="3" className="vl-kinetic__core-dot" />
  </>;
}

function EyeFigure({ active }: { active: number }) {
  const sites = [
    [362, 101], [523, 98], [600, 161], [463, 227], [303, 170], [486, 142],
  ];
  return <>
    <g className="vl-kinetic__globe">
      <circle cx="450" cy="150" r="121" className="vl-kinetic__globe-outline" />
      <ellipse cx="450" cy="150" rx="51" ry="121" className="vl-kinetic__contour"/>
      <ellipse cx="450" cy="150" rx="95" ry="121" className="vl-kinetic__contour"/>
      <ellipse cx="450" cy="150" rx="121" ry="39" className="vl-kinetic__contour"/>
      <ellipse cx="450" cy="150" rx="121" ry="83" className="vl-kinetic__contour"/>
      <path d="M329 150 H571 M450 29 V271" className="vl-kinetic__contour"/>
      <path d="M362 101 Q446 13 600 161 M303 170 Q425 240 523 98 M362 101 Q489 208 463 227 M486 142 Q384 74 303 170" className="vl-kinetic__trace" pathLength={1}/>
      {sites.map(([x,y],index) => <g key={index} className={index === active % sites.length ? "vl-kinetic__node is-active" : "vl-kinetic__node"}>
        <circle cx={x} cy={y} r={index === active % sites.length ? 13 : 6} className="vl-kinetic__node-halo"/>
        <circle cx={x} cy={y} r="3" className="vl-kinetic__node-core"/>
      </g>)}
    </g>
    <ellipse cx="450" cy="150" rx="317" ry="68" transform="rotate(-17 450 150)" className="vl-kinetic__outer-orbit"/>
    <path d="M190 119 L262 119 M636 188 L711 188" className="vl-kinetic__boundary" />
  </>;
}

const captions: Record<Kind, readonly [string, string]> = {
  memory: ["DECISION PATH · ILLUSTRATIVE", "ПУТЬ РЕШЕНИЯ · ИЛЛЮСТРАЦИЯ"],
  workflow: ["DECISION PROCESS · ILLUSTRATIVE", "ПРОЦЕСС РЕШЕНИЯ · ИЛЛЮСТРАЦИЯ"],
  decision: ["HISTORICAL CASE · VISUAL REPLAY", "ИСТОРИЧЕСКИЙ ПРИМЕР · ВИЗУАЛЬНЫЙ ПОВТОР"],
  risk: ["RISK BOUNDARY · MODELED", "ГРАНИЦА РИСКА · РАСЧЁТ"],
  strategy: ["STRATEGY LOGIC · ILLUSTRATIVE", "ЛОГИКА СТРАТЕГИИ · ИЛЛЮСТРАЦИЯ"],
  eye: ["SOURCE CONTEXT · ILLUSTRATIVE", "КОНТЕКСТ ИСТОЧНИКОВ · ИЛЛЮСТРАЦИЯ"],
};

const memoryCaptions: ReadonlyArray<readonly [string, string]> = [
  ["CHART STRUCTURE · ILLUSTRATIVE", "СТРУКТУРА ГРАФИКА · ИЛЛЮСТРАЦИЯ"],
  ["STRATEGY SIGNALS · ILLUSTRATIVE", "СИГНАЛЫ СТРАТЕГИИ · ИЛЛЮСТРАЦИЯ"],
  ["PAPER PATH · ILLUSTRATIVE", "ПУТЬ PAPER · ИЛЛЮСТРАЦИЯ"],
  ["DECISION NETWORK · ILLUSTRATIVE", "СЕТЬ РЕШЕНИЙ · ИЛЛЮСТРАЦИЯ"],
];

export function VetoKineticIntelligence({ kind, ru, active = 0, state, riskRatio, candles, support }: Props) {
  const { ref, visible } = useSceneVisibility();
  return <div ref={ref} className={"vl-kinetic vl-kinetic--" + kind}
    data-in-view={visible} data-state={state || "idle"} aria-hidden="true">
    <div className="vl-kinetic__topline">
      <span>VETO / INTELLIGENCE</span>
      <span>{kind === "memory" ? memoryCaptions[((active % 4) + 4) % 4]![ru ? 1 : 0] : captions[kind][ru ? 1 : 0]}</span>
    </div>
    <svg viewBox="0 0 900 300" role="presentation" focusable="false" preserveAspectRatio="xMidYMid meet">
      <g className="vl-kinetic__scaffold">
        <path d="M71 249 H829 M127 50 H773" />
        <path d="M71 249 L188 211 M829 249 L712 211 M127 50 L226 87 M773 50 L674 87" />
        <circle cx="450" cy="150" r="2.5" />
      </g>
      {kind === "memory" && <MemoryFigure active={active}/>}
      {kind === "workflow" && <WorkflowFigure active={active}/>}
      {kind === "decision" && <DecisionFigure active={active} candles={candles} support={support}/>}
      {kind === "risk" && <RiskFigure ratio={riskRatio} state={state}/>}
      {kind === "strategy" && <StrategyFigure active={active}/>}
      {kind === "eye" && <EyeFigure active={active}/>}
    </svg>
    <div className="vl-kinetic__baseline" aria-hidden="true"><span/><i/><span/></div>
  </div>;
}
