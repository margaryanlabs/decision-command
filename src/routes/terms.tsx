import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/shared/logo";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [
    { title: "Terms of Use — VETO" },
    { name: "description", content: "Founding-access terms for the VETO decision intelligence product." },
  ]}),
  component: TermsPage,
});

function TermsPage() {
  return <main className="min-h-screen bg-background px-4 py-8 sm:px-6"><div className="mx-auto max-w-3xl">
    <div className="flex items-center justify-between"><Wordmark/><Link to="/auth" className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5"/>Back</Link></div>
    <section className="mt-8 rounded-[1.8rem] border border-white/[.08] bg-[#08090b] p-6 sm:p-9">
      <div className="veto-kicker">VETO / LEGAL</div><h1 className="mt-3 text-3xl font-semibold tracking-[-.045em]">Terms of Use</h1>
      <div className="mt-6 rounded-2xl border border-info/20 bg-info/[.04] p-4 text-xs leading-5 text-muted-foreground"><div className="flex items-center gap-2 font-semibold text-info"><ShieldCheck className="size-4"/>Founding-access notice</div><p className="mt-2">VETO is currently in pre-commercial founding access. Paid billing is not active in this build and preview prices do not create a subscription.</p></div>
      <div className="mt-7 space-y-6 text-sm leading-7 text-muted-foreground">
        <Section title="1. Decision support, not a promise of returns">VETO provides market, risk and decision-support information. It does not guarantee performance, profit, execution quality or the accuracy of every third-party data source.</Section>
        <Section title="2. You remain responsible for trading decisions">You decide whether to trade, size positions and connect accounts. VETO may refuse or withhold a decision when evidence quality is insufficient.</Section>
        <Section title="3. Read-only first">Where exchange connections are supported, the product is designed around read-only evidence unless an explicitly disclosed execution feature is separately enabled. Withdrawal permissions are not required.</Section>
        <Section title="4. Founding access and future billing">Current access may change as plans launch. Before any paid subscription begins, VETO will present the exact price, billing period and applicable renewal terms and require an explicit purchase action.</Section>
        <Section title="5. Data and service availability">Some intelligence modules depend on provider credentials, licensed data, infrastructure or regional availability. A visible interface does not imply a provider is live; runtime status is the source of truth.</Section>
        <Section title="6. Acceptable use">Do not attempt to bypass security controls, access another user's private workspace, misuse credentials, interfere with data collection or use the service unlawfully.</Section>
      </div>
      <p className="mt-8 border-t border-white/[.07] pt-5 text-[10px] leading-5 text-muted-foreground">Founding-access product terms. A final jurisdiction-specific commercial agreement should be published before paid launch.</p>
    </section>
  </div></main>;
}

function Section({title,children}:{title:string;children:React.ReactNode}) { return <section><h2 className="font-semibold text-foreground">{title}</h2><p className="mt-2">{children}</p></section>; }
