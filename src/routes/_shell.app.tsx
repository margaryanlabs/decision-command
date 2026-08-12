import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpenCheck, CircleCheck, KeyRound, PlugZap, ShieldCheck, UserRound } from "lucide-react";
import { InstitutionalCommand } from "@/components/command/institutional-command";
import { useVetoSession } from "@/data/auth/use-veto-session";

export const Route = createFileRoute("/_shell/app")({
  head: () => ({
    meta: [
      { title: "Capital Control Plane — VETO" },
      { name: "description", content: "Fail-closed portfolio, market, infrastructure and decision-readiness control plane." },
      { property: "og:title", content: "Capital Control Plane — VETO" },
    ],
  }),
  component: CommandDashboard,
});

function CommandDashboard() {
  const auth = useVetoSession();
  return <div className="space-y-4">
    <section className="relative overflow-hidden rounded-[1.75rem] border border-white/[.08] bg-[#07090b] p-5 shadow-[0_30px_90px_rgba(0,0,0,.24)] sm:p-7">
      <div className="pointer-events-none absolute -right-24 -top-32 size-96 rounded-full border border-primary/10 bg-primary/[.025]"/>
      <div className="relative grid gap-6 xl:grid-cols-[1.25fr_.75fr] xl:items-end">
        <div>
          <div className="veto-kicker">VETO / DAILY CONTROL PLANE</div>
          <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-[-.05em] sm:text-5xl">Know what matters before you take the next trade.</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-muted-foreground">This dashboard separates public market evidence from your private risk context. Start in public mode, then connect your workspace when you want personalized portfolio risk, strategy enforcement and Decision Memory.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {auth.authenticated ? <>
              <Link to="/profile" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground"><UserRound className="size-4"/>Open My VETO<ArrowRight className="size-3.5"/></Link>
              <Link to="/risk" className="inline-flex items-center gap-2 rounded-xl border border-white/[.09] bg-white/[.025] px-4 py-2.5 text-xs font-semibold"><ShieldCheck className="size-4"/>Review next trade</Link>
            </> : <>
              <Link to="/auth" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground"><KeyRound className="size-4"/>Create account<ArrowRight className="size-3.5"/></Link>
              <Link to="/markets" className="inline-flex items-center gap-2 rounded-xl border border-white/[.09] bg-white/[.025] px-4 py-2.5 text-xs font-semibold">Explore public markets</Link>
            </>}
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
          <StatusCard icon={<CircleCheck className="size-4"/>} title="Public evidence" text="Market, venue, funding and order-flow intelligence works without an account." status="AVAILABLE"/>
          <StatusCard icon={<UserRound className="size-4"/>} title="Private workspace" text={auth.authenticated?`Signed in as ${auth.user?.email ?? "your VETO account"}.`:`Create an account to sync risk policy, playbooks and memory.`} status={auth.authenticated?"CONNECTED":"OPTIONAL"}/>
        </div>
      </div>
    </section>

    <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      <Step n="01" icon={<PlugZap className="size-4"/>} title="Observe the market" text="Compare live venues, spreads, funding and market safety before personal context is involved." to="/markets" cta="Open Markets"/>
      <Step n="02" icon={<ShieldCheck className="size-4"/>} title="Set your risk policy" text="Define the constraints VETO must enforce instead of relying on a generic score." to="/risk" cta="Open Risk Gate"/>
      <Step n="03" icon={<BookOpenCheck className="size-4"/>} title="Choose a playbook" text="Make the strategy explicit so VETO can PASS, REVIEW or BLOCK against real rules." to="/playbooks" cta="Choose Strategy"/>
      <Step n="04" icon={<UserRound className="size-4"/>} title="Build Decision Memory" text="Save reviewed decisions and outcomes so the system learns your actual behavior over time." to={auth.authenticated?"/profile":"/auth"} cta={auth.authenticated?"Open My VETO":"Create Account"}/>
    </section>

    <InstitutionalCommand />
  </div>;
}

function StatusCard({icon,title,text,status}:{icon:React.ReactNode;title:string;text:string;status:string}) {
  return <div className="rounded-2xl border border-white/[.075] bg-white/[.022] p-4"><div className="flex items-center justify-between gap-3"><span className="text-primary">{icon}</span><span className="rounded-full border border-white/[.08] px-2 py-1 text-[9px] font-semibold tracking-[.12em] text-muted-foreground">{status}</span></div><div className="mt-3 text-sm font-semibold">{title}</div><p className="mt-1 text-[11px] leading-5 text-muted-foreground">{text}</p></div>;
}

function Step({n,icon,title,text,to,cta}:{n:string;icon:React.ReactNode;title:string;text:string;to:"/markets"|"/risk"|"/playbooks"|"/profile"|"/auth";cta:string}) {
  return <Link to={to} className="group rounded-2xl border border-white/[.075] bg-[#080a0c] p-4 transition hover:-translate-y-0.5 hover:border-white/[.14] hover:bg-white/[.025]"><div className="flex items-center justify-between"><span className="text-primary">{icon}</span><span className="num text-[10px] text-muted-foreground">{n}</span></div><div className="mt-4 text-sm font-semibold">{title}</div><p className="mt-2 min-h-14 text-[11px] leading-5 text-muted-foreground">{text}</p><div className="mt-4 inline-flex items-center gap-1.5 text-[10px] font-semibold text-foreground/80 group-hover:text-primary">{cta}<ArrowRight className="size-3"/></div></Link>;
}
