import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Building2, Check, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { Panel, Tag } from "@/components/shared/primitives";
import { useVetoSession } from "@/data/auth/use-veto-session";

export const Route = createFileRoute("/_shell/membership")({
  head: () => ({ meta: [
    { title: "Membership & Plans — VETO" },
    { name: "description", content: "VETO access tiers, founding access and billing readiness." },
  ]}),
  component: MembershipPage,
});

type Plan = {
  id: "core" | "pro" | "desk";
  name: string;
  eyebrow: string;
  price: string;
  suffix: string;
  description: string;
  icon: typeof UserRound;
  featured?: boolean;
  features: string[];
};

const PLANS: Plan[] = [
  {
    id: "core",
    name: "VETO Core",
    eyebrow: "INDIVIDUAL",
    price: "$49",
    suffix: "/ month",
    description: "The complete personal decision firewall for one trader.",
    icon: UserRound,
    features: [
      "Decision Command + Risk Gate",
      "Market, flow and derivatives context",
      "Personal risk policy and playbooks",
      "Decision Memory + Journal",
      "Read-only exchange connections",
      "Outcome tracking as infrastructure activates",
    ],
  },
  {
    id: "pro",
    name: "VETO Pro",
    eyebrow: "PRO TRADER",
    price: "$149",
    suffix: "/ month",
    description: "For traders who want the full research, regime and performance layer.",
    icon: Sparkles,
    featured: true,
    features: [
      "Everything in Core",
      "Cross-venue intelligence",
      "Advanced regime + options context",
      "Edge Lab and model evidence",
      "Historical similarity + outcome analytics",
      "Priority access to new data modules",
    ],
  },
  {
    id: "desk",
    name: "VETO Desk",
    eyebrow: "TEAM / FUND",
    price: "Custom",
    suffix: "",
    description: "A controlled workspace for desks, funds and professional teams.",
    icon: Building2,
    features: [
      "Everything in Pro",
      "Multi-user workspace and governance",
      "Portfolio-level decision controls",
      "Institutional data adapters",
      "Audit, permissions and policy controls",
      "Deployment and provider configuration support",
    ],
  },
];

function MembershipPage() {
  const auth = useVetoSession();
  const [intent, setIntent] = useState<Plan["id"] | null>(null);

  return (
    <div className="space-y-4 rise">
      <section className="relative overflow-hidden rounded-[1.8rem] border border-white/[.08] bg-[#08090b] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-28 -top-36 size-96 rounded-full border border-primary/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="veto-kicker">VETO / MEMBERSHIP</div>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-.05em] sm:text-4xl">Access before billing.</h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
              We are preparing paid access while the production data plane is being activated. No card is charged today. Your account keeps its workspace and can be moved into the appropriate tier when billing opens.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Tag tone="info">FOUNDING ACCESS</Tag>
            <Tag tone="warn">BILLING COMING SOON</Tag>
          </div>
        </div>

        <div className="relative mt-6 grid gap-3 md:grid-cols-3">
          <MiniStat label="Current access" value={auth.authenticated ? "Founding" : "Public"} />
          <MiniStat label="Billing" value="Not live" />
          <MiniStat label="Card required" value="No" />
        </div>
      </section>

      <section className="grid gap-3 xl:grid-cols-3">
        {PLANS.map((plan) => {
          const Icon = plan.icon;
          const selected = intent === plan.id;
          return (
            <div
              key={plan.id}
              className={`relative overflow-hidden rounded-[1.6rem] border p-5 transition sm:p-6 ${
                plan.featured
                  ? "border-primary/30 bg-primary/[.055] shadow-[0_24px_80px_rgba(255,85,61,.06)]"
                  : "border-white/[.08] bg-[#08090b]"
              }`}
            >
              {plan.featured ? <div className="absolute right-4 top-4"><Tag tone="info">RECOMMENDED</Tag></div> : null}
              <div className="grid size-10 place-items-center rounded-xl border border-white/[.08] bg-white/[.03] text-primary"><Icon className="size-4" /></div>
              <div className="mt-5 text-[9px] font-semibold uppercase tracking-[.16em] text-muted-foreground">{plan.eyebrow}</div>
              <h2 className="mt-2 text-xl font-semibold tracking-[-.03em]">{plan.name}</h2>
              <div className="mt-5 flex items-end gap-1.5"><span className="num text-4xl font-semibold tracking-[-.05em]">{plan.price}</span><span className="pb-1 text-xs text-muted-foreground">{plan.suffix}</span></div>
              <p className="mt-3 min-h-12 text-xs leading-5 text-muted-foreground">{plan.description}</p>
              <div className="mt-5 space-y-2 border-t border-white/[.07] pt-5">
                {plan.features.map((feature) => <div key={feature} className="flex items-start gap-2.5 text-xs leading-5"><span className="mt-1 grid size-4 shrink-0 place-items-center rounded-full border border-pos/20 bg-pos/[.05] text-pos"><Check className="size-2.5" /></span><span>{feature}</span></div>)}
              </div>
              <button
                type="button"
                onClick={() => setIntent(plan.id)}
                className={`mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold transition ${
                  plan.featured ? "bg-primary text-primary-foreground" : "border border-white/[.09] bg-white/[.025] hover:bg-white/[.05]"
                }`}
              >
                {selected ? "Interest saved on this device" : plan.id === "desk" ? "Request Desk access" : "Choose for launch"}
                <ArrowRight className="size-3.5" />
              </button>
              <p className="mt-2 text-center text-[9px] leading-4 text-muted-foreground">Preview pricing · no checkout or charge is active.</p>
            </div>
          );
        })}
      </section>

      <section className="grid gap-3 lg:grid-cols-[1.1fr_.9fr]">
        <Panel title="Founding access" subtitle="What happens before subscriptions go live.">
          <div className="space-y-3 text-xs leading-5 text-muted-foreground">
            <Step n="01" title="Use the workspace" text="Create your account, configure risk policy and use every surface that is operational today." />
            <Step n="02" title="Infrastructure activates" text="Real provider coverage and proprietary outcomes unlock only when their production services are verified live." />
            <Step n="03" title="Billing opens later" text="We will show the exact plan, price and renewal terms before any payment is collected." />
          </div>
        </Panel>
        <Panel title="Billing safety" subtitle="No fake checkout and no hidden subscription state.">
          <div className="rounded-2xl border border-pos/20 bg-pos/[.04] p-4">
            <div className="flex items-center gap-2 text-pos"><ShieldCheck className="size-4" /><span className="text-xs font-semibold">No payment method stored</span></div>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">This build does not pretend Stripe or another billing provider is connected. Plan selection is product intent only until a real billing backend is configured.</p>
          </div>
          <Link to="/profile" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-primary">Back to My VETO <ArrowRight className="size-3.5" /></Link>
        </Panel>
      </section>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-white/[.07] bg-black/15 p-4"><div className="label-xs">{label}</div><div className="mt-2 text-lg font-semibold">{value}</div></div>;
}

function Step({ n, title, text }: { n: string; title: string; text: string }) {
  return <div className="flex gap-3 rounded-xl border border-white/[.07] bg-black/15 p-3"><span className="num text-primary">{n}</span><div><div className="font-semibold text-foreground">{title}</div><p className="mt-1">{text}</p></div></div>;
}
