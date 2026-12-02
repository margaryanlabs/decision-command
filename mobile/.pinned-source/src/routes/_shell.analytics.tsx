import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowUpRight, Bot, DatabaseZap, Gauge, LayoutDashboard, Link2, ReceiptText, Wallet, BookOpen, ShieldCheck } from "lucide-react";
import { FactorIntelligencePanel } from "@/components/analytics/factor-intelligence-panel";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { ContinuityEvidencePanel } from "@/components/system/continuity-evidence-panel";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import {
  calculateFeeDrag,
  calculateObservedWinRate,
  performanceByAsset,
  performanceByDay,
  performanceByVenue,
} from "@/domain/consolidated-performance";
import { reconstructTrades, summarizeReconstructedTrades } from "@/domain/trade-reconstruction";
import { useI18n } from "@/lib/i18n";
import { continuityModeEnabled } from "@/lib/continuity-mode";
import { fmtSigned, fmtUsd, toneFor } from "@/lib/format";

const ledgerStatusLabel=(status:string,ru:boolean)=>{
 if(status==="LIVE") return ru?"Ledger подключён":"Ledger live";
 if(status==="LOADING") return ru?"Ledger подключается":"Ledger connecting";
 if(status==="ERROR") return ru?"Ledger временно недоступен":"Ledger temporarily unavailable";
 return ru?"Ожидаем события":"Waiting for events";
};
const outcomeEmptyLabel=(ru:boolean)=>ru?"Пока нет подтверждённых результатов":"No verified outcomes yet";

export const Route = createFileRoute("/_shell/analytics")({
  head: () => ({
    meta: [
      { title: "Outcomes — VETO" },
      {
        name: "description",
        content: "Observed outcomes, cross-venue P&L, fees, funding and execution history inside the VETO learning loop.",
      },
    ],
  }),
  component: AnalyticsPage,
});


function OutcomeDeskNav({ ru, observed }: { ru: boolean; observed: boolean }) {
  return (
    <nav className="veto-finance-nav veto-outcome-nav" aria-label={ru ? "Контекст результатов" : "Outcome workspaces"}>
      <div className="veto-outcome-nav__state" role="status" data-observed={observed}>
        <span>{ru ? "ACCOUNT LEDGER" : "ACCOUNT LEDGER"}</span>
        <strong>{observed ? (ru ? "События наблюдаются" : "Observed events") : (ru ? "Нет событий" : "No observed events")}</strong>
      </div>
      <Link to="/portfolio"><span><Wallet size={15} /></span>{ru ? "Портфель" : "Portfolio"}</Link>
      <Link to="/connections"><span><DatabaseZap size={15} /></span>{ru ? "Источники" : "Sources"}</Link>
      <Link to="/behavior-memory"><span><BookOpen size={15} /></span>Decision Memory</Link>
      <Link to="/risk"><span><ShieldCheck size={15} /></span>Risk Gate</Link>
    </nav>
  );
}

function AnalyticsPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const state = useConsolidatedLedger();
  const hasObservedLedger = state.events.length > 0;

  if (!hasObservedLedger && continuityModeEnabled) {
    return (
      <div className="veto-analytics-workspace space-y-4">
        <OutcomeDeskNav ru={ru} observed={hasObservedLedger} />
        <section className="veto-outcome-hero relative overflow-hidden rounded-[1.7rem] border p-5 md:p-8">
          <div className="relative grid gap-8 xl:grid-cols-[1fr_370px] xl:items-center">
            <div>
              <div className="veto-eyebrow">VETO / OUTCOME AUDIT</div>
              <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">
                {ru ? "Системные исследования. Личный P&L ещё не наблюдается." : "System research. Personal P&L not yet observed."}
              </h1>
              <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
                {ru
                  ? "До подключения account ledger VETO показывает системный decision → outcome → counterfactual proof. Персональный P&L при этом не придумывается."
                  : "Until an account ledger is connected, VETO shows system decision → outcome → counterfactual proof. Personal P&L is never fabricated."}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Tag tone="info">CONTINUITY MODE</Tag>
                <Tag tone="neutral">{ru ? "СИСТЕМНЫЙ КОНТЕКСТ · НЕ ЛИЧНЫЙ P&L" : "SYSTEM CONTEXT · NOT PERSONAL P&L"}</Tag>
              </div>
            </div>
            <div className="veto-audit-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="veto-eyebrow">EVIDENCE MODE</span>
                <DatabaseZap className="size-4 text-info" />
              </div>
              <div className="mt-5 text-3xl font-semibold tracking-[-.04em]">{ru ? "Контекст исследований" : "Research context"}</div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                {ru ? "Account-specific metrics появятся только после реального ledger event." : "Account-specific metrics appear only after a real ledger event."}
              </p>
            </div>
          </div>
        </section>

        <ContinuityEvidencePanel
          title={ru ? "OUTCOME AUDIT / VERIFIED CONTEXT" : "OUTCOME AUDIT / VERIFIED CONTEXT"}
          subtitle={ru ? "Системные outcomes вместо пустого персонального ledger" : "System outcomes instead of an empty personal ledger"}
        />

        <section className="grid gap-3 lg:grid-cols-2">
          <Panel title={ru ? "Что уже измеряется" : "What is already measured"}>
            <div className="space-y-2 text-xs leading-5 text-muted-foreground">
              <p>• Decision → outcome linkage</p>
              <p>• Counterfactual LONG / SHORT / WAIT</p>
              <p>• Calibration facts & shadow outcomes</p>
              <p>• Model/version lineage</p>
            </div>
          </Panel>
          <Panel title={ru ? "Персональный слой" : "Personal layer"} action={<Link2 className="size-4 text-primary" />}>
            <p className="text-xs leading-5 text-muted-foreground">
              {ru ? "Read-only account добавит ваш фактический P&L, fees, funding и execution history поверх системного proof." : "A read-only account adds your observed P&L, fees, funding and execution history on top of system proof."}
            </p>
            <Link to="/connections" className="mt-4 inline-flex items-center gap-1 rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2">
              {ru ? "Подключения" : "Connections"}<ArrowUpRight className="size-3" />
            </Link>
          </Panel>
        </section>
      </div>
    );
  }

  if (!hasObservedLedger) {
    const transportTone = state.ledgerStatus === "ERROR" ? "neg" : state.ledgerStatus === "LOADING" ? "warn" : "neutral";
    return (
      <div className="veto-analytics-workspace space-y-4">
        <OutcomeDeskNav ru={ru} observed={hasObservedLedger} />
        <section className="veto-outcome-hero relative overflow-hidden rounded-[1.7rem] border p-5 md:p-8">
          <div className="relative grid gap-8 xl:grid-cols-[1fr_370px] xl:items-center">
            <div>
              <div className="veto-eyebrow">VETO / OUTCOME AUDIT</div>
              <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">
                {ru ? "Исходы пока не наблюдаются." : "Outcomes are not observed yet."}
              </h1>
              <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
                {ru
                  ? "VETO не превращает отсутствие account/ledger evidence в $0 P&L. Метрики появятся только после реального наблюдаемого события: fill, fee, funding, realized P&L или account snapshot."
                  : "VETO does not turn missing account/ledger evidence into $0 P&L. Metrics appear only after a real observed event: fill, fee, funding, realized P&L or an account snapshot."}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Tag tone="pos">{ru?"READ-ONLY":"READ-ONLY"}</Tag>
                <Tag tone={transportTone}>{ledgerStatusLabel(state.ledgerStatus,ru)}</Tag>
                <Tag tone="neutral">{outcomeEmptyLabel(ru)}</Tag>
              </div>
            </div>
            <div className="veto-audit-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="veto-eyebrow">OUTCOME EVIDENCE</span>
                <DatabaseZap className="size-4 text-muted-foreground" />
              </div>
              <div className="mt-5 text-3xl font-semibold tracking-[-.04em]">{outcomeEmptyLabel(ru)}</div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                {ru
                  ? "Transport может быть LIVE даже при пустом ledger. Это означает, что канал работает, а не что P&L равен нулю."
                  : "Transport can be LIVE while the ledger is empty. That means the channel works, not that P&L equals zero."}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <Stat label={ru ? "Подключено площадок" : "Configured venues"} value={state.configuredVenues} />
                <Stat label={ru ? "Площадок LIVE" : "Live venues"} value={state.liveVenues} />
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Panel bodyClassName="p-4"><Stat label="Net P&L" value="—" sub={outcomeEmptyLabel(ru)} /></Panel>
          <Panel bodyClassName="p-4"><Stat label={ru?"Реализованный результат":"Realized"} value="—" sub={outcomeEmptyLabel(ru)} /></Panel>
          <Panel bodyClassName="p-4"><Stat label={ru?"Комиссии / funding":"Fees / Funding"} value="—" sub={outcomeEmptyLabel(ru)} /></Panel>
          <Panel bodyClassName="p-4"><Stat label={ru ? "События ledger" : "Ledger events"} value="0" sub={ru?"подтверждённых событий":"verified events"} /></Panel>
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
          <Panel
            title={ru ? "Что требуется для Outcome Audit" : "What Outcome Audit needs"}
            subtitle={ru ? "Только фактически наблюдаемые account events" : "Only actually observed account events"}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-hairline bg-[#09090b] p-4">
                <ReceiptText className="size-4 text-info" />
                <div className="mt-3 text-sm font-semibold">Fills / realized P&amp;L</div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {ru ? "Закрытые сделки, комиссии и фактический realized result." : "Closed trades, fees and actual realized results."}
                </p>
              </div>
              <div className="rounded-xl border border-hairline bg-[#09090b] p-4">
                <Gauge className="size-4 text-pos" />
                <div className="mt-3 text-sm font-semibold">Funding / account snapshots</div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {ru ? "Фактические funding-платежи и read-only состояние счёта." : "Actual funding payments and read-only account state."}
                </p>
              </div>
            </div>
          </Panel>
          <Panel title={ru ? "Следующее действие" : "Next action"} action={<Link2 className="size-4 text-primary" />}>
            <p className="text-xs leading-5 text-muted-foreground">
              {ru
                ? "Подключите read-only аккаунт. VETO не требует торговых прав для Outcome Audit."
                : "Connect a read-only account. VETO does not require trading authority for Outcome Audit."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/connections" className="inline-flex items-center gap-1 rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2">
                {ru ? "Подключения" : "Connections"}<ArrowUpRight className="size-3" />
              </Link>
              <Link to="/portfolio" className="inline-flex items-center gap-1 rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2">
                {ru ? "Портфель" : "Portfolio"}<ArrowUpRight className="size-3" />
              </Link>
            </div>
          </Panel>
        </section>

        <Panel title="Decision ≠ Outcome">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-3xl text-xs leading-5 text-muted-foreground">
              {ru
                ? "Decision Memory может существовать без личного P&L. Outcome Audit появляется только после наблюдаемого account evidence."
                : "Decision Memory can exist without personal P&L. Outcome Audit appears only after observed account evidence exists."}
            </p>
            <Link to="/behavior-memory" className="inline-flex items-center gap-1 rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2">
              Decision Memory<ArrowUpRight className="size-3" />
            </Link>
          </div>
        </Panel>
      </div>
    );
  }

  const byAsset = performanceByAsset(state.events);
  const byVenue = performanceByVenue(state.events);
  const byDay = performanceByDay(state.events);
  const feeDrag = calculateFeeDrag(state.events);
  const observedWinRate = calculateObservedWinRate(state.events);
  const hyper = summarizeReconstructedTrades(reconstructTrades(state.hyper.snapshot?.fills ?? []));
  const recentDays = byDay.slice(-14);
  const best = byAsset[0];
  const worst = [...byAsset].sort((a, b) => a.netPnlUsd - b.netPnlUsd)[0];

  return (
    <div className="veto-analytics-workspace space-y-4">
        <OutcomeDeskNav ru={ru} observed={hasObservedLedger} />
      <section className="veto-outcome-hero relative overflow-hidden rounded-[1.7rem] border p-5 md:p-8">
        <div className="relative grid gap-8 xl:grid-cols-[1fr_370px] xl:items-center">
          <div>
            <div className="veto-eyebrow">VETO / OUTCOME AUDIT</div>
            <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">
              {ru ? "Результат — это доказательство. Но не оправдание плохого решения." : "Outcome is evidence. It is not an excuse for a bad decision."}
            </h1>
            <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "Здесь только наблюдаемый P&L, fees, funding и execution history. Decision quality хранится отдельно и не переписывается победой или убытком."
                : "Only observed P&L, fees, funding and execution history live here. Decision quality is stored separately and cannot be rewritten by a win or loss."}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Tag tone="pos">{ru?"READ-ONLY":"READ-ONLY"}</Tag>
              <Tag tone={state.ledgerStatus === "ERROR" ? "neg" : state.ledgerStatus === "LOADING" ? "warn" : state.ledgerStatus === "LIVE" ? "pos" : "neutral"}>{ledgerStatusLabel(state.ledgerStatus,ru)}</Tag>
              <Tag tone="info">{byVenue.length} {ru?"площадок с историей":"venues with history"}</Tag>
            </div>
          </div>
          <div className="veto-audit-card veto-outcomes-ledger-card rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2"><span className="veto-eyebrow">{ru ? "РЕАЛЬНЫЙ LEDGER" : "OBSERVED LEDGER"}</span><ReceiptText className="size-4 text-info" /></div>
            <div className="mt-5 flex items-end justify-between gap-4">
              <div>
                <div className="veto-outcomes-ledger-card__label">{ru ? "Подтверждённые события" : "Observed events"}</div>
                <div className="num mt-2 text-6xl font-semibold tracking-[-.06em]">{state.summary.eventCount}</div>
              </div>
              <Tag tone={state.ledgerStatus === "LIVE" ? "pos" : "warn"}>{ledgerStatusLabel(state.ledgerStatus, ru)}</Tag>
            </div>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              {ru ? "Количество событий — размер наблюдаемой выборки, а не процент полноты данных или гарантия качества решений." : "Event count is the observed sample size, not a data-completeness score or proof of decision quality."}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Stat label={ru ? "Площадки с историей" : "Venues with history"} value={byVenue.length} />
              <Stat label="Net P&L" value={fmtSigned(state.summary.netPnlUsd)} tone={toneFor(state.summary.netPnlUsd)} />
            </div>
          </div>
        </div>
      </section>

      <section className="veto-audit-metrics grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Panel bodyClassName="p-4"><Stat label="Net P&L" value={fmtSigned(state.summary.netPnlUsd)} tone={toneFor(state.summary.netPnlUsd)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Realized" value={fmtSigned(state.summary.realizedPnlUsd)} tone={toneFor(state.summary.realizedPnlUsd)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Funding" value={fmtSigned(state.summary.fundingUsd)} tone={toneFor(state.summary.fundingUsd)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Комиссии" : "Fees"} value={fmtUsd(state.summary.feesUsd)} tone={state.summary.feesUsd > 0 ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Fee drag" value={`${feeDrag.toFixed(1)}%`} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Наблюд. win rate" : "Observed win rate"} value={observedWinRate == null ? "—" : `${observedWinRate.toFixed(0)}%`} /></Panel>
      </section>

      <FactorIntelligencePanel />

      <section className="grid gap-4 xl:grid-cols-[1.2fr_.8fr]">
        <Panel title={ru ? "Результат по площадкам" : "Performance by venue"} subtitle="Realized + funding − fees" bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead><tr className="border-b border-hairline text-left">{(ru ? ["Площадка", "Events", "Realized", "Fees", "Funding", "Net"] : ["Venue", "Events", "Realized", "Fees", "Funding", "Net"]).map((h) => <th key={h} className="label-xs px-4 py-3 font-normal">{h}</th>)}</tr></thead>
              <tbody>{byVenue.map((row) => <tr key={row.key} className="border-b border-hairline last:border-0"><td className="px-4 py-3 font-medium capitalize">{row.key}</td><td className="num px-4 py-3 text-muted-foreground">{row.events}</td><td className={`num px-4 py-3 ${toneFor(row.realizedPnlUsd)}`}>{fmtSigned(row.realizedPnlUsd)}</td><td className="num px-4 py-3 text-warn">{fmtUsd(row.feesUsd)}</td><td className={`num px-4 py-3 ${toneFor(row.fundingUsd)}`}>{fmtSigned(row.fundingUsd)}</td><td className={`num px-4 py-3 font-semibold ${toneFor(row.netPnlUsd)}`}>{fmtSigned(row.netPnlUsd)}</td></tr>)}</tbody>
            </table>
          </div>
        </Panel>
        <Panel title={ru ? "Граница уверенности" : "Confidence boundary"} subtitle={ru ? "Что VETO имеет право утверждать" : "What VETO is allowed to claim"}>
          <div className="space-y-2">
            <div className="rounded-xl border border-pos/20 bg-pos/[.04] p-3"><div className="flex items-center gap-2 text-sm font-semibold text-pos"><ReceiptText className="size-4" />{ru ? "Наблюдается напрямую" : "Directly observed"}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">P&L ledger · fees · funding · venue exposure · account equity</p></div>
            <div className="rounded-xl border border-info/20 bg-info/[.04] p-3"><div className="flex items-center gap-2 text-sm font-semibold text-info"><Gauge className="size-4" />{ru ? "Частично наблюдается" : "Partially observed"}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">{ru ? "Round-trip статистика пока наиболее надёжна для Hyperliquid fills." : "Round-trip statistics are currently most reliable for Hyperliquid fills."}</p></div>
            <div className="rounded-xl border border-hairline bg-[#09090b] p-3"><div className="flex items-center gap-2 text-sm font-semibold"><DatabaseZap className="size-4 text-muted-foreground" />{ru ? "Не придумываем" : "Not fabricated"}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">Sharpe · R distribution · strategy expectancy · edge decay</p></div>
          </div>
        </Panel>
      </section>

      <section className="veto-audit-highlights grid gap-3 lg:grid-cols-3">
        <Panel title={ru ? "Лучший наблюдаемый актив" : "Best observed asset"}><Activity className="size-4 text-pos" /><div className="mt-4 num text-4xl font-semibold">{best?.key ?? "—"}</div><div className={`num mt-1 text-sm ${toneFor(best?.netPnlUsd ?? 0)}`}>{best ? fmtSigned(best.netPnlUsd) : "—"}</div></Panel>
        <Panel title={ru ? "Слабейший наблюдаемый актив" : "Weakest observed asset"}><Activity className="size-4 text-neg" /><div className="mt-4 num text-4xl font-semibold">{worst?.key ?? "—"}</div><div className={`num mt-1 text-sm ${toneFor(worst?.netPnlUsd ?? 0)}`}>{worst ? fmtSigned(worst.netPnlUsd) : "—"}</div></Panel>
        <Panel title="Hyperliquid reconstruction"><div className="num text-4xl font-semibold">{hyper.total}</div><div className="mt-1 text-xs text-muted-foreground">{ru ? "закрытых round-trip сделок" : "closed round-trip trades"}</div><div className="mt-4 grid grid-cols-2 gap-3"><Stat label="Win rate" value={hyper.total ? `${hyper.winRate.toFixed(0)}%` : "—"} /><Stat label="Expectancy" value={hyper.total ? fmtSigned(hyper.expectancy) : "—"} tone={toneFor(hyper.expectancy)} /></div></Panel>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.2fr_.8fr]">
        <Panel title={ru ? "Результат по активам" : "Observed performance by asset"} bodyClassName="p-0">
          <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead><tr className="border-b border-hairline text-left">{(ru ? ["Актив", "Events", "Realized", "Fees", "Funding", "Net"] : ["Asset", "Events", "Realized", "Fees", "Funding", "Net"]).map((h) => <th key={h} className="label-xs px-4 py-3 font-normal">{h}</th>)}</tr></thead><tbody>{byAsset.slice(0, 20).map((row) => <tr key={row.key} className="border-b border-hairline last:border-0"><td className="num px-4 py-3 font-semibold">{row.key}</td><td className="num px-4 py-3 text-muted-foreground">{row.events}</td><td className={`num px-4 py-3 ${toneFor(row.realizedPnlUsd)}`}>{fmtSigned(row.realizedPnlUsd)}</td><td className="num px-4 py-3 text-warn">{fmtUsd(row.feesUsd)}</td><td className={`num px-4 py-3 ${toneFor(row.fundingUsd)}`}>{fmtSigned(row.fundingUsd)}</td><td className={`num px-4 py-3 font-semibold ${toneFor(row.netPnlUsd)}`}>{fmtSigned(row.netPnlUsd)}</td></tr>)}</tbody></table></div>
        </Panel>
        <Panel title={ru ? "Последние дни" : "Recent observed days"}>
          <div className="veto-audit-timeline space-y-2">{recentDays.map((day) => <div key={day.key} className="flex items-center justify-between rounded-lg border border-hairline px-3 py-2 text-xs"><span className="num text-muted-foreground">{day.key}</span><div className="text-right"><div className={`num font-semibold ${toneFor(day.netPnlUsd)}`}>{fmtSigned(day.netPnlUsd)}</div><div className="text-[10px] text-muted-foreground">{day.events} events</div></div></div>)}</div>
        </Panel>
      </section>

      <Panel title="Decision ≠ Outcome">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-3xl text-xs leading-5 text-muted-foreground">{ru ? "Outcomes отвечают, что произошло. Decision Memory отвечает, насколько качественным было решение до того, как стал известен исход." : "Outcomes answer what happened. Decision Memory answers how good the decision was before the outcome became known."}</p>
          <Link to="/behavior-memory" className="inline-flex items-center gap-1 rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2">Decision Memory<ArrowUpRight className="size-3" /></Link>
        </div>
      </Panel>

      <Panel title={ru ? "СЛЕДУЮЩИЙ ЦИКЛ" : "NEXT DECISION CYCLE"} subtitle={ru ? "outcome должен улучшать следующий процесс, а не менять прошлое":"outcomes should improve the next process, not rewrite the last one"}>
        <div className="grid gap-2 sm:grid-cols-2">
          <Link to="/app" className="group flex min-h-16 items-center gap-3 rounded-xl border border-white/[.08] bg-white/[.018] px-4 py-3 transition hover:border-white/[.14] hover:bg-white/[.03]">
            <span className="grid size-9 place-items-center rounded-lg border border-primary/15 bg-primary/[.05] text-primary"><LayoutDashboard className="size-4"/></span>
            <span className="min-w-0 flex-1"><strong className="block text-xs">{ru?"Вернуться к Decision":"Return to Decision"}</strong><small className="mt-1 block text-[10px] text-muted-foreground">{ru?"Новый контекст · новые gates · новый snapshot":"New context · new gates · new snapshot"}</small></span>
            <ArrowUpRight className="size-3.5 text-muted-foreground transition group-hover:text-foreground"/>
          </Link>
          <Link to="/bots" className="group flex min-h-16 items-center gap-3 rounded-xl border border-primary/18 bg-primary/[.035] px-4 py-3 transition hover:border-primary/28 hover:bg-primary/[.055]">
            <span className="grid size-9 place-items-center rounded-lg border border-primary/20 bg-primary/[.07] text-primary"><Bot className="size-4"/></span>
            <span className="min-w-0 flex-1"><strong className="block text-xs">VETO Agent</strong><small className="mt-1 block text-[10px] text-muted-foreground">{ru?"Следующее действие снова должно заслужить authority":"The next action must earn authority again"}</small></span>
            <ArrowUpRight className="size-3.5 text-primary"/>
          </Link>
        </div>
      </Panel>
    </div>
  );
}
