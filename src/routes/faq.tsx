import { VetoSupportCenter } from "@/components/charts/support/veto-support-center";
import { createFileRoute, Link } from "@tanstack/react-router";
import { HelpCircle, ShieldCheck, Sparkles } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";

export const Route = createFileRoute("/faq")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({ meta: [
    { title: "FAQ — VETO" },
    { name: "description", content: "Straight answers about what VETO is, what it is not, how setup works and what buyers get." },
  ]}),
  component: import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? () => <VetoSupportCenter view="faq"/> : FaqPage,
});

const faqs = [
  ["Is VETO a signal service?", "No. VETO is a broader decision-intelligence system. It observes live market state, governs capital admission, can refuse risk, supports controlled paper execution, preserves Decision Memory and learns from measured outcomes."],
  ["Why not just use ChatGPT?", "General AI can explain a thesis. VETO is built around observed market evidence, explicit risk policy, portfolio constraints, deterministic gates, execution authority, Decision Memory and outcome tracking."],
  ["Why not just use TradingView?", "Chart platforms are excellent for seeing markets. VETO connects market intelligence to capital permission, portfolio context, controlled execution and post-decision learning."],
  ["Do I need to connect an exchange first?", "No. The fastest path is risk policy → first BTC verdict. Read-only portfolio context is optional and can be added later."],
  ["Does VETO place trades for me?", "VETO includes a fail-closed paper-execution agent. It can receive paper authority only after its gates pass. Guarded live execution remains physically locked until live transport, reconciliation and server-side controls are proven production-safe."],
  ["What does the $99 launch price include?", "The current My VETO Pro offer includes deep evidence and Kronos, private risk policy, portfolio-aware admission, Decision Memory and replay, alerts, playbooks and the governed VETO paper-execution agent."],
  ["Does VETO guarantee better returns?", "No. VETO does not promise returns, alpha, win rate or loss prevention. It is designed to make the decision process explicit, reviewable and harder to bypass."],
  ["Who is VETO for?", "Active discretionary traders, systematic or semi-systematic traders, portfolio-aware operators and professional desks that already have opinions but want stronger permissioning."],
];

function FaqPage() {
  return <main className="veto-faq-page min-h-screen bg-[#050608] text-foreground">
    <PublicNav />

    <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8 lg:py-24">
      <div className="max-w-4xl">
        <div className="veto-eyebrow">VETO / BUYER FAQ</div>
        <h1 className="veto-section-title mt-6 text-[clamp(3rem,7vw,6.5rem)] font-semibold">Know what you are buying before you create an account.</h1>
        <p className="mt-6 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-base">No hype, no performance promises and no fake institutional claims. These are the practical answers a buyer should have before entering the product.</p>
        <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold"><Link to="/why-veto" className="text-primary">Compare VETO</Link><Link to="/pricing" className="text-muted-foreground hover:text-foreground">See pricing</Link></div>
      </div>

      <div className="mt-12 grid gap-3 lg:grid-cols-2">
        {faqs.map(([q,a], index) => <article key={q} className="rounded-2xl border border-white/[.07] bg-white/[.018] p-5 sm:p-6"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/15 bg-primary/[.05] text-primary"><HelpCircle className="size-4"/></span><div><div className="text-[9px] font-bold tracking-[.14em] text-muted-foreground">0{index+1}</div><h2 className="mt-2 text-base font-semibold tracking-[-.02em]">{q}</h2><p className="mt-3 text-xs leading-6 text-muted-foreground">{a}</p></div></div></article>)}
      </div>

      <section className="mt-14 rounded-[1.7rem] border border-primary/18 bg-[radial-gradient(circle_at_80%_10%,rgba(255,85,61,.11),transparent_24rem),linear-gradient(145deg,rgba(15,18,22,.95),rgba(7,9,11,.99))] p-6 sm:p-9">
        <div className="grid gap-7 lg:grid-cols-[1fr_auto] lg:items-center"><div><div className="flex items-center gap-2 text-primary"><ShieldCheck className="size-4"/><span className="text-[9px] font-bold tracking-[.14em]">START WITH THE VERDICT</span></div><h2 className="mt-5 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Set a policy. Run one BTC decision. Judge the reasoning yourself.</h2><p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Portfolio connection remains optional at first. The product should prove its decision logic before asking for more setup.</p></div><div className="flex flex-wrap gap-2"><Link to="/auth" className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">Create My VETO <Sparkles className="size-4"/></Link><Link to="/pricing" className="inline-flex items-center rounded-xl border border-white/[.09] px-5 py-3 text-sm font-semibold">See pricing</Link></div></div>
      </section>
    </section>
  </main>;
}