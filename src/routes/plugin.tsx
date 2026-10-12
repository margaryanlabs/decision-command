import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BarChart3, Calculator, Fingerprint, ShieldCheck, BookOpen, Layers, CheckCircle2, AlertTriangle, ExternalLink } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";

export const Route = createFileRoute("/plugin")({
  head: () => ({ meta: [
    {title:"VETO for ChatGPT — Crypto Decision Intelligence | Margaryan Labs"},
    {name:"description",content:"Understand crypto trading risks with VETO's evidence-first research and transparent hypothetical trade calculations. Mobile-friendly ChatGPT plugin by Margaryan Labs."},
  ]}),
  component: VetoPlugin,
});

const functions = [
  { icon: Calculator, label:"01 / RISK CHECK", title:"Check a trade before risking capital", description:"Enter LONG or SHORT, entry, stop and USD notional. See hypothetical loss, stop distance and optional account-risk ratio. No broker access required."},
  { icon: BarChart3, label:"02 / THESIS REVIEW", title:"Challenge your market thesis", description:"Separate observed facts from assumptions, identify missing confirmation and specify what would invalidate a crypto trade idea."},
  { icon: BookOpen, label:"03 / SOURCE CONTEXT", title:"Inspect research provenance", description:"Browse timestamped public VETO research and configured coverage without confusing old observations with live trade decisions."},
  { icon: ShieldCheck, label:"04 / SAFETY FIRST", title:"Know exactly what is unavailable", description:"Unverified or stale market evidence remains unavailable. The ChatGPT plugin never places trades, moves funds or claims a guaranteed win rate."},
];
const risks = [
  "Your stop-based loss excludes fees, funding, slippage, gaps and liquidation.",
  "The current plugin does not provide verified live VETO BUY/SELL/WAIT decisions.",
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
        <p className="mt-8 max-w-2xl text-base leading-8 text-white/65 sm:text-lg">VETO brings evidence-aware cryptocurrency research and clear pre-trade risk arithmetic into ChatGPT. Designed for mobile, web and desktop without requiring a local MCP server.</p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link to="/risk-check" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#ff553d] px-5 py-3 text-sm font-bold text-[#101010]">Try free risk check <ArrowRight className="h-4 w-4"/></Link>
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
        <div><span className="text-[10px] font-bold tracking-[.2em] text-[#ff725c]">EXAMPLE / YOUR INPUT</span><h2 className="mt-5 text-3xl font-semibold tracking-[-.05em]">Know the numbers before the narrative.</h2><p className="mt-3 text-sm leading-7 text-white/55">BTC LONG · Entry $70,000 · Stop $68,000 · $1,000 notional · $5,000 equity.</p></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[["Stop distance","2.857%"],["Illustrative loss","$28.57"],["Account risk","0.571%"]].map(([title,value])=><div key={title} className="rounded-xl border border-white/10 bg-black/25 p-5"><p className="text-xs text-white/50">{title}</p><p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p></div>)}
          <div className="col-span-2 flex items-start gap-2 rounded-xl border border-[#ff553d]/15 bg-[#ff553d]/[.06] p-4 text-xs leading-6 text-white/65 sm:col-span-3"><Fingerprint className="mt-1 h-4 w-4 shrink-0 text-[#ff725c]"/> Hypothetical user-provided inputs only. These numbers are not a real VETO decision or a forecast.</div>
        </div>
      </div>
      <div className="mt-12 grid gap-6 rounded-2xl border border-white/10 p-6 sm:p-8 lg:grid-cols-[.7fr_1.3fr]">
        <div><Layers className="h-7 w-7 text-[#ff725c]"/><h2 className="mt-4 text-2xl font-semibold">Transparent by design.</h2></div>
        <div className="space-y-3">{risks.map(r=><p key={r} className="flex gap-3 text-sm leading-7 text-white/65"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#ff725c]"/>{r}</p>)}</div>
      </div>
      <footer className="mt-12 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/10 pt-6 text-xs text-white/55"><Link to="/plugin/privacy" className="hover:text-white">Privacy</Link><Link to="/plugin/terms" className="hover:text-white">Terms</Link><Link to="/plugin/support" className="hover:text-white">Support</Link><Link to="/" className="hover:text-white">VETO website</Link></footer>
    </section>
  </main>;
}
