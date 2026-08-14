import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { Wordmark } from "@/components/shared/logo";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [
    { title: "Privacy — VETO" },
    { name: "description", content: "Privacy principles for VETO founding access." },
  ]}),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <main className="min-h-screen bg-background px-4 py-8 sm:px-6"><div className="mx-auto max-w-3xl">
    <div className="flex items-center justify-between"><Wordmark/><Link to="/auth" className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5"/>Back</Link></div>
    <section className="mt-8 rounded-[1.8rem] border border-white/[.08] bg-[#08090b] p-6 sm:p-9">
      <div className="veto-kicker">VETO / PRIVACY</div><h1 className="mt-3 text-3xl font-semibold tracking-[-.045em]">Privacy principles</h1>
      <div className="mt-6 rounded-2xl border border-pos/20 bg-pos/[.04] p-4 text-xs leading-5 text-muted-foreground"><div className="flex items-center gap-2 font-semibold text-pos"><LockKeyhole className="size-4"/>Private workspace by default</div><p className="mt-2">Account identity, risk policy, private portfolio context and user decisions are intended to remain user-scoped. Shared research must not silently absorb private user data.</p></div>
      <div className="mt-7 space-y-6 text-sm leading-7 text-muted-foreground">
        <Section title="What we store">Account identity, workspace configuration, risk settings, strategy preferences, decision records, outcomes and connection metadata required to operate the product.</Section>
        <Section title="Exchange credentials">Secrets must remain server-side. VETO should not expose API secrets to the browser, request seed phrases or require withdrawal permissions.</Section>
        <Section title="Market and derived data">Public or licensed market observations may be stored according to provider rights. VETO-derived features, regimes and outcomes may be retained for research and system improvement.</Section>
        <Section title="Private research consent">Private user data should not enter shared research datasets without an explicit, versioned consent mechanism. Aggregated, non-identifying metrics may be used to understand product health.</Section>
        <Section title="Security and deletion">Production launch should provide documented account deletion, retention and incident-response procedures. Access controls and RLS remain part of the data boundary rather than a UI convention.</Section>
      </div>
      <p className="mt-8 border-t border-white/[.07] pt-5 text-[10px] leading-5 text-muted-foreground">Founding-access privacy summary. Final commercial launch requires a jurisdiction-specific privacy notice and operational deletion workflow.</p>
    </section>
  </div></main>;
}

function Section({title,children}:{title:string;children:React.ReactNode}) { return <section><h2 className="font-semibold text-foreground">{title}</h2><p className="mt-2">{children}</p></section>; }
