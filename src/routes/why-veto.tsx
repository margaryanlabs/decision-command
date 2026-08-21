import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BrainCircuit, Check, LineChart, MessagesSquare, ShieldCheck, Sparkles, Target } from "lucide-react";
import { Wordmark } from "@/components/shared/logo";

export const Route = createFileRoute("/why-veto")({
  head: () => ({ meta: [
    { title: "Why VETO — Decision Firewall vs Signals, Chat and Charts" },
    { name: "description", content: "See where VETO fits between charts, AI assistants, signal services and actual capital-governance workflows." },
  ]}),
  component: WhyVeto,
});

const rows = [
  ["Shows market data", true, true, "Sometimes", true],
  ["Explains a thesis", false, "Sometimes", true, true],
  ["Uses explicit risk policy", false, false, false, true],
  ["Can refuse a trade", false, false, false, true],
  ["Checks portfolio concentration", false, false, false, true],
  ["Preserves decision-before-outcome", false, false, false, true],
  ["Builds behavioral decision memory", false, false, false, true],
];

function WhyVeto() {
  return <main className="min-h-screen bg-[#050608] text-foreground">
    <header className="border-b border-white/[.06] bg-[#050608]/90 backdrop-blur-2xl">
      <div className="mx-auto flex h-[72px] max-w-[1500px] items-center justify-between px-5 sm:px-8">
        <Link to="/"><Wordmark size="md" /></Link>
        <div className="flex items-center gap-2">
          <Link to="/pricing" className="hidden rounded-xl border border-white/[.08] px-3 py-2.5 text-xs text-muted-foreground hover:text-foreground sm:inline-flex">Pricing</Link>
          <Link to="/auth" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Create My VETO <ArrowRight className="size-4"/></Link>
        </div>
      </div>
    </header>

    <section className="mx-auto max-w-[1500px] px-5 py-16 sm:px-8 lg:py-24">
      <div className="max-w-5xl">
        <div className="veto-eyebrow">VETO / BUYER PROOF</div>
        <h1 className="veto-section-title mt-6 text-[clamp(3rem,7vw,7rem)] font-semibold">Charts help you see. AI helps you explain. VETO decides whether the risk deserves admission.</h1>
        <p className="mt-6 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-base">VETO sits between research and execution. It is designed to turn evidence, portfolio constraints and explicit risk policy into a reviewable decision state — including the ability to say no.</p>
      </div>

      <div className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card icon={LineChart} title="TradingView / terminals" text="Excellent for charts and market visibility. They do not become your personal capital policy." />
        <Card icon={MessagesSquare} title="ChatGPT / copilots" text="Useful for explanation and synthesis. Their answer is not automatically a deterministic admission gate." />
        <Card icon={Target} title="Signal services" text="Usually optimize for telling you what may move. VETO is allowed to decide that no trade is justified." />
        <Card icon={ShieldCheck} title="VETO" text="Market evidence + execution cost + portfolio policy + memory, collapsed into a governed decision state." featured />
      </div>

      <section className="mt-16 overflow-hidden rounded-[1.5rem] border border-white/[.08] bg-white/[.018]">
        <div className="border-b border-white/[.07] p-5 sm:p-6"><div className="veto-eyebrow">WHAT YOU ARE ACTUALLY BUYING</div><h2 className="mt-4 text-3xl font-semibold tracking-[-.04em]">Not another information source. A decision boundary.</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-xs">
            <thead className="border-b border-white/[.07] text-left text-muted-foreground"><tr><th className="px-5 py-3">Capability</th><th>Chart platform</th><th>Signal service</th><th>General AI</th><th className="text-primary">VETO</th></tr></thead>
            <tbody>{rows.map(([label,a,b,c,d]) => <tr key={String(label)} className="border-b border-white/[.055]"><td className="px-5 py-3 font-medium">{label}</td><Cell value={a}/><Cell value={b}/><Cell value={c}/><Cell value={d} veto/></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="mt-16 grid gap-5 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
        <div><div className="veto-eyebrow">WHO GETS VALUE</div><h2 className="veto-section-title mt-5 text-4xl font-semibold sm:text-5xl">For traders who already have opinions — and need stronger permissioning.</h2></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Proof title="Active discretionary trader" text="Use VETO before high-conviction entries to stress-test execution, event and portfolio conditions." />
          <Proof title="Systematic / semi-systematic trader" text="Use a deterministic gate around strategy output instead of letting one signal own the final decision." />
          <Proof title="Portfolio-aware operator" text="Catch duplicate exposure, concentration and correlated risk before adding another position." />
          <Proof title="Professional desk" text="Create a shared, reviewable decision lineage instead of fragmented opinions across operators." />
        </div>
      </section>

      <section className="mt-16 rounded-[1.7rem] border border-primary/18 bg-[radial-gradient(circle_at_80%_10%,rgba(255,85,61,.11),transparent_24rem),linear-gradient(145deg,rgba(15,18,22,.95),rgba(7,9,11,.99))] p-6 sm:p-9">
        <div className="grid gap-7 lg:grid-cols-[1fr_auto] lg:items-center"><div><div className="veto-eyebrow">FASTEST WAY TO UNDERSTAND IT</div><h2 className="mt-5 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Set a risk policy. Run one BTC decision. Read the refusal logic.</h2><p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">You do not need to connect a portfolio first. The product should prove its reasoning before asking for more setup.</p></div><div className="flex flex-wrap gap-2"><Link to="/auth" className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">Create My VETO <Sparkles className="size-4"/></Link><Link to="/pricing" className="inline-flex items-center rounded-xl border border-white/[.09] px-5 py-3 text-sm font-semibold">See pricing</Link></div></div>
      </section>
    </section>
  </main>;
}

function Card({icon:Icon,title,text,featured=false}:{icon:typeof BrainCircuit;title:string;text:string;featured?:boolean}){return <div className={`rounded-2xl border p-5 ${featured?"border-primary/22 bg-primary/[.045]":"border-white/[.07] bg-white/[.018]"}`}><Icon className={`size-5 ${featured?"text-primary":"text-muted-foreground"}`}/><div className="mt-5 text-sm font-semibold">{title}</div><p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p></div>}
function Proof({title,text}:{title:string;text:string}){return <div className="rounded-2xl border border-white/[.07] bg-white/[.018] p-5"><Check className="size-4 text-pos"/><div className="mt-4 text-sm font-semibold">{title}</div><p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p></div>}
function Cell({value,veto=false}:{value:string|boolean;veto?:boolean}){return <td className={`py-3 ${veto?"font-semibold text-primary":"text-muted-foreground"}`}>{value===true?"Yes":value===false?"No":value}</td>}
