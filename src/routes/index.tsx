import { createFileRoute, Link } from "@tanstack/react-router";
import { Wordmark } from "@/components/shared/logo";
import { Panel, Tag } from "@/components/shared/primitives";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Moneyset.pro — Trading intelligence, execution and behavioral risk" },
      {
        name: "description",
        content:
          "Moneyset is an institutional-grade terminal that treats trader decision quality as the primary inefficiency: markets, execution, risk and behavior in one system.",
      },
      { property: "og:title", content: "Moneyset.pro — Trading intelligence and behavioral risk" },
      {
        property: "og:description",
        content: "Markets, execution, risk and behavioral analytics in one institutional terminal.",
      },
    ],
  }),
  component: Landing,
});

const PILLARS = [
  { title: "Intelligence", body: "Markets, derivatives positioning and a Moneyset score that ranks tradability, not hype." },
  { title: "Execution", body: "A terminal where every order passes a mandatory pre-trade risk check before it can be sent." },
  { title: "Risk", body: "Exposure, correlation, liquidation proximity and limits, computed continuously across venues." },
  { title: "Behavior", body: "Loss chasing, stop widening and edge decay detected from your own execution history." },
];

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Wordmark />
        <nav className="flex items-center gap-3">
          <Link to="/command" className="text-sm text-muted-foreground hover:text-foreground">
            Decision Command
          </Link>
          <Link
            to="/onboarding"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Get started
          </Link>
        </nav>
      </header>

      <main>
        <section className="grid-noise relative mx-auto max-w-6xl px-6 pt-16 pb-20">
          <Tag tone="info">Trading intelligence · execution · behavioral risk</Tag>
          <h1 className="ms-rise mt-5 max-w-3xl text-4xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
            The market is not your biggest inefficiency.
            <span className="block text-muted-foreground">You are.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base text-muted-foreground">
            Moneyset measures the quality of your decisions the way institutions measure risk — continuously,
            quantitatively, and before the order is sent.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/command"
              className="rounded-md bg-primary px-5 py-3 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Open Decision Command
            </Link>
            <Link to="/onboarding" className="rounded-md border border-hairline px-5 py-3 text-sm hover:bg-surface-2">
              Set up your profile
            </Link>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Demo environment · simulated market, portfolio and execution data.
          </p>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-24">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {PILLARS.map((p) => (
              <Panel key={p.title} title={p.title} className="h-full">
                <p className="text-sm text-muted-foreground">{p.body}</p>
              </Panel>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-hairline">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} Moneyset.pro</span>
          <span>Not investment advice. Simulated data throughout.</span>
        </div>
      </footer>
    </div>
  );
}
