import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BrainCircuit, Check, DatabaseZap, Layers3, ShieldCheck, Sparkles, Users } from "lucide-react";
import { Wordmark } from "@/components/shared/logo";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — VETO" },
      { name: "description", content: "VETO launch plans for public market intelligence, private decision governance and professional desk workflows." },
    ],
  }),
  component: PricingPage,
});

const plans = [
  {
    name: "PUBLIC",
    price: "$0",
    cadence: "forever",
    headline: "See the market before you risk capital.",
    detail: "Public market safety and venue intelligence without connecting an account.",
    cta: "Open Market Safety",
    to: "/markets" as const,
    featured: false,
    items: ["Cross-venue market state", "Venue reliability", "Public Market Safety", "No account connection required"],
  },
  {
    name: "MY VETO PRO",
    price: "$99",
    cadence: "/ month · launch price",
    headline: "Put a decision firewall between conviction and capital.",
    detail: "Private risk policy, Decision Memory and portfolio-aware admission for active traders.",
    cta: "Create My VETO",
    to: "/auth" as const,
    featured: true,
    items: ["Everything in Public", "Private risk policy", "Decision Firewall", "Decision Memory", "Read-only portfolio context", "Playbooks and behavioral guardrails"],
  },
  {
    name: "DESK",
    price: "Custom",
    cadence: "for teams",
    headline: "A shared capital-governance layer for professional workflows.",
    detail: "For desks that need common policy, reviewable evidence and decision lineage across multiple operators.",
    cta: "Start with My VETO",
    to: "/auth" as const,
    featured: false,
    items: ["Everything in Pro", "Shared governance model", "Desk-level review workflows", "Decision lineage", "Multi-operator architecture", "Deployment and data review"],
  },
];

function PricingPage() {
  return (
    <main className="min-h-screen bg-[#050608] text-foreground">
      <header className="border-b border-white/[.06] bg-[#050608]/90 backdrop-blur-2xl">
        <div className="mx-auto flex h-[72px] max-w-[1500px] items-center justify-between px-5 sm:px-8">
          <Link to="/"><Wordmark size="md" /></Link>
          <div className="flex items-center gap-2">
            <Link to="/why-veto" className="hidden rounded-xl border border-white/[.08] px-3 py-2.5 text-xs text-muted-foreground hover:text-foreground md:inline-flex">Why VETO</Link>
            <Link to="/markets" className="hidden rounded-xl border border-white/[.08] px-3 py-2.5 text-xs text-muted-foreground hover:text-foreground sm:inline-flex">Markets</Link>
            <Link to="/auth" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Create My VETO <ArrowRight className="size-4"/></Link>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-[1500px] px-5 py-16 sm:px-8 lg:py-24">
        <div className="max-w-4xl">
          <div className="veto-eyebrow">VETO / COMMERCIAL ACCESS</div>
          <h1 className="veto-section-title mt-6 text-[clamp(3.2rem,7vw,7rem)] font-semibold">Pay for better capital decisions, not more alerts.</h1>
          <p className="mt-6 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-base">VETO is not a signal subscription and does not promise returns. It is a pre-trade decision and risk-governance layer that can refuse a trade, explain why, and preserve what was known before the outcome.</p>
          <Link to="/why-veto" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">See exactly where VETO fits <ArrowRight className="size-4"/></Link>
        </div>

        <div className="mt-12 grid gap-4 xl:grid-cols-3">
          {plans.map((plan) => <Plan key={plan.name} {...plan} />)}
        </div>

        <section className="mt-20 grid gap-5 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
          <div>
            <div className="veto-eyebrow">WHY VETO EXISTS</div>
            <h2 className="veto-section-title mt-5 text-4xl font-semibold sm:text-5xl">ChatGPT can explain a trade. TradingView can show a chart. Neither is your capital policy.</h2>
            <Link to="/why-veto" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">Compare the workflows <ArrowRight className="size-4"/></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Difference icon={BrainCircuit} title="Not a chat answer" text="VETO evaluates deterministic market, execution and portfolio evidence before producing a decision state." />
            <Difference icon={Layers3} title="Not another dashboard" text="The product is organized around admission: observe → interrogate → govern → remember." />
            <Difference icon={ShieldCheck} title="Can say no" text="Hard governors can block a trade even when directional evidence looks attractive." />
            <Difference icon={DatabaseZap} title="Builds decision memory" text="The frozen thesis and later outcome become a dataset for reviewing decision quality over time." />
          </div>
        </section>

        <section className="mt-20 rounded-[1.7rem] border border-white/[.08] bg-[radial-gradient(circle_at_80%_10%,rgba(255,85,61,.10),transparent_25rem),linear-gradient(145deg,rgba(15,18,22,.94),rgba(7,9,11,.98))] p-6 sm:p-9">
          <div className="grid gap-7 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <div className="veto-eyebrow">START WITH THE VERDICT</div>
              <h2 className="mt-5 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Set your risk policy, then run your first BTC decision.</h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Portfolio connection is optional at first. The fastest path to understanding VETO is to see how the firewall reasons about a real decision.</p>
            </div>
            <Link to="/auth" className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">Create My VETO <Sparkles className="size-4"/></Link>
          </div>
        </section>

        <div className="mt-8 text-[10px] leading-5 text-muted-foreground">Launch pricing is an introductory commercial position and may change before paid billing is enabled. VETO provides decision-support and risk-governance software, not investment advice or guaranteed performance.</div>
      </section>
    </main>
  );
}

function Plan({ name, price, cadence, headline, detail, cta, to, featured, items }: (typeof plans)[number]) {
  return <article className={`relative rounded-[1.5rem] border p-5 sm:p-6 ${featured ? "border-primary/28 bg-primary/[.045] shadow-[0_28px_90px_rgba(255,85,61,.08)]" : "border-white/[.075] bg-white/[.018]"}`}>
    {featured ? <div className="absolute right-5 top-5 rounded-full border border-primary/20 bg-primary/[.08] px-2.5 py-1 text-[8px] font-bold tracking-[.14em] text-primary">RECOMMENDED</div> : null}
    <div className="text-[10px] font-bold tracking-[.18em] text-muted-foreground">{name}</div>
    <div className="mt-7 flex items-end gap-2"><div className="num text-5xl font-semibold tracking-[-.055em]">{price}</div><div className="pb-1 text-[10px] text-muted-foreground">{cadence}</div></div>
    <h3 className="mt-6 text-xl font-semibold tracking-[-.025em]">{headline}</h3>
    <p className="mt-3 min-h-16 text-xs leading-5 text-muted-foreground">{detail}</p>
    <div className="mt-6 space-y-2.5">{items.map(item => <div key={item} className="flex items-start gap-2 text-xs"><Check className="mt-0.5 size-3.5 shrink-0 text-pos"/><span>{item}</span></div>)}</div>
    <Link to={to} className={`mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold ${featured ? "bg-primary text-primary-foreground" : "border border-white/[.09] bg-white/[.025]"}`}>{cta}<ArrowRight className="size-3.5"/></Link>
  </article>;
}

function Difference({ icon: Icon, title, text }: { icon: typeof Users; title: string; text: string }) {
  return <div className="rounded-2xl border border-white/[.07] bg-white/[.018] p-5"><span className="grid size-10 place-items-center rounded-xl border border-primary/15 bg-primary/[.045] text-primary"><Icon className="size-4"/></span><div className="mt-5 text-sm font-semibold">{title}</div><p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p></div>;
}
