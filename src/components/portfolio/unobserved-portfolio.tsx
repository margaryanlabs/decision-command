import { Link } from "@tanstack/react-router";
import { ArrowUpRight, DatabaseZap, EyeOff, ShieldCheck } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { ContinuityEvidencePanel } from "@/components/system/continuity-evidence-panel";
import { useMarketSafety } from "@/data/intelligence/use-market-safety";
import { continuityModeEnabled } from "@/lib/continuity-mode";
import { useI18n } from "@/lib/i18n";

export function UnobservedPortfolio() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const safety = useMarketSafety();
  const observedSafety = safety.snapshots.filter((row) =>
    safety.trustedBySymbol[row.symbol.toUpperCase()] === true && Number.isFinite(row.safety_score));
  const avgSafety = observedSafety.length
    ? Math.round(observedSafety.reduce((sum, row) => sum + row.safety_score, 0) / observedSafety.length)
    : null;
  const weakest = observedSafety.length
    ? [...observedSafety].sort((a, b) => a.safety_score - b.safety_score)[0]
    : null;

  if (continuityModeEnabled) {
    return (
      <div className="space-y-4">
        <section className="veto-ds-workspace-hero relative overflow-hidden rounded-[1.6rem] border border-white/[.09] bg-black p-5 md:p-7">
          <div className="absolute -right-28 -top-36 size-[32rem] rounded-full border border-primary/10" />
          <div className="relative grid gap-6 xl:grid-cols-[1fr_360px] xl:items-center">
            <div>
              <div className="veto-kicker">VETO / PORTFOLIO CONTROL</div>
              <h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.035em] md:text-4xl">
                {ru ? "Рыночный риск-контекст активен." : "Market risk context is active."}
              </h1>
              <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
                {ru
                  ? "Пока личный read-only портфель не подключён, VETO показывает реальный market-level risk proxy и системный outcome proof. Это не выдаётся за ваш equity, leverage или P&L."
                  : "Until a personal read-only portfolio is connected, VETO shows a real market-level risk proxy and system outcome proof. It is never presented as your equity, leverage or P&L."}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Tag tone="info">CONTINUITY MODE</Tag>
                <Tag tone={observedSafety.length ? "pos" : "neutral"}>{ru ? "ТОЛЬКО РЫНОЧНЫЕ НАБЛЮДЕНИЯ" : "MARKET OBSERVATIONS ONLY"}</Tag>
              </div>
            </div>
            <div className="rounded-2xl border border-white/[.09] bg-black p-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                <span className="veto-kicker">{ru ? "RISK PROXY" : "RISK PROXY"}</span>
              </div>
              <div className="mt-5 text-4xl font-semibold">{avgSafety == null ? "—" : `${avgSafety}/100`}</div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                {weakest
                  ? `${weakest.symbol} · ${weakest.verdict} · ${Math.round(weakest.safety_score)}/100`
                  : ru ? "Нет свежих подтверждённых наблюдений рыночного риска." : "No fresh verified market safety observations."}
              </p>
            </div>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Panel bodyClassName="p-4"><Stat label={ru ? "Активов в safety universe" : "Safety universe"} value={observedSafety.length} /></Panel>
          <Panel bodyClassName="p-4"><Stat label={ru ? "Средний safety" : "Average safety"} value={avgSafety == null ? "—" : `${avgSafety}/100`} /></Panel>
          <Panel bodyClassName="p-4"><Stat label={ru ? "Самый слабый контекст" : "Weakest context"} value={weakest?.symbol ?? "—"} /></Panel>
          <Panel bodyClassName="p-4"><Stat label={ru ? "Вердикт" : "Verdict"} value={weakest?.verdict ?? "—"} /></Panel>
        </section>

        <ContinuityEvidencePanel
          title={ru ? "PORTFOLIO / VERIFIED SYSTEM CONTEXT" : "PORTFOLIO / VERIFIED SYSTEM CONTEXT"}
          subtitle={ru ? "Реальные market/outcome данные до подключения персонального account evidence" : "Real market/outcome evidence until personal account evidence is connected"}
        />

        <Panel title={ru ? "Граница данных" : "Data boundary"}>
          <div className="space-y-3 text-xs leading-5 text-muted-foreground">
            <div className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-pos" /><p>{ru ? "Market safety, decisions, outcomes и counterfactuals — реальные." : "Market safety, decisions, outcomes and counterfactuals are real."}</p></div>
            <div className="flex gap-3"><DatabaseZap className="mt-0.5 size-4 shrink-0 text-info" /><p>{ru ? "Personal equity/leverage/P&L не синтезируются и не используются для live execution." : "Personal equity/leverage/P&L are not synthesized and are not used for live execution."}</p></div>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="veto-ds-workspace-hero relative overflow-hidden rounded-[1.6rem] border border-white/[.09] bg-black p-5 md:p-7">
        <div className="absolute -right-28 -top-36 size-[32rem] rounded-full border border-primary/10" />
        <div className="relative grid gap-6 xl:grid-cols-[1fr_360px] xl:items-center">
          <div>
            <div className="veto-kicker">VETO / PORTFOLIO CONTROL</div>
            <h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.035em] md:text-4xl">
              {ru ? "Риск портфеля пока не наблюдается." : "Portfolio risk is not observed yet."}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "VETO не подставляет нулевые позиции, нулевое плечо или нулевую концентрацию, когда read-only аккаунт не подключён. Неизвестность остаётся неизвестностью."
                : "VETO does not substitute zero positions, zero leverage or zero concentration when no read-only account is connected. Unknown remains unknown."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Tag tone="neutral">{ru?"НУЖНО ПОДКЛЮЧЕНИЕ":"CONNECTION NEEDED"}</Tag>
              <Tag tone="neutral">{ru?"РИСК ПОКА НЕ РАССЧИТАН":"RISK NOT CALCULATED YET"}</Tag>
            </div>
          </div>
          <div className="rounded-2xl border border-white/[.09] bg-black p-5">
            <div className="flex items-center gap-2">
              <EyeOff className="size-4 text-primary" />
              <span className="veto-kicker">{ru?"ПОРТФЕЛЬ":"PORTFOLIO"}</span>
            </div>
            <div className="mt-5 text-3xl font-semibold">{ru?"Не подключён":"Not connected"}</div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {ru
                ? "Подключите read-only источник. До этого VETO не использует неизвестный портфель для допуска капитала."
                : "Connect a read-only source. Until then, VETO will not use an unknown portfolio for capital admission."}
            </p>
            <Link
              to="/connections"
              className="mt-5 inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary transition hover:bg-primary/15"
            >
              {ru ? "Подключить read-only" : "Connect read-only"}
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {["Equity", "Gross exposure", "Net exposure", "Gross leverage", "Venue concentration", "Unrealized P&L"].map((label) => (
          <Panel key={label} bodyClassName="p-4">
            <Stat label={label} value="—" />
          </Panel>
        ))}
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        <Panel title={ru ? "Что VETO знает" : "What VETO knows"}>
          <div className="space-y-3 text-xs leading-5 text-muted-foreground">
            <div className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-foreground" /><p>{ru ? "Market/decision evidence продолжает работать независимо от личного портфеля." : "Market and decision evidence continues to operate independently of the personal portfolio."}</p></div>
            <div className="flex gap-3"><DatabaseZap className="mt-0.5 size-4 shrink-0 text-foreground" /><p>{ru ? "Paper Portfolio может использоваться для симуляции, но никогда не выдаётся за observed exchange equity." : "Paper Portfolio may be used for simulation but is never presented as observed exchange equity."}</p></div>
          </div>
        </Panel>
        <Panel title={ru ? "Что заблокировано" : "What remains locked"}>
          <div className="space-y-2 text-xs leading-5 text-muted-foreground">
            <p>• {ru ? "Position sizing по реальному equity" : "Position sizing against observed equity"}</p>
            <p>• {ru ? "Gross/net leverage и концентрация venue" : "Gross/net leverage and venue concentration"}</p>
            <p>• {ru ? "Portfolio heat и существующая экспозиция" : "Portfolio heat and existing exposure"}</p>
            <p>• {ru ? "Любое реальное исполнение сделки" : "Any live trade execution"}</p>
          </div>
        </Panel>
      </section>
    </div>
  );
}
