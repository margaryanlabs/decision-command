import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowRight, ArrowLeft, Calculator, ShieldAlert, CircleCheck, Copy, BadgeHelp, Info } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { tradeRiskPreview, tradeRiskBudgetPreview } from "@/domain/veto-trade-risk-preview";
import { VetoRiskDeskExtras } from "@/components/public/veto-risk-desk-extras";

export const Route = createFileRoute("/risk-check")({
  head: () => ({ meta: [
    { title: "VETO Decision Desk — Free Crypto Risk, Scenarios & Portfolio Lab" },
    { name: "description", content: "Free VETO decision desk: risk-budget sizing, price-shock charts, multi-position stop risk and closed-trade journal diagnostics. No sign-in or exchange API connection." },
  ] }),
  component: RiskCheck,
});

type Fields = {
  side: "LONG" | "SHORT";
  entry: string; stop: string; target: string; positionUsd: string;
  accountEquityUsd: string; leverage: string; maxAccountRiskPct: string;
  estimatedRoundTripCostPct: string; maxNotionalUsd: string;
};
const initial: Fields = {
  side: "LONG", entry: "70000", stop: "68000", target: "74000",
  positionUsd: "1000", accountEquityUsd: "5000", leverage: "3",
  maxAccountRiskPct: "1", estimatedRoundTripCostPct: "0.2", maxNotionalUsd: "",
};
type NumberField = Exclude<keyof Fields, "side">;
const labels: Record<NumberField, string> = {
  entry: "Entry price ($)", stop: "Stop price ($)", target: "Target price ($) — optional",
  positionUsd: "Position notional ($)", accountEquityUsd: "Account equity ($)",
  leverage: "Leverage (x) — optional", maxAccountRiskPct: "Risk budget (% equity)",
  estimatedRoundTripCostPct: "Estimated round-trip costs (%) — optional",
  maxNotionalUsd: "Position ceiling ($) — optional",
};
const money = (n: number | null | undefined) =>
  typeof n === "number" && Number.isFinite(n)
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n)
    : "Not calculated";
const percent = (n: number | null | undefined) =>
  typeof n === "number" && Number.isFinite(n) ? n.toFixed(3) + "%" : "Not calculated";
function NumericField({ id, fields, onChange, help }: {
  id: NumberField; fields: Fields; onChange: (key: NumberField, value: string) => void; help?: string | undefined;
}) {
  return <label htmlFor={"veto-" + id} className="block min-w-0">
    <span className="mb-2 block text-[11px] font-semibold tracking-[.04em] text-white/65">{labels[id]}</span>
    <input id={"veto-" + id} name={id} type="number" inputMode="decimal" step="any"
      value={fields[id]} onChange={event => onChange(id, event.currentTarget.value)}
      className="h-12 w-full min-w-0 rounded-xl border border-white/[.13] bg-[#0d1014] px-4 text-base text-white outline-none transition-colors focus:border-[#ff725c] focus-visible:ring-2 focus-visible:ring-[#ff725c]/30"
      placeholder="Optional" />
    {help ? <span className="mt-1 block text-[10px] leading-5 text-white/40">{help}</span> : null}
  </label>;
}
function Metric({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return <div className={`rounded-[18px] border p-4 sm:p-5 ${emphasis ? "border-[#ff553d]/35 bg-[#ff553d]/[.055]" : "border-white/[.08] bg-white/[.025]"}`}>
    <div className="text-[11px] leading-5 text-white/50">{label}</div>
    <div className={`mt-3 break-words text-[clamp(1.35rem,2.5vw,2rem)] font-semibold tracking-[-.045em] tabular-nums ${emphasis ? "text-[#ff7965]" : "text-white"}`}>{value}</div>
  </div>;
}
export function RiskCheck() {
  const [mode, setMode] = useState<"check" | "budget">("check");
  const [fields, setFields] = useState<Fields>(initial);
  const [copied, setCopied] = useState(false);
  const onChange = (key: NumberField, value: string) => {
    setFields(prev => ({ ...prev, [key]: value }));
    setCopied(false);
  };
  const required = (key: NumberField) => fields[key].trim() === "" ? NaN : Number(fields[key]);
  const optional = (key: NumberField) => fields[key].trim() === "" ? undefined : Number(fields[key]);
  const preview = useMemo(() => tradeRiskPreview({
    side: fields.side, entry: required("entry"), stop: required("stop"),
    target: optional("target"), positionUsd: required("positionUsd"),
    accountEquityUsd: optional("accountEquityUsd"), leverage: optional("leverage"),
    maxAccountRiskPct: optional("maxAccountRiskPct"),
    estimatedRoundTripCostPct: optional("estimatedRoundTripCostPct"),
  }), [fields]);
  const budget = useMemo(() => tradeRiskBudgetPreview({
    side: fields.side, entry: required("entry"), stop: required("stop"),
    accountEquityUsd: required("accountEquityUsd"),
    riskBudgetPct: required("maxAccountRiskPct"), maxNotionalUsd: optional("maxNotionalUsd"),
    estimatedRoundTripCostPct: optional("estimatedRoundTripCostPct"),
  }), [fields]);
  const valid = mode === "check" ? preview !== null : budget !== null;
  const observedRisk = preview?.accountRiskIncludingCostsPct ?? preview?.accountRiskPct ?? null;
  const limit = required("maxAccountRiskPct");
  const overLimit = mode === "check" && observedRisk !== null && Number.isFinite(limit) && observedRisk > limit;
  const canCopy = valid;
  async function copySummary() {
    if (!canCopy) return;
    const value = mode === "check"
      ? `VETO hypothetical trade check (USER INPUT; NOT LIVE)\n${fields.side}, entry $${fields.entry}, stop $${fields.stop}, target $${fields.target || "not set"}, position notional $${fields.positionUsd}.\nGross stop loss ${money(preview?.estimatedStopLossUsd)}, illustrative loss incl. entered costs ${money(preview?.estimatedTotalLossUsd)}, equity risk including costs ${percent(preview?.accountRiskIncludingCostsPct)}, gross R:R ${preview?.riskRewardRatio ?? "unknown"} and net R:R ${preview?.netRiskRewardRatio ?? "unknown"}.\nAssumed round-trip cost ${fields.estimatedRoundTripCostPct || "not provided"}%. No live source or trade approval; fees, slippage, funding, gaps and liquidation may differ.`
      : `VETO hypothetical risk budget (USER INPUT; NOT LIVE)\n${fields.side}, entry $${fields.entry}, stop $${fields.stop}, account equity $${fields.accountEquityUsd}, risk budget ${fields.maxAccountRiskPct}%.\nRisk budget ${money(budget?.requestedRiskBudgetUsd)}, indicative notional ceiling ${money(budget?.hypotheticalNotionalCeilingUsd)}. Assumed round-trip cost ${fields.estimatedRoundTripCostPct || "not provided"}%. No trade authorization or venue margin calculation.`;
    try { await navigator.clipboard.writeText(value); setCopied(true); }
    catch { setCopied(false); }
  }
  return <main className="min-h-screen bg-[#060709] text-[#f5f6f8]">
    <PublicNav />
    <div className="mx-auto max-w-[1240px] px-4 pb-24 pt-11 sm:px-8 sm:pt-16">
      <Link to="/plugin" className="inline-flex min-h-10 items-center gap-2 text-xs text-white/55 hover:text-white"><ArrowLeft className="size-4" /> VETO for ChatGPT</Link>
      <header className="mt-7 max-w-4xl">
        <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[.21em] text-[#ff725c]"><img src="/veto-mark.svg" alt="VETO logo" className="size-9 rounded-xl" /> VETO / OPEN RISK LAB</div>
        <h1 className="mt-6 text-[clamp(2.9rem,7vw,6.3rem)] font-semibold leading-[.97] tracking-[-.065em]">Know the risk <span className="text-[#ff725c]">before the trade.</span></h1>
        <p className="mt-5 max-w-2xl text-sm leading-7 text-white/60 sm:text-base">Test a hypothetical trade, simulate price shocks, inspect portfolio exposure and review closed-trade statistics. Uses VETO\'s existing deterministic risk arithmetic locally in your browser. No login, exchange connection or real-market feed.</p>\n        <a href="#decision-desk" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#ff553d]/40 bg-[#ff553d]/[.07] px-4 text-xs font-semibold text-[#ff866f] hover:bg-[#ff553d]/[.13]">Explore advanced Decision Desk <ArrowRight className="h-4 w-4"/></a>
      </header>
      <div className="mt-10 grid items-start gap-5 lg:grid-cols-[.9fr_1.1fr]">
        <section className="rounded-[24px] border border-white/[.09] bg-[#101217] p-5 sm:p-7" aria-label="Trade risk inputs">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#060709] p-1.5" role="group" aria-label="Choose calculator mode">
            <button type="button" aria-pressed={mode === "check"} onClick={() => { setMode("check"); setCopied(false); }}
              className={`min-h-11 rounded-lg px-2 text-xs font-semibold transition-colors ${mode === "check" ? "bg-[#ff553d] text-black" : "text-white/55 hover:text-white"}`}>Check a trade</button>
            <button type="button" aria-pressed={mode === "budget"} onClick={() => { setMode("budget"); setCopied(false); }}
              className={`min-h-11 rounded-lg px-2 text-xs font-semibold transition-colors ${mode === "budget" ? "bg-[#ff553d] text-black" : "text-white/55 hover:text-white"}`}>Size by risk</button>
          </div>
          <div className="mt-6 flex items-center justify-between gap-3"><span className="text-xs font-semibold text-white/65">Direction</span><div className="flex gap-2">{(["LONG","SHORT"] as const).map(side => <button type="button" key={side} aria-pressed={fields.side === side} onClick={() => { setFields(x => ({...x,side}));setCopied(false); }} className={`min-h-10 min-w-[78px] rounded-xl border px-3 text-xs font-bold ${fields.side===side ? "border-[#ff725c] bg-[#ff553d]/15 text-[#ff8b79]" : "border-white/15 text-white/55"}`}>{side}</button>)}</div></div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <NumericField id="entry" fields={fields} onChange={onChange} />
            <NumericField id="stop" fields={fields} onChange={onChange} help={fields.side === "LONG" ? "For LONG, stop must be below entry." : "For SHORT, stop must be above entry."} />
            {mode === "check" ? <>
              <NumericField id="target" fields={fields} onChange={onChange} />
              <NumericField id="positionUsd" fields={fields} onChange={onChange} help="Total position value, NOT initial margin." />
            </> : null}
            <NumericField id="accountEquityUsd" fields={fields} onChange={onChange} help={mode === "check" ? "Optional if you only need dollar loss." : undefined} />
            <NumericField id="maxAccountRiskPct" fields={fields} onChange={onChange} help={mode === "check" ? "Optional comparison, not VETO admission." : "Required in this mode; set your own risk budget."} />
            {mode === "check" ? <NumericField id="leverage" fields={fields} onChange={onChange} help="Used for an initial-margin illustration, not liquidation." /> : <NumericField id="maxNotionalUsd" fields={fields} onChange={onChange} />}
            <NumericField id="estimatedRoundTripCostPct" fields={fields} onChange={onChange} help="Example 0.2% is your assumption, NOT an exchange quote."/>
          </div>
          <div className="mt-6 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[.025] p-4 text-xs leading-6 text-white/55"><Info className="mt-1 size-4 shrink-0 text-[#ff725c]"/> Demonstration values are hypothetical. Change every value to match your scenario. No information is submitted to VETO's servers by this calculator.</div>
        </section>
        <section className="rounded-[24px] border border-white/[.09] bg-[#101217] p-5 sm:p-7" aria-live="polite" aria-label="Hypothetical risk results">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><div className="text-[10px] font-bold uppercase tracking-[.18em] text-[#ff725c]">PRE-TRADE REVIEW / NO LIVE SIGNAL</div><h2 className="mt-3 text-2xl font-semibold tracking-[-.04em]">{mode === "check" ? "Your risk breakdown" : "Your notional ceiling"}</h2></div>
            <Calculator className="size-7 text-[#ff725c]" aria-hidden="true"/>
          </div>
          {!valid ? <div role="alert" className="mt-7 flex items-start gap-3 rounded-xl border border-[#ff553d]/25 bg-[#ff553d]/[.06] p-5 text-sm leading-7 text-white/80"><ShieldAlert className="mt-1 size-5 shrink-0 text-[#ff725c]"/> Check numeric inputs. LONG requires stop below entry; SHORT requires stop above entry. A target must be on the profitable side. Required values must be positive and costs must be 0–20%.</div> : mode === "check" && preview ? <>
            <div className="mt-7 grid grid-cols-2 gap-3">
              <Metric label="Gross stop-based loss" value={money(preview.estimatedStopLossUsd)} emphasis />
              <Metric label="Loss with assumed costs" value={money(preview.estimatedTotalLossUsd)} />
              <Metric label="Account risk incl. costs" value={percent(preview.accountRiskIncludingCostsPct)} />
              <Metric label="Stop distance" value={percent(preview.stopDistancePct)} />
              <Metric label="Gross reward / risk" value={preview.riskRewardRatio === null ? "Not calculated" : preview.riskRewardRatio.toFixed(2) + "×"} />
              <Metric label="Net reward / risk" value={preview.netRiskRewardRatio === null ? "Not calculated" : preview.netRiskRewardRatio.toFixed(2) + "×"} />
            </div>
            {observedRisk !== null && Number.isFinite(limit) && limit > 0 ? <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-5">
              <div className="flex items-center justify-between gap-3 text-xs"><span className="text-white/65">Illustrative account risk vs your budget</span><span className={overLimit ? "font-semibold text-[#ff725c]" : "font-semibold text-[#9de3b5]"}>{percent(observedRisk)} / {percent(limit)}</span></div>
              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${overLimit ? "bg-[#ff553d]" : "bg-[#6cae85]"}`} style={{width: Math.min(100, Math.max(0,observedRisk / limit * 100)) + "%"}} /></div>
              <p className="mt-3 text-xs leading-6 text-white/50">{overLimit ? "The example exceeds your entered risk budget. This is NOT trade approval." : "Within your entered arithmetic budget before unmodeled risks; this is NOT trade approval."}</p>
            </div> : null}
            <div className="mt-5 text-xs leading-6 text-white/50">Estimated margin: {money(preview.estimatedInitialMarginUsd)}. Liquidation is not calculated. Slippage, gaps, funding and exchange rules can increase losses beyond the estimate.</div>
          </> : budget ? <>
            <div className="mt-7 grid grid-cols-2 gap-3">
              <Metric label="Your stated risk budget" value={money(budget.requestedRiskBudgetUsd)} />
              <Metric label="Hypothetical notional ceiling" value={money(budget.hypotheticalNotionalCeilingUsd)} emphasis />
              <Metric label="Stop distance" value={percent(budget.stopDistancePct)} />
              <Metric label="Costs included?" value={budget.costsIncluded ? "User estimate" : "Not specified"} />
            </div>
            <p className="mt-6 text-sm leading-7 text-white/55">This is a mathematical ceiling based on the assumptions you entered, not a suggested trade size or a venue margin requirement. Do not use it for real execution without independently verifying conditions.</p>
          </> : null}
          <div className="mt-8 rounded-xl border border-[#ff553d]/20 bg-[#ff553d]/[.045] p-4 text-xs leading-6 text-white/65"><ShieldAlert className="mr-2 inline size-4 text-[#ff725c]"/> VETO cannot authorize trading from an illustrative calculation. No live prices, predictive edge, margin maintenance, liquidation protection or guaranteed stop fill.</div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={copySummary} disabled={!canCopy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#ff553d] px-4 text-xs font-bold text-black disabled:cursor-not-allowed disabled:opacity-40"><Copy className="size-4"/>{copied ? "Copied" : "Copy for ChatGPT"}</button>
            <a href="https://chatgpt.com/plugins/plugins_6accd8b07ef881918fa48749917949ad" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-semibold">Open VETO plugin <ArrowRight className="size-4"/></a>
          </div>
          <p className="mt-4 text-xs leading-6 text-white/45"><BadgeHelp className="mr-1 inline size-3.5"/> Copy the scenario, then paste it into ChatGPT for a second opinion. Private plugin access is separate.</p>
        </section>
      </div>
      <VetoRiskDeskExtras />
      <div className="mt-8 flex items-start gap-3 text-xs leading-6 text-white/45"><CircleCheck className="mt-1 size-4 shrink-0 text-[#ff725c]"/> Deterministic calculations with no local storage, no accounts, no exchange connections, and no order execution. VETO by Margaryan Labs.</div>
    </div>
  </main>;
}
