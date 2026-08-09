import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Shield, Activity, Brain, Orbit } from "lucide-react";
import { Wordmark, VetoMark } from "@/components/shared/logo";
import { VetoSurface } from "@/components/shared/veto-surface";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "VETO — Trade the decision, not the impulse" }, { name: "description", content: "A live decision intelligence and behavioral risk operating system for crypto traders." }] }),
  component: Landing,
});

const pillars = [
  { icon: Orbit, title: "Market state", text: "Live funding, OI, order flow and regime compressed into decision context." },
  { icon: Shield, title: "Risk gate", text: "Every trade is measured against portfolio concentration, size, leverage and drawdown." },
  { icon: Brain, title: "Behavior", text: "Your own history becomes a live control system for repeat mistakes and loss-chasing patterns." },
  { icon: Activity, title: "Outcome loop", text: "Separate a good decision from a lucky outcome and build a measurable edge over time." },
];

function Landing() {
  return (
    <VetoSurface className="min-h-screen">
      <header className="mx-auto flex max-w-[1500px] items-center justify-between px-5 py-5 sm:px-8">
        <Wordmark size="md" />
        <div className="flex items-center gap-2">
          <Link to="/command" className="hidden text-xs uppercase tracking-[.16em] text-muted-foreground transition hover:text-foreground sm:block">Decision surface</Link>
          <Link to="/command" className="group flex items-center gap-2 rounded-xl border border-primary/30 bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_0_30px_rgba(255,77,55,.12)]">Enter VETO <ArrowUpRight className="size-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-5 pb-16 pt-10 sm:px-8 lg:pt-20">
        <section className="relative grid min-h-[680px] items-center gap-10 lg:grid-cols-[1.05fr_.95fr]">
          <div className="rise max-w-4xl">
            <div className="veto-kicker">DECISION INTELLIGENCE / LIVE RISK / BEHAVIOR</div>
            <h1 className="veto-display mt-5 text-[clamp(4.2rem,10vw,9.5rem)] font-semibold">VETO.</h1>
            <p className="mt-6 max-w-2xl text-[clamp(1.25rem,2.3vw,2rem)] leading-tight text-foreground/84">The layer between market noise and your next mistake.</p>
            <p className="mt-5 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">VETO watches the market, your portfolio and your trading behavior at the same time — then scores the decision before the order becomes a consequence.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/command" className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-[0_10px_40px_rgba(255,77,55,.16)]">Open Decision Command</Link>
              <Link to="/account" className="rounded-xl border border-hairline bg-surface/70 px-5 py-3 text-sm font-medium backdrop-blur transition hover:bg-surface-2">Connect read-only account</Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[680px] lg:mr-0">
            <div className="absolute inset-8 rounded-full bg-primary/[.06] blur-3xl" />
            <div className="relative aspect-square rounded-[2.2rem] border border-hairline bg-[#0a0a0c]/80 p-5 shadow-[0_40px_120px_rgba(0,0,0,.45)] backdrop-blur-xl sm:p-8">
              <div className="absolute inset-0 rounded-[2.2rem] bg-[radial-gradient(circle_at_center,rgba(255,77,55,.07),transparent_48%)]" />
              <div className="relative flex h-full flex-col justify-between">
                <div className="flex items-center justify-between"><span className="veto-kicker">DECISION APERTURE</span><span className="num text-xs text-pos">LIVE / 38ms</span></div>
                <div className="mx-auto grid size-56 place-items-center rounded-full border border-primary/20 sm:size-72">
                  <div className="grid size-40 place-items-center rounded-full border border-hairline bg-surface shadow-[inset_0_0_80px_rgba(255,77,55,.05)] sm:size-48"><VetoMark className="size-24 sm:size-28" /></div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-hairline bg-surface/80 p-3"><div className="label-xs">Market</div><div className="num mt-1 text-xl">74</div></div>
                  <div className="rounded-xl border border-primary/20 bg-primary/[.055] p-3"><div className="label-xs">Decision</div><div className="num mt-1 text-xl text-primary">81</div></div>
                  <div className="rounded-xl border border-hairline bg-surface/80 p-3"><div className="label-xs">Behavior</div><div className="num mt-1 text-xl">62</div></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-10 border-t border-hairline pt-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><div className="veto-kicker">THE SYSTEM</div><h2 className="mt-2 text-2xl font-semibold tracking-tight">One decision. Four simultaneous checks.</h2></div><span className="text-xs text-muted-foreground">No predictions. No hype. Measurable context.</span></div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{pillars.map(({ icon: Icon, title, text }, i) => <div key={title} className="group rounded-2xl border border-hairline bg-surface/70 p-5 transition hover:-translate-y-0.5 hover:border-primary/25"><div className="flex items-center justify-between"><Icon className="size-4 text-primary"/><span className="num text-[10px] text-muted-foreground">0{i+1}</span></div><h3 className="mt-8 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p></div>)}</div>
        </section>
      </main>

      <footer className="border-t border-hairline"><div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-5 py-7 text-xs text-muted-foreground sm:px-8"><span>VETO / Decision Intelligence</span><span>Read-only by default · Not investment advice</span></div></footer>
    </VetoSurface>
  );
}
