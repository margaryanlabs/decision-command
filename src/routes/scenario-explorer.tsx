import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ChartNoAxesCombined, Info, RotateCcw, ShieldAlert, Sparkles } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";

export const Route = createFileRoute("/scenario-explorer")({
  head: () => ({
    meta: [
      { title: "VETO Scenario Explorer — Interactive Risk Simulation" },
      { name: "description", content: "Explore hypothetical price paths, position risk, stop-loss and friction in a private, browser-only learning lab. No live prices, signals or orders." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ScenarioExplorer,
});

type Direction = "LONG" | "SHORT";
type Preset = "stress" | "range" | "rally";
const PRESETS: Record<Preset, { label: string; ending: number; amplitude: number; explanation: string }> = {
  stress: { label: "Drawdown", ending: -12, amplitude: 4.3, explanation: "A hypothetical sharp drawdown tests whether your loss budget survives a fast move. Gaps can bypass stops." },
  range: { label: "Sideways", ending: 1, amplitude: 2.7, explanation: "Sideways movement can create noise and execution costs without meaningful direction." },
  rally: { label: "Rally", ending: 12, amplitude: 3.7, explanation: "An upward move helps compare upside with planned downside; it is not a price forecast." },
};
const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);
const pct = (n: number) => (n >= 0 ? "+" : "") + n.toFixed(2) + "%";
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function LabSlider({ id, label, value, min, max, step, unit = "", onChange }: {
  id: string; label: string; value: number; min: number; max: number; step: number;
  unit?: string; onChange: (next: number) => void;
}) {
  return (
    <label className="block rounded-2xl border border-white/10 bg-white/[.025] p-4" htmlFor={id}>
      <span className="flex items-center justify-between gap-2 text-xs text-white/65">
        <span>{label}</span><strong className="font-semibold tabular-nums text-white">{value.toLocaleString("en-US")}{unit}</strong>
      </span>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        className="mt-4 h-2 w-full cursor-pointer accent-[#e6ab72]" />
      <span className="mt-1 flex justify-between text-[10px] text-white/35"><span>{min}{unit}</span><span>{max.toLocaleString("en-US")}{unit}</span></span>
    </label>
  );
}
function Stat({ title, value, note, warn = false }: { title: string; value: string; note: string; warn?: boolean }) {
  return <div className="rounded-2xl border border-white/10 bg-[#151a21] p-4">
    <div className="text-[11px] uppercase tracking-[.13em] text-white/45">{title}</div>
    <div className={warn ? "mt-3 text-2xl font-semibold tabular-nums text-[#f6a28c]" : "mt-3 text-2xl font-semibold tabular-nums text-[#f5eee7]"}>{value}</div>
    <p className="mt-2 text-[11px] leading-5 text-white/45">{note}</p>
  </div>;
}

function ScenarioExplorer() {
  const [direction, setDirection] = useState<Direction>("LONG");
  const [preset, setPreset] = useState<Preset>("stress");
  const [equity, setEquity] = useState(10000);
  const [notional, setNotional] = useState(2500);
  const [stopDistance, setStopDistance] = useState(4);
  const [riskBudget, setRiskBudget] = useState(1);
  const [cost, setCost] = useState(0.2);
  const [leverage, setLeverage] = useState(3);
  const [selected, setSelected] = useState(40);
  const [showBand, setShowBand] = useState(true);
  const profile = PRESETS[preset];
  const series = useMemo(() => Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const noise = Math.sin(t * Math.PI * 8) * Math.sin(t * Math.PI) * profile.amplitude;
    const shock = profile.ending * t + noise;
    return { i, shock, x: 28 + t * 584, y: clamp(167 - shock * 5.2, 19, 316) };
  }), [profile]);
  const point = series[selected] ?? series[40]!;
  const sign = direction === "LONG" ? 1 : -1;
  const pnl = notional * (point.shock * sign - cost) / 100;
  const stopLoss = notional * (stopDistance + cost) / 100;
  const stopRiskPct = 100 * stopLoss / equity;
  const budgetUsd = equity * riskBudget / 100;
  const suggestedMaxNotional = budgetUsd / ((stopDistance + cost) / 100);
  const stopHit = point.shock * sign <= -stopDistance;
  const verdict = stopRiskPct > riskBudget ? "VETO" : "REVIEW";
  const lossAtSelected = pnl < 0 ? Math.abs(pnl) : 0;
  const stopLineY = clamp(167 + stopDistance * sign * 5.2, 19, 316);
  function reset() {
    setDirection("LONG"); setPreset("stress"); setEquity(10000); setNotional(2500);
    setStopDistance(4); setRiskBudget(1); setCost(0.2); setLeverage(3);
    setSelected(40); setShowBand(true);
  }

  return <main className="min-h-dvh overflow-x-hidden bg-[#070a0f] text-[#f4eee6]">
    <PublicNav />
    <div className="pointer-events-none absolute inset-x-0 top-16 h-[460px] bg-[radial-gradient(ellipse_at_60%_10%,rgba(204,123,82,.14),transparent_58%)]" aria-hidden="true" />
    <div className="relative mx-auto max-w-[1400px] px-4 pb-24 pt-8 sm:px-8">
      <Link to="/experience-lab" className="inline-flex min-h-10 items-center gap-2 text-xs text-white/55 hover:text-white"><ArrowLeft size={15} /> Experience Lab</Link>
      <header className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[800px]">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.22em] text-[#deb07f]"><Sparkles size={14} /> VETO / WHAT-IF LAB 01</p>
          <h1 className="mt-4 text-[clamp(2.8rem,6.8vw,6.7rem)] font-semibold leading-[.99] tracking-[-.065em]">See the risk <em className="font-normal text-[#e3a46d]">before</em> the move.</h1>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-white/55 sm:text-base">Move through a synthetic market path, stress your position and inspect the cost of being wrong. Entirely local. No exchange connections, order execution or live price data.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border border-[#d6a36d]/30 bg-[#d6a36d]/10 px-4 py-2 text-xs font-semibold text-[#e5ba8f]">SYNTHETIC · EDUCATIONAL</span>
          <button type="button" onClick={reset} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 px-4 text-xs text-white/75 hover:bg-white/10"><RotateCcw size={13} /> Reset</button>
        </div>
      </header>

      <div className="mt-9 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(315px,0.85fr)]">
        <section className="min-w-0 overflow-hidden rounded-[28px] border border-white/10 bg-[#10151d] p-4 shadow-[0_24px_90px_rgba(0,0,0,.32)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-[#e3b58d]"><ChartNoAxesCombined size={17}/> Synthetic market</div>
              <h2 className="mt-2 text-xl font-medium tracking-tight">Scenario price path</h2>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Market scenario">
              {(["stress", "range", "rally"] as const).map(key => (
                <button key={key} type="button" aria-pressed={preset === key}
                  onClick={() => { setPreset(key); setSelected(40); }}
                  className={preset === key ? "min-h-10 rounded-xl border border-[#e0a26d] bg-[#dd9f65]/15 px-3 text-xs font-semibold text-[#f3c8a4]" : "min-h-10 rounded-xl border border-white/10 px-3 text-xs text-white/60 hover:text-white"}>
                  {PRESETS[key].label}
                </button>
              ))}
            </div>
          </div>
          <div className="relative mt-5 overflow-hidden rounded-2xl border border-white/[.07] bg-[#0b0f16] p-3 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div><p className="text-[10px] uppercase tracking-widest text-white/40">Move at selected moment</p>
                <div className="mt-1 text-3xl font-semibold tabular-nums">{pct(point.shock)}</div></div>
              <label className="flex items-center gap-2 text-xs text-white/60">
                <input type="checkbox" checked={showBand} onChange={(e) => setShowBand(e.currentTarget.checked)} className="accent-[#dca67b]" /> Show stop boundary
              </label>
            </div>
            <svg viewBox="0 0 640 340" role="img" aria-label="Synthetic price movement chart; select a point or use the timeline slider below" className="mt-3 h-auto w-full">
              <defs>
                <linearGradient id="veto-scenario-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#dfab79" stopOpacity=".27"/><stop offset="100%" stopColor="#dfab79" stopOpacity="0"/></linearGradient>
              </defs>
              {[-20,-10,0,10,20].map(v => <g key={v}>
                <line x1="28" x2="612" y1={167 - v * 5.2} y2={167 - v * 5.2} stroke="#fff" strokeOpacity={v === 0 ? ".2" : ".06"} strokeDasharray={v === 0 ? "4 4" : undefined}/>
                <text x="6" y={171 - v * 5.2} fontSize="10" fill="#a8a9ae">{v > 0 ? "+" : ""}{v}%</text>
              </g>)}
              {showBand && <g><line x1="28" x2="612" y1={stopLineY} y2={stopLineY} stroke="#ee827a" strokeDasharray="7 6" strokeWidth="1.5"/><text x="505" y={stopLineY - 8} fontSize="11" fill="#f19c8e">STOP LEVEL</text></g>}
              <path d={"M28 167 L" + series.map(p => String(p.x) + " " + String(p.y)).join(" L") + " L612 320 L28 320 Z"} fill="url(#veto-scenario-fill)"/>
              <polyline points={series.map(p => String(p.x) + "," + String(p.y)).join(" ")} fill="none" stroke="#efc292" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
              <line x1={point.x} x2={point.x} y1="17" y2="321" stroke="#fff" strokeOpacity=".18" strokeDasharray="4 6"/>
              {series.filter(p => p.i % 4 === 0).map(p => <circle key={p.i} cx={p.x} cy={p.y} r={p.i === selected ? 8 : 7} fill={p.i === selected ? "#ffe0bc" : "transparent"} stroke={p.i === selected ? "#efc292" : "transparent"} strokeWidth="3" role="button" tabIndex={0} aria-label={"Inspect moment " + p.i}
                onClick={() => setSelected(p.i)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(p.i); } }} className="cursor-pointer focus:outline-none" />)}
              <circle cx={point.x} cy={point.y} r="4" fill="#1d2023"/>
              <circle cx={point.x} cy={point.y} r="3" fill="#ffe0bc"/>
              <text x="28" y="335" fontSize="11" fill="#8a939f">START</text><text x="573" y="335" fontSize="11" fill="#8a939f">END</text>
            </svg>
            <LabSlider id="veto-timeline" label="Explore the timeline" value={selected} min={0} max={40} step={1} onChange={setSelected} unit="/40" />
          </div>
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[.025] p-4 text-sm leading-6 text-white/60">
            <Info className="mt-1 shrink-0 text-[#efbd91]" size={18}/>
            <p>{profile.explanation} {stopHit ? "This snapshot is beyond the configured stop boundary, but the calculation does NOT model whether or where a real stop would fill." : "The shown P&L assumes a hypothetical mark at the selected point and excludes funding, liquidation and gap fills."}</p>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3" aria-live="polite">
            <Stat title="Marked P&L after costs" value={money(pnl)} note="Hypothetical mark-to-market, not realized." warn={pnl < 0}/>
            <Stat title="Planned stop loss + costs" value={money(stopLoss)} note="Ideal fill assumption; actual loss can be greater." warn />
            <Stat title="Risk of equity" value={stopRiskPct.toFixed(2) + "%"} note={stopRiskPct > riskBudget ? "Exceeds your chosen budget." : "Within your stated hypothetical budget."} warn={stopRiskPct > riskBudget}/>
          </div>
        </section>

        <aside className="min-w-0 rounded-[28px] border border-white/10 bg-[#11151b] p-4 sm:p-6" aria-label="Scenario controls">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#deb07f]">Control room</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">Your assumptions</h2></div>
            <div className="flex rounded-xl border border-white/10 bg-[#090e14] p-1">
              {(["LONG", "SHORT"] as const).map(s => <button key={s} type="button" aria-pressed={direction === s} onClick={() => setDirection(s)}
                className={direction === s ? "rounded-lg bg-[#deab79] px-3 py-2 text-xs font-bold text-black" : "rounded-lg px-3 py-2 text-xs text-white/60"}>{s}</button>)}
            </div>
          </div>
          <div className="mt-6 grid gap-3">
            <LabSlider id="veto-equity" label="Account equity" value={equity} min={1000} max={50000} step={500} unit=" USD" onChange={setEquity}/>
            <LabSlider id="veto-notional" label="Position notional" value={notional} min={250} max={25000} step={250} unit=" USD" onChange={setNotional}/>
            <div className="grid grid-cols-2 gap-3">
              <LabSlider id="veto-stop" label="Stop distance" value={stopDistance} min={0.5} max={15} step={0.5} unit="%" onChange={setStopDistance}/>
              <LabSlider id="veto-budget" label="Risk budget" value={riskBudget} min={0.25} max={5} step={0.25} unit="%" onChange={setRiskBudget}/>
              <LabSlider id="veto-cost" label="Round-trip costs" value={cost} min={0} max={2} step={0.05} unit="%" onChange={setCost}/>
              <LabSlider id="veto-leverage" label="Leverage (margin only)" value={leverage} min={1} max={20} step={1} unit="x" onChange={setLeverage}/>
            </div>
          </div>
          <section className="mt-5 rounded-2xl border border-[#e4ae79]/25 bg-[#e4ae79]/[.07] p-5" aria-live="polite">
            <div className="flex items-center justify-between gap-3"><span className="text-xs uppercase tracking-[.14em] text-[#f1bf98]">Hypothetical decision</span><span className={verdict === "VETO" ? "rounded-lg bg-[#ef877b]/15 px-3 py-1 text-xs font-bold text-[#ffb4a6]" : "rounded-lg bg-[#dec08d]/15 px-3 py-1 text-xs font-bold text-[#edd2a5]"}>{verdict}</span></div>
            <h3 className="mt-3 text-lg font-semibold">{verdict === "VETO" ? "Over your loss budget" : "Budget check passed"}</h3>
            <p className="mt-2 text-sm leading-6 text-white/60">{verdict === "VETO" ? "Reduce notional or tighten assumptions before continuing any independent analysis." : "REVIEW is not a trading permission or an indication that the strategy is profitable."}</p>
            <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs text-white/60">
              <div className="flex justify-between gap-3"><span>Risk budget</span><strong className="tabular-nums text-white">{money(budgetUsd)}</strong></div>
              <div className="flex justify-between gap-3"><span>Max ideal notional at stop</span><strong className="tabular-nums text-white">{money(suggestedMaxNotional)}</strong></div>
              <div className="flex justify-between gap-3"><span>Initial margin illustration</span><strong className="tabular-nums text-white">{money(notional / leverage)}</strong></div>
              <div className="flex justify-between gap-3"><span>Loss at selected mark</span><strong className="tabular-nums text-white">{money(lossAtSelected)}</strong></div>
            </div>
          </section>
          <div className="mt-5 flex items-start gap-3 text-xs leading-6 text-white/45"><ShieldAlert size={18} className="mt-1 shrink-0 text-[#d7a479]"/> No live market inputs. The simulator omits exchange-specific liquidation, slippage, funding, taxes and gap risk. Stops are not guaranteed. No investment advice.</div>
          <Link to="/risk-check" className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#e1ad7e] px-5 text-sm font-semibold text-[#111015] hover:bg-[#f6c798]">Open deterministic Risk Check <ArrowRight size={16}/></Link>
        </aside>
      </div>
    </div>
  </main>;
}
