import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BrainCircuit, Crosshair, Radar, ShieldCheck, LockKeyhole, CircleDotDashed } from "lucide-react";
import { DecisionEntry } from "@/components/command/decision-entry";
import { InstitutionalCommand } from "@/components/command/institutional-command";
import { useVetoSession } from "@/data/auth/use-veto-session";

export const Route = createFileRoute("/_shell/app")({
  head: () => ({
    meta: [
      { title: "Capital Control Plane — VETO" },
      { name: "description", content: "Institutional-style market, portfolio and trade-admission control plane." },
      { property: "og:title", content: "Capital Control Plane — VETO" },
    ],
  }),
  component: CommandDashboard,
});

function CommandDashboard() {
  const auth = useVetoSession();

  return (
    <div className="space-y-4 sm:space-y-5">
      <DecisionEntry />
      <InstitutionalCommand />

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.28fr)_minmax(340px,.72fr)]">
        <div className="veto-glass-panel rounded-[1.45rem] p-5 sm:p-6 lg:p-7">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-3xl">
              <div className="veto-eyebrow">DECISION OPERATING SYSTEM</div>
              <h2 className="veto-section-title mt-4 text-3xl font-semibold sm:text-[2.15rem]">Conviction is cheap. Capital admission is the product.</h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Every proposed position moves through independent evidence, execution and portfolio governors before it earns the right to exist.</p>
            </div>
            <Link to="/terminal/$symbol" params={{ symbol: "BTC" }} className="group inline-flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/[.075] px-4 py-2.5 text-xs font-semibold text-primary transition hover:bg-primary/[.11]">
              Run BTC decision <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="mt-7 grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
            <ControlCell n="01" icon={<Radar className="size-4" />} title="Observe" text="Venue integrity, depth, flow, derivatives and regime establish the market state." />
            <ControlCell n="02" icon={<BrainCircuit className="size-4" />} title="Interrogate" text="Evidence and counter-evidence turn a thesis into ENTER, WAIT, REDUCE or VETO." />
            <ControlCell n="03" icon={<ShieldCheck className="size-4" />} title="Govern" text="Portfolio concentration, correlated risk and drawdown budget can override conviction." />
            <ControlCell n="04" icon={<Crosshair className="size-4" />} title="Remember" text="The frozen thesis, decision and realized outcome become institutional memory." />
          </div>

          <div className="mt-6 grid gap-3 border-t border-white/[.06] pt-5 sm:grid-cols-3">
            <MiniMetric label="SYSTEM POSTURE" value="FAIL-CLOSED" note="Missing evidence reduces authority" />
            <MiniMetric label="DECISION STATES" value="5 + UNAVAILABLE" note="No fake certainty" />
            <MiniMetric label="OUTCOME MEMORY" value="5m → 24h" note="Every verdict gets measured" />
          </div>
        </div>

        <aside className="veto-glass-panel veto-mode-card rounded-[1.45rem] p-5 sm:p-6 lg:p-7">
          <div className="flex items-center justify-between gap-4">
            <div className="veto-eyebrow">OPERATING MODE</div>
            <span className={`size-2 rounded-full ${auth.authenticated ? "bg-pos shadow-[0_0_14px_rgba(101,229,162,.55)]" : "bg-info shadow-[0_0_14px_rgba(143,184,255,.45)]"}`} />
          </div>

          <div className="mt-5 text-2xl font-semibold tracking-[-.045em] sm:text-[1.7rem]">{auth.authenticated ? "Private workspace active" : "Public intelligence mode"}</div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {auth.authenticated
              ? "Your risk policy and private workspace are active. Connect read-only portfolio evidence when you want position-aware governors and behavior memory."
              : "Market and venue intelligence is observable immediately. Create My VETO when you want persistent policy, portfolio context and Decision Memory."}
          </p>

          <div className="veto-status-rail mt-6 space-y-3 pl-7">
            <ModeRow icon={<CircleDotDashed className="size-3.5" />} title="Market intelligence" status="ACTIVE" active />
            <ModeRow icon={<ShieldCheck className="size-3.5" />} title="Risk policy" status={auth.authenticated ? "ACTIVE" : "PUBLIC"} active={auth.authenticated} />
            <ModeRow icon={<LockKeyhole className="size-3.5" />} title="Private context" status={auth.authenticated ? "READY" : "LOCKED"} active={auth.authenticated} />
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            {auth.authenticated ? (
              <Link to="/terminal/$symbol" params={{ symbol: "BTC" }} className="inline-flex items-center gap-2 rounded-xl bg-white/[.065] px-4 py-2.5 text-xs font-semibold transition hover:bg-white/[.09]">
                Run first decision <ArrowRight className="size-3.5" />
              </Link>
            ) : (
              <Link to="/auth" className="inline-flex items-center gap-2 rounded-xl bg-white/[.065] px-4 py-2.5 text-xs font-semibold transition hover:bg-white/[.09]">
                Activate Private VETO <ArrowRight className="size-3.5" />
              </Link>
            )}
            <Link to={auth.authenticated ? "/account" : "/markets"} className="inline-flex items-center rounded-xl border border-white/[.075] px-4 py-2.5 text-xs font-semibold text-muted-foreground transition hover:border-white/[.13] hover:text-foreground">
              {auth.authenticated ? "Connect portfolio" : "Markets"}
            </Link>
          </div>
        </aside>
      </section>
    </div>
  );
}

function ControlCell({ n, icon, title, text }: { n: string; icon: React.ReactNode; title: string; text: string }) {
  return <div className="veto-control-cell rounded-2xl p-4.5"><div className="flex items-center justify-between"><span className="grid size-8 place-items-center rounded-xl border border-primary/15 bg-primary/[.055] text-primary">{icon}</span><span className="num text-[9px] text-muted-foreground">{n}</span></div><div className="mt-4 text-sm font-semibold tracking-[-.015em]">{title}</div><p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p></div>;
}

function MiniMetric({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="rounded-xl border border-white/[.055] bg-black/[.11] px-3.5 py-3"><div className="text-[8px] font-bold tracking-[.17em] text-muted-foreground">{label}</div><div className="num mt-1.5 text-sm font-semibold">{value}</div><div className="mt-1 text-[10px] text-muted-foreground">{note}</div></div>;
}

function ModeRow({ icon, title, status, active }: { icon: React.ReactNode; title: string; status: string; active: boolean }) {
  return <div className="relative flex items-center justify-between gap-3 rounded-xl border border-white/[.055] bg-black/[.1] px-3 py-2.5"><span className={`absolute -left-[22px] size-2 rounded-full border ${active ? "border-primary/40 bg-primary shadow-[0_0_10px_rgba(255,85,61,.45)]" : "border-white/[.18] bg-[#0b0e10]"}`} /><span className="flex items-center gap-2 text-[11px] font-medium"><span className="text-muted-foreground">{icon}</span>{title}</span><span className={`num text-[8px] font-bold tracking-[.12em] ${active ? "text-pos" : "text-muted-foreground"}`}>{status}</span></div>;
}