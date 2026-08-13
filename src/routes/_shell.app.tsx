import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BrainCircuit, Crosshair, Radar, ShieldCheck } from "lucide-react";
import { DecisionEntry } from "@/components/command/decision-entry";
import { InstitutionalCommand } from "@/components/command/institutional-command";
import { useVetoSession } from "@/data/auth/use-veto-session";

export const Route = createFileRoute("/_shell/app")({
  head: () => ({
    meta: [
      { title: "Capital Control Plane — VETO" },
      {
        name: "description",
        content: "Institutional-style market, portfolio and trade-admission control plane.",
      },
      { property: "og:title", content: "Capital Control Plane — VETO" },
    ],
  }),
  component: CommandDashboard,
});

function CommandDashboard() {
  const auth = useVetoSession();

  return (
    <div className="space-y-4">
      <DecisionEntry />
      <InstitutionalCommand />

      <section className="grid gap-3 xl:grid-cols-[1.2fr_.8fr]">
        <div className="rounded-[1.4rem] border border-white/[.075] bg-[#080a0c] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="veto-kicker">DECISION STACK / CAPITAL BEFORE CONVICTION</div>
              <h2 className="mt-3 max-w-2xl text-2xl font-semibold tracking-[-.045em] sm:text-3xl">
                A trade only exists after the evidence survives the governors.
              </h2>
            </div>
            <Link
              to="/terminal/$symbol"
              params={{ symbol: "BTC" }}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground"
            >
              Open BTC decision <ArrowRight className="size-3.5" />
            </Link>
          </div>

          <div className="mt-6 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
            <ControlCell
              n="01"
              icon={<Radar className="size-4" />}
              title="Observe"
              text="Price, cross-venue integrity, depth, order flow, funding, OI, liquidations and regime."
            />
            <ControlCell
              n="02"
              icon={<BrainCircuit className="size-4" />}
              title="Admit"
              text="Independent evidence, uncertainty, macro/event risk and execution-cost hurdle decide ENTER, WAIT or VETO."
            />
            <ControlCell
              n="03"
              icon={<ShieldCheck className="size-4" />}
              title="Govern"
              text="Portfolio risk, drawdown, concentration and correlated exposure can override directional conviction."
            />
            <ControlCell
              n="04"
              icon={<Crosshair className="size-4" />}
              title="Review"
              text="Thesis, invalidation, sizing and outcome are frozen before paper execution and Decision Memory."
            />
          </div>
        </div>

        <aside className="rounded-[1.4rem] border border-white/[.075] bg-[#080a0c] p-5 sm:p-6">
          <div className="veto-kicker">OPERATING MODE</div>
          <div className="mt-4 text-2xl font-semibold tracking-[-.04em]">
            {auth.authenticated ? "Private risk context active" : "Public market intelligence"}
          </div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {auth.authenticated
              ? "Your workspace can apply portfolio-aware risk policy, playbook constraints and Decision Memory to the public market evidence."
              : "Market and venue evidence stays observable without an account. Personalized admission remains intentionally unavailable until real portfolio context is connected."}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              to={auth.authenticated ? "/risk" : "/auth"}
              className="inline-flex items-center gap-2 rounded-xl border border-white/[.09] bg-white/[.025] px-4 py-2.5 text-xs font-semibold hover:bg-white/[.045]"
            >
              {auth.authenticated ? "Open Risk Governor" : "Create My VETO"}
              <ArrowRight className="size-3.5" />
            </Link>
            <Link
              to="/markets"
              className="inline-flex items-center rounded-xl border border-white/[.09] px-4 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              Markets
            </Link>
          </div>
        </aside>
      </section>
    </div>
  );
}

function ControlCell({
  n,
  icon,
  title,
  text,
}: {
  n: string;
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="rounded-2xl border border-white/[.065] bg-black/15 p-4">
      <div className="flex items-center justify-between">
        <span className="text-primary">{icon}</span>
        <span className="num text-[9px] text-muted-foreground">{n}</span>
      </div>
      <div className="mt-4 text-sm font-semibold">{title}</div>
      <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p>
    </div>
  );
}
