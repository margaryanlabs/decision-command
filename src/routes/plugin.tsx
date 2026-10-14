import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BarChart3, Calculator, Fingerprint, ShieldCheck, BookOpen, Layers, CheckCircle2, AlertTriangle, ExternalLink } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { VetoPluginMcpDiagnostics } from "@/components/public/veto-plugin-mcp-diagnostics";
import { VetoMcpSetup } from "@/components/public/veto-mcp-setup";
import { VetoPublicAssetEvidence } from "@/components/public/veto-public-asset-evidence";

export const Route = createFileRoute("/plugin")({
  head: () => ({ meta: [
    {title:"VETO for ChatGPT — Crypto Decision Intelligence | Margaryan Labs"},
    {name:"description",content:"Understand crypto trading risks with VETO's evidence-first research and transparent hypothetical trade calculations. Mobile-friendly ChatGPT plugin by Margaryan Labs."},
  ]}),
  component: VetoPlugin,
});

const functions = [
  { icon: Calculator, label:"01 / TRADE RISK", title:"Know your downside before the trade", description:"Explore LONG/SHORT entry, stop, size, fee and slippage assumptions. Estimate gross loss and account risk without an exchange login."},
  { icon: Layers, label:"02 / PORTFOLIO EXPOSURE", title:"See risk across positions", description:"Compare directional notionals, concentrations and hypothetical simultaneous stops across BTC, ETH and altcoins. Unknown costs stay unknown."},
  { icon: BarChart3, label:"03 / SCENARIO STRESS", title:"What if the market moves against you?", description:"Test explicit -10%, -5%, +5% or user-chosen shocks. See deterministic PnL scenarios, not predictions or probabilities."},
  { icon: ShieldCheck, label:"04 / PERPETUAL FUTURES", title:"Make leverage and funding visible", description:"Estimate indicative linear perpetual margin, stop exposure and user-assumed funding. Never fake a liquidation price."},
  { icon: BookOpen, label:"05 / JOURNAL DIAGNOSTICS", title:"Understand the trades you actually closed", description:"Review user-provided net PnLs: win rate, expectancy, profit factor and close-to-close drawdown where inputs are sufficient."},
  { icon: Fingerprint, label:"06 / EVIDENCE & THESIS", title:"Challenge the story, verify the source", description:"Separate published market-state freshness from price quotes and actionable signals. Missing evidence never becomes confidence."},
];
const risks = [
  "Any stop-based loss remains hypothetical. Fees and slippage are included only when supplied as assumptions; gaps, funding and liquidation need separate assessment.",
  "Market-state source health is not an exchange quote or verified BUY/SELL decision. This plugin bundles an optional remote read-only MCP server; the ChatGPT host may require an additional install/connection authorization.",
  "Public plugin publication requires independent OpenAI review and approval.",
];

function VetoPlugin() {
  return <main className="min-h-screen bg-[#060709] text-[#f6f7f8]">
    <PublicNav/>
    <section className="relative mx-auto max-w-[1180px] px-5 pb-12 pt-14 sm:px-9 md:pt-20">
      <div className="pointer-events-none absolute right-1/4 top-0 h-72 w-72 rounded-full bg-[#ff553d]/[.07] blur-[115px]" aria-hidden/>
      <div className="relative">
        <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.22em] text-[#ff725c]"><img src="/veto-mark.svg" alt="VETO icon" className="h-9 w-9 rounded-xl"/> MARGARYAN LABS / CHATGPT</div>
        <h1 className="mt-9 max-w-[930px] text-[clamp(3.3rem,9vw,8rem)] font-semibold leading-[.92] tracking-[-.075em]">Question the trade.<br/><span className="text-[#ff725c]">Protect the decision.</span></h1>
        <p className="mt-8 max-w-2xl text-base leading-8 text-white/65 sm:text-lg">VETO brings published, timestamped VETO market observations and crypto risk research into ChatGPT: Market Safety, directional model states, portfolio stress, position sizing and journal diagnostics. Version 0.9.4 bundles our remote read-only MCP endpoint. Host-side connection or approval may still be required; no exchange keys or local MCP setup.</p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link to="/risk-check" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#ff553d] px-5 py-3 text-sm font-bold text-[#101010]">Open free Decision Desk <ArrowRight className="h-4 w-4"/></Link>
          <a href="https://chatgpt.com/plugins/plugins_6accd8b07ef881918fa48749917949ad" rel="noopener noreferrer" target="_blank" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold">Open private ChatGPT preview <ArrowRight className="h-4 w-4"/></a>
          <Link to="/why-veto" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold">Explore full VETO <ExternalLink className="h-4 w-4"/></Link>
        </div>
        <p className="mt-4 max-w-2xl text-xs leading-6 text-white/45"><AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-[#ff725c]"/> Private developer preview. Not searchable in the public plugin directory yet. Public availability follows OpenAI approval and publication.</p>
      </div>
    </section>
    <section className="mx-auto max-w-[1180px] px-5 pb-20 sm:px-9">
      <div className="grid gap-3 md:grid-cols-2">
        {functions.map(f=><article key={f.label} className="rounded-2xl border border-white/10 bg-white/[.025] p-6 transition-colors hover:border-[#ff553d]/35 sm:p-8"><div className="flex items-center justify-between"><span className="text-[10px] font-bold tracking-[.18em] text-[#ff725c]">{f.label}</span><f.icon aria-hidden className="h-5 w-5 text-[#ff725c]"/></div><h2 className="mt-6 text-[25px] font-semibold tracking-[-.04em]">{f.title}</h2><p className="mt-3 text-sm leading-7 text-white/55">{f.description}</p></article>)}
      </div>
      <div className="mt-12 grid gap-5 rounded-2xl border border-white/10 bg-[#101217] p-6 lg:grid-cols-[.8fr_1.2fr] sm:p-8">
        <div><span className="text-[10px] font-bold tracking-[.2em] text-[#ff725c]">EXAMPLE / YOUR INPUT</span><h2 className="mt-5 text-3xl font-semibold tracking-[-.05em]">A real risk lab, not just a story.</h2><p className="mt-3 text-sm leading-7 text-white/55">BTC LONG · Entry $70,000 · Stop $68,000 · $1,000 notional · $5,000 equity.</p></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[["Stop distance","2.857%"],["Illustrative loss","$28.57"],["Account risk","0.571%"]].map(([title,value])=><div key={title} className="rounded-xl border border-white/10 bg-black/25 p-5"><p className="text-xs text-white/50">{title}</p><p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p></div>)}
          <div className="col-span-2 flex items-start gap-2 rounded-xl border border-[#ff553d]/15 bg-[#ff553d]/[.06] p-4 text-xs leading-6 text-white/65 sm:col-span-3"><Fingerprint className="mt-1 h-4 w-4 shrink-0 text-[#ff725c]"/> Hypothetical user-provided inputs only. These numbers are not a real VETO decision or a forecast.</div>
        </div>
      </div>
      <div className="mt-12 grid gap-6 rounded-2xl border border-white/10 p-6 sm:p-8 lg:grid-cols-[.7fr_1.3fr]">
        <div><Layers className="h-7 w-7 text-[#ff725c]"/><h2 className="mt-4 text-2xl font-semibold">Transparent by design.</h2></div>
        <div className="space-y-3">{risks.map(r=><p key={r} className="flex gap-3 text-sm leading-7 text-white/65"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#ff725c]"/>{r}</p>)}</div>
      </div>
      <VetoPublicAssetEvidence/>
      <VetoPluginMcpDiagnostics/>
      <VetoMcpSetup/>
      <footer className="mt-12 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/10 pt-6 text-xs text-white/55"><Link to="/plugin/privacy" className="hover:text-white">Privacy</Link><Link to="/plugin/terms" className="hover:text-white">Terms</Link><Link to="/plugin/support" className="hover:text-white">Support</Link><Link to="/" className="hover:text-white">VETO website</Link></footer>
    </section>
  </main>;
}
