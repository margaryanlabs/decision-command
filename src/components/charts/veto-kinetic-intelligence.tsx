import { useEffect, useRef, useState } from "react";

/**
 * Lightweight, deterministic vector sculpture for the public VETO story.
 * It is illustrative artwork, never a substitute for sourced market evidence.
 * No heavyweight rendering context, tracking loops or invented live telemetry.
 */
type Kind = "memory" | "decision" | "risk" | "strategy" | "eye";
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

const points = [
  [178, 160], [264, 101], [364, 181], [445, 73],
  [534, 176], [629, 109], [718, 163], [450, 218],
];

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

function MemoryFigure({ active }: { active: number }) {
  const focused = ((active % points.length) + points.length) % points.length;
  return <>
    <g className="vl-kinetic__orbit">
      <ellipse cx="450" cy="148" rx="300" ry="87" className="vl-kinetic__contour" transform="rotate(-13 450 148)" />
      <ellipse cx="450" cy="148" rx="221" ry="110" className="vl-kinetic__contour" transform="rotate(18 450 148)" />
      <ellipse cx="450" cy="148" rx="96" ry="127" className="vl-kinetic__contour" transform="rotate(35 450 148)" />
      <path d="M178 160 L264 101 L364 181 L445 73 L534 176 L629 109 L718 163 L450 218 L178 160 M264 101 L445 73 L629 109 M364 181 L534 176 L718 163 M178 160 L445 73 L718 163 M264 101 L450 218 L629 109" className="vl-kinetic__trace" pathLength={1} />
      <path key={active} d={paths[((active % paths.length) + paths.length) % paths.length]!}
        className="vl-kinetic__trace vl-kinetic__module-path" pathLength={1}/>
      {points.map(([x, y], index) => <g key={index} className={index === focused ? "vl-kinetic__node is-active" : "vl-kinetic__node"}>
        <circle cx={x} cy={y} r={index === focused ? 12 : 7} className="vl-kinetic__node-halo" />
        <circle cx={x} cy={y} r={index === focused ? 4.2 : 2.6} className="vl-kinetic__node-core" />
      </g>)}
    </g>
    <circle cx="450" cy="148" r="21" className="vl-kinetic__core-ring" />
    <circle cx="450" cy="148" r="4" className="vl-kinetic__core-dot" />
  </>;
}

function DecisionFigure({
  active, candles, support,
}: { active: number; candles?: Props["candles"] | undefined; support?: number | undefined }) {
  const all = candles ?? [];
  const valid = all.length === 3 && typeof support === "number" && Number.isFinite(support) &&
    all.every(c => [c.open, c.high, c.low, c.close].every(Number.isFinite));
  if (!valid || support == null) return null;

  // The chart never reveals a candle before its selected historical step.
  const step = Math.max(0, Math.min(2, active));
  const bars = all.slice(0, step + 1);
  const visibleValues = [support, ...bars.flatMap(c => [c.open, c.high, c.low, c.close])];
  const min = Math.min(...visibleValues);
  const band = Math.max(1, Math.max(...visibleValues) - min);
  const y = (price: number) => 231 - ((price - min) / band) * 160;
  const xs = [217, 450, 683];
  const closePoints = bars.map((c, index) => ({ x: xs[index]!, y: y(c.close) }));
  return <>
    <g className="vl-kinetic__grid">
      {[94, 142, 190, 238].map(yGrid => <path key={yGrid} d={"M113 " + yGrid + " H787"} />)}
      {xs.map(x => <path key={x} d={"M" + x + " 54 V252"} />)}
    </g>
    <g transform="translate(0 5)">
      <path d={"M111 " + y(support) + " H789"} className="vl-kinetic__boundary" strokeDasharray="7 8" />
      <path key={step} d={"M" + closePoints.map(({x,y:py}) => x + " " + py).join(" L")}
        className="vl-kinetic__trace vl-kinetic__price-trace" pathLength={1}/>
      {bars.map((c, index) => {
        const x = xs[index]!;
        const top = Math.min(y(c.open), y(c.close));
        const height = Math.max(2, Math.abs(y(c.open) - y(c.close)));
        return <g key={index} className={index === step ? "vl-kinetic__node is-active" : "vl-kinetic__node"}>
          <line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} className="vl-kinetic__wick" />
          <rect x={x - 12} y={top} width="24" height={height} rx="1.5"
            className="vl-kinetic__candle" data-direction={c.close >= c.open ? "up" : "down"}/>
          <circle cx={x} cy={y(c.close)} r={index === step ? 13 : 6} className="vl-kinetic__node-halo"/>
          <circle cx={x} cy={y(c.close)} r="3" className="vl-kinetic__node-core"/>
        </g>;
      })}
    </g>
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
  memory: ["DECISION NETWORK", "СЕТЬ РЕШЕНИЙ"],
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
      {kind === "decision" && <DecisionFigure active={active} candles={candles} support={support}/>}
      {kind === "risk" && <RiskFigure ratio={riskRatio} state={state}/>}
      {kind === "strategy" && <StrategyFigure active={active}/>}
      {kind === "eye" && <EyeFigure active={active}/>}
    </svg>
    <div className="vl-kinetic__baseline" aria-hidden="true"><span/><i/><span/></div>
  </div>;
}
