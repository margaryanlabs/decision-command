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
  const focus = workflow ? stage <= 1 ? 0 : stage <= 4 ? 1 : 2 : Math.min(stage, 2);
  return <>
    <g className="vl-kinetic__process-depth">
      <path d="M116 237 L779 237 L826 213 M116 237 L162 213 M779 237 L779 77" className="vl-kinetic__contour"/>
      <path d="M172 80 H728" className="vl-kinetic__scaffold"/>
      <path d="M281 151 H376 M526 151 H621" className="vl-kinetic__flow-line"/>
      <path d="M366 143 L380 151 L366 159 M611 143 L625 151 L611 159" className="vl-kinetic__flow-arrow"/>
    </g>
    {centers.map((cx, i) => <g key={i} className={i === focus ? "vl-kinetic__process-node is-active" : "vl-kinetic__process-node"}>
      <path d={"M" + (cx - 79) + " 112 L" + (cx - 57) + " 95 H" + (cx + 85) + " L" + (cx + 69) + " 112"} className="vl-kinetic__process-roof"/>
      <rect x={cx - 79} y={112} width={148} height={79} rx={8} className="vl-kinetic__process-face"/>
      <path d={"M" + (cx + 69) + " 112 L" + (cx + 85) + " 95 V174 L" + (cx + 69) + " 191 Z"} className="vl-kinetic__process-side"/>
      <text x={cx - 57} y={144} className="vl-kinetic__process-index">0{i + 1}</text>
      {i === 0 && <g className="vl-kinetic__process-symbol"><path d={"M" + (cx - 54) + " 168 L" + (cx - 31) + " 154 L" + (cx - 10) + " 161 L" + (cx + 20) + " 146 L" + (cx + 42) + " 151"}/></g>}
      {i === 1 && <g key={stage} className="vl-kinetic__process-symbol">
        {stage % 4 === 0 && <path d={"M" + (cx - 44) + " 171 L" + (cx - 27) + " 157 L" + (cx - 8) + " 162 L" + (cx + 12) + " 139 L" + (cx + 43) + " 145"}/>}
        {stage % 4 === 1 && <path d={"M" + (cx - 40) + " 156 L" + (cx - 10) + " 134 L" + (cx + 10) + " 156 L" + (cx + 40) + " 134 M" + (cx - 10) + " 134 V175"}/>}
        {stage % 4 === 2 && <path d={"M" + (cx - 40) + " 136 H" + (cx + 40) + " V173 H" + (cx - 40) + " Z M" + (cx - 21) + " 156 H" + (cx + 20)}/>}
        {stage % 4 === 3 && <path d={"M" + (cx - 30) + " 145 L" + cx + " 133 L" + (cx + 30) + " 145 L" + (cx + 30) + " 166 L" + cx + " 178 L" + (cx - 30) + " 166 Z M" + cx + " 156 V178"}/>}
      </g>}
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

  // Stable support-anchored ±1.25% window. It accommodates every archived OHLC
  // wicks without using a future candle to establish the chart's visible scale.
  const y = (price: number) => 225 - ((price - support * .9875) / (support * .025)) * 144;
  const xs = [220, 450, 680];
  const levelY = y(support);
  return <>
    <g className="vl-kinetic__grid">
      {[91, 141, 191, 241].map(yGrid => <path key={yGrid} d={"M124 " + yGrid + " H778"} />)}
      {xs.map(x => <path key={x} d={"M" + x + " 66 V249"} />)}
    </g>
    <path d={"M116 " + levelY + " H786"} className="vl-kinetic__boundary vl-kinetic__support-line" strokeDasharray="6 9"/>
    <text x="766" y="75" textAnchor="end" className="vl-kinetic__chart-label vl-kinetic__support-label">SUPPORT · {support.toLocaleString("en-US", { maximumFractionDigits: 0 })}</text>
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
  const percent = Number.isFinite(ratio) && ratio! >= 0 ? Math.round(ratio! * 100) : null;
  return <>
    <g className="vl-kinetic__orbit">
      <ellipse cx="450" cy="150" rx="290" ry="88" transform="rotate(-19 450 150)" className="vl-kinetic__contour" />
      <ellipse cx="450" cy="150" rx="196" ry="117" transform="rotate(27 450 150)" className="vl-kinetic__contour" />
      <ellipse cx="450" cy="150" rx="144" ry="121" className="vl-kinetic__contour" />
      <path d="M450 31 L548 87 L548 190 Q541 228 450 265 Q359 228 352 190 L352 87 Z" className="vl-kinetic__boundary" />
      <circle cx="450" cy="150" r="70" className="vl-kinetic__core-ring" />
      <circle cx="450" cy="150" r="70" className="vl-kinetic__risk-fill" pathLength={100}
        strokeDasharray={String(relative * 100) + " 100"} transform="rotate(-90 450 150)" />
      <text x="450" y="154" textAnchor="middle" className="vl-kinetic__risk-percentage">{percent == null ? "—" : percent + "%"}</text>
      <text x="450" y="176" textAnchor="middle" className="vl-kinetic__risk-label">OF BUDGET</text>
    </g>
    <path d="M168 150 H330 M570 150 H732" className="vl-kinetic__trace" pathLength={1} />
    <circle cx="450" cy="150" r="5" className="vl-kinetic__core-dot" />
    {state === "rejected" && <circle cx="450" cy="150" r="84" className="vl-kinetic__outer-warning"/>}
  </>;
}

function StrategyFigure({ active }: { active: number }) {
  const mode = sceneIndex(active, 4);
  return <>
    <g className="vl-kinetic__grid">
      {[78, 132, 186, 240].map(v => <path key={v} d={"M116 " + v + " H784"} />)}
      {[174, 290, 406, 522, 638, 754].map(v => <path key={v} d={"M" + v + " 54 V251"} />)}
    </g>
    {mode !== 3 && <path d="M118 164 H782" className="vl-kinetic__boundary" strokeDasharray="5 9"/>}
    {mode === 0 && <>
      <path d="M127 219 C207 225 225 185 305 198 S424 155 495 148 S624 82 750 69" className="vl-kinetic__trace vl-kinetic__strategy-trace" pathLength={1}/>
      <path d="M615 84 L742 69 L709 100" className="vl-kinetic__flow-arrow"/>
      <circle cx="495" cy="148" r="12" className="vl-kinetic__node-halo"/>
      <circle cx="495" cy="148" r="3" className="vl-kinetic__node-core"/>
    </>}
    {mode === 1 && <>
      <rect x="182" y="125" width="395" height="99" rx="6" className="vl-kinetic__strategy-range"/>
      <path d="M134 193 L247 184 L349 202 L433 159 L544 171 L631 103 L713 88 L768 109" className="vl-kinetic__trace vl-kinetic__strategy-trace" pathLength={1}/>
      <path d="M577 125 H778" className="vl-kinetic__strategy-level" strokeDasharray="5 8"/>
      <circle cx="713" cy="88" r="14" className="vl-kinetic__node-halo"/>
      <circle cx="713" cy="88" r="3" className="vl-kinetic__node-core"/>
    </>}
    {mode === 2 && <>
      <path d="M127 143 H775" className="vl-kinetic__strategy-level"/>
      <path d="M127 137 C211 124 250 86 334 123 S409 234 494 218 S625 143 759 139" className="vl-kinetic__trace vl-kinetic__strategy-trace" pathLength={1}/>
      <path d="M334 123 L494 218 L635 146" className="vl-kinetic__process-roof"/>
      <circle cx="494" cy="218" r="15" className="vl-kinetic__node-halo"/>
      <circle cx="494" cy="218" r="4" className="vl-kinetic__node-core"/>
    </>}
    {mode === 3 && <>
      {[97,151,207].map((y,index)=><g key={y}>
        <path d={"M155 " + y + " H350 Q405 " + y + " 444 153 H525"} className="vl-kinetic__trace" pathLength={1}/>
        <circle cx="155" cy={y} r={index === 1 ? 12 : 8} className="vl-kinetic__node-halo"/>
        <circle cx="155" cy={y} r="3" className="vl-kinetic__node-core"/>
      </g>)}
      <rect x="525" y="112" width="95" height="82" rx="12" className="vl-kinetic__process-face"/>
      <path d="M547 153 L568 170 L598 133" className="vl-kinetic__core-mark"/>
      <path d="M620 153 H747" className="vl-kinetic__flow-line"/>
      <circle cx="748" cy="153" r="14" className="vl-kinetic__node-halo"/>
      <path d="M743 148 L753 158 M753 148 L743 158" className="vl-kinetic__core-mark--blocked"/>
    </>}
    <text x="130" y="46" className="vl-kinetic__chart-label">0{mode + 1} / 04</text>
  </>;
}

const eyeAssetVisuals = [
  { symbol: "BTC", mark: "/assets/marks/btc.svg" },
  { symbol: "ETH", mark: "/assets/marks/eth.svg" },
  { symbol: "SOL", mark: "/assets/marks/sol.svg" },
] as const;

function EyeFigure({ active }: { active: number }) {
  const asset = eyeAssetVisuals[sceneIndex(active, eyeAssetVisuals.length)]!;
  return <>
    <g className="vl-kinetic__globe">
      <ellipse cx="455" cy="150" rx="149" ry="129" className="vl-kinetic__globe-surface"/>
      <ellipse cx="455" cy="150" rx="149" ry="129" className="vl-kinetic__globe-outline"/>
      <ellipse cx="455" cy="150" rx="55" ry="129" className="vl-kinetic__contour vl-kinetic__globe-latitude"/>
      <ellipse cx="455" cy="150" rx="113" ry="129" className="vl-kinetic__contour vl-kinetic__globe-latitude"/>
      <ellipse cx="455" cy="150" rx="149" ry="48" className="vl-kinetic__contour vl-kinetic__globe-latitude"/>
      <path d="M306 150 H604 M455 21 V279" className="vl-kinetic__contour vl-kinetic__globe-axis"/>
      <g className="vl-kinetic__eye-orbit-rotor">
        <ellipse cx="455" cy="150" rx="276" ry="82" transform="rotate(-16 455 150)"
          className="vl-kinetic__outer-orbit vl-kinetic__eye-orbit-primary"/>
        <circle cx="720" cy="74" r="7" className="vl-kinetic__eye-satellite-halo"/>
        <circle cx="720" cy="74" r="3.1" className="vl-kinetic__eye-satellite"/>
      </g>
      <ellipse cx="455" cy="150" rx="244" ry="57" transform="rotate(24 455 150)"
        className="vl-kinetic__outer-orbit vl-kinetic__eye-orbit-secondary"/>
      <circle cx="455" cy="150" r="55" className="vl-kinetic__eye-centre-halo"/>
      <circle cx="455" cy="150" r="45" className="vl-kinetic__eye-centre-face"/>
      <image key={asset.symbol} href={asset.mark} x="423" y="118" width="64" height="64"
        className="vl-kinetic__eye-asset-mark" preserveAspectRatio="xMidYMid meet"/>
    </g>
    <g className="vl-kinetic__source-link">
      <path d="M305 118 Q266 93 219 93 H128 M604 178 Q640 207 681 207 H779"/>
      <circle cx="305" cy="118" r="5"/><circle cx="604" cy="178" r="5"/>
    </g>
    <text x="132" y="77" className="vl-kinetic__chart-label">SOURCE</text>
    <text x="681" y="194" className="vl-kinetic__chart-label">CONTEXT</text>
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


const strategyStages = [
  [["Momentum", "Импульс"], ["Trend", "Тренд"], ["Confirm", "Подтвердить"]],
  [["Range", "Диапазон"], ["Break", "Пробой"], ["Confirm", "Подтвердить"]],
  [["Deviation", "Отклонение"], ["Mean", "Средняя"], ["Return", "Возврат"]],
  [["Signals", "Сигналы"], ["Risk gate", "Риск-фильтр"], ["WAIT", "WAIT"]],
] as const;
const decisionStages = [["Above", "Выше"], ["One below", "Одно ниже"], ["Recovered", "Возврат"]] as const;
const eyeStages = [["Source", "Источник"], ["Market", "Рынок"], ["Context", "Контекст"]] as const;

function sceneGuides(kind: Kind, active: number, state: Props["state"]): ReadonlyArray<readonly [string, string]> {
  if (kind === "workflow") return workflowStages[sceneIndex(active, workflowStages.length)]!.stages;
  if (kind === "memory") return memoryStages[sceneIndex(active, memoryStages.length)]!.stages;
  if (kind === "strategy") return strategyStages[sceneIndex(active, strategyStages.length)]!;
  if (kind === "decision") return decisionStages;
  if (kind === "eye") return eyeStages;
  return state === "within"
    ? [["Exposure", "Позиция"], ["Within budget", "В лимите"], ["Review", "Проверка"]]
    : state === "rejected"
      ? [["Exposure", "Позиция"], ["Limit breached", "Превышение"], ["Reduce risk", "Снизить риск"]]
      : [["Exposure", "Позиция"], ["Set inputs", "Введите данные"], ["Verify", "Проверка"]];
}

export function VetoKineticIntelligence({ kind, ru, active = 0, state, riskRatio, candles, support }: Props) {
  const { ref, visible } = useSceneVisibility();
  const guides = sceneGuides(kind, active, state);
  return <div ref={ref} className={"vl-kinetic vl-kinetic--" + kind}
    data-in-view={visible} data-state={state || "idle"} aria-hidden="true">
    <div className="vl-kinetic__topline">
      <span>VETO / INTELLIGENCE</span>
      <span>{kind === "memory" ? memoryCaptions[sceneIndex(active, 4)]![ru ? 1 : 0]
        : kind === "workflow" ? workflowStages[sceneIndex(active, 7)]!.name[ru ? 1 : 0] + " · " + captions[kind][ru ? 1 : 0]
        : captions[kind][ru ? 1 : 0]}</span>
    </div>
    <svg viewBox={kind === "eye" ? "115 0 680 300" : kind === "memory" || kind === "workflow" ? "85 39 730 224" : "0 0 900 300"}
      role="presentation" focusable="false" preserveAspectRatio="xMidYMid meet">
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
    <div className="vl-kinetic__legend" data-kind={kind}>
      {guides.map((step, index) => <div key={index} className="vl-kinetic__legend-step">
        <span className="vl-kinetic__legend-num">0{index + 1}</span>
        <span>{step[ru ? 1 : 0]}</span>
      </div>)}
    </div>
    <div className="vl-kinetic__baseline" aria-hidden="true"><span/><i/><span/></div>
  </div>;
}
