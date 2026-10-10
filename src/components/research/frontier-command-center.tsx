import { useEffect, useState } from "react";
import { stagedRealForwardPlans } from "@/data/frontier-real-forward-plans";
import {
  ArrowUpRight, Bot, Database, FileClock, Fingerprint,
  FlaskConical, LockKeyhole, Network, ShieldAlert, ShieldCheck,
} from "lucide-react";
import {
  parseFrontierLedger, verifyFrontierLedgerDigest,
  type FrontierPublicLedger,
} from "@/lib/frontier-public-ledger";

type View = "overview" | "experiments" | "forward" | "memory" | "worker" | "scientists";

const TABS: Array<{ id: View; en: string; ru: string }> = [
  { id: "overview", en: "Research registry", ru: "Реестр гипотез" },
  { id: "experiments", en: "Experiment history", ru: "История экспериментов" },
  { id: "forward", en: "Forward validation", ru: "Проверка на будущих данных" },
  { id: "memory", en: "Scientific memory", ru: "Научная память" },
  { id: "worker", en: "Research worker", ru: "Исследовательский worker" },
  { id: "scientists", en: "Scientific reviewers", ru: "Научные исследователи" },
];

function usePublicLedger() {
  const [state, setState] = useState<{ kind: "loading" | "ready" | "unavailable"; data?: FrontierPublicLedger }>({ kind: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch("/research/frontier-ledger-v1.json", {
          signal: controller.signal,
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Evidence publication unavailable");
        const rawText = await response.text();
        if (rawText.length > 350_000) throw new Error("Excessive evidence payload");
        const parsed: unknown = JSON.parse(rawText);
        const data = parseFrontierLedger(parsed);
        const signatureMatches = await verifyFrontierLedgerDigest(parsed, rawText);
        if (!signatureMatches) throw new Error("Ledger integrity mismatch");
        if (!controller.signal.aborted) setState({ kind: "ready", data });
      } catch {
        if (!controller.signal.aborted) setState({ kind: "unavailable" });
      }
    };
    void load();
    return () => controller.abort();
  }, []);
  return state;
}

export function FrontierCommandCenter({ ru }: { ru: boolean }) {
  const state = usePublicLedger();
  const [tab, setTab] = useState<View>("overview");
  const d = state.data;

  return (
    <section id="command-center" className="scroll-mt-48 border-b border-white/[.08] py-14 sm:py-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[.16em] text-[#ff7869]">
          <Network className="size-4" />
          RESEARCH COMMAND CENTER / PUBLIC
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-white/[.13] bg-white/[.025] px-3 py-1.5 text-[10px] font-semibold tracking-[.08em] text-white/65">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-[#efbc77]" />
          {ru ? "ПУБЛИКАЦИЯ · НЕ LIVE" : "PUBLISHED SNAPSHOT · NOT LIVE"}
        </div>
      </div>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1.14fr_.86fr] lg:items-end">
        <h2 className="text-[clamp(2.3rem,4.8vw,4.9rem)] font-semibold leading-[.98] tracking-[-.06em]">
          {ru ? <>Научная память.<br/><span className="text-white/35">Без иллюзий.</span></> : <>A scientific memory.<br/><span className="text-white/35">Not a claim machine.</span></>}
        </h2>
        <p className="max-w-2xl text-sm leading-7 text-white/55">
          {ru
            ? "Реестр гипотез, история настоящих вычислительных запусков и зафиксированная работа научных ролей. Числа обновляются только после проверенной публикации исследовательского архива."
            : "An inspectable registry of hypotheses, actual computational runs and documented reviewer activity. Counts only change after an explicitly reviewed evidence publication."}
        </p>
      </div>

      <div className="mt-9 overflow-hidden rounded-[1.5rem] border border-white/[.09] bg-[linear-gradient(145deg,#121416,#08090b)]">
        {state.kind === "loading" ? (
          <div role="status" className="flex min-h-[330px] items-center justify-center px-6 text-sm text-white/55">
            {ru ? "Проверяем опубликованный научный реестр…" : "Checking published scientific evidence…"}
          </div>
        ) : state.kind !== "ready" || !d ? (
          <div role="alert" className="flex min-h-[330px] flex-col items-center justify-center px-6 text-center">
            <ShieldAlert className="size-7 text-[#efbc77]" />
            <h3 className="mt-5 text-lg font-semibold">{ru ? "Реестр временно недоступен" : "Evidence registry unavailable"}</h3>
            <p className="mt-3 max-w-md text-xs leading-6 text-white/50">
              {ru ? "Мы не подставляем нули или придуманные эксперименты, когда проверка источника не прошла."
                : "When source validation fails we do not substitute invented runs, zeroes or simulated activity."}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-px bg-white/[.09] lg:grid-cols-6">
              <Metric value={d.hypotheses.length} label={ru ? "Гипотезы" : "Hypotheses"} />
              <Metric value={d.experiments.length} label={ru ? "Записанные эксперименты" : "Ledger experiments"} />
              <Metric value={d.cycles.length} label={ru ? "Исследовательские циклы" : "Recorded cycles"} />
              <Metric value={d.workerRuns.length} label={ru ? "Проверенные запуски" : "Reviewed worker runs"} />
              <Metric value={d.agentActivity.length} label={ru ? "Ответы научных ролей" : "AI-review records"} />
              <Metric value={d.verifiedDiscoveries} label={ru ? "Доказанные открытия" : "Verified discoveries"} emphasize />
            </div>

            <div className="grid min-w-0 lg:grid-cols-[205px_minmax(0,1fr)]">
              <aside className="border-b border-white/[.075] p-3 lg:border-b-0 lg:border-r lg:p-4">
                <div className="mb-3 px-3 pt-3 font-mono text-[10px] tracking-[.15em] text-white/35">
                  {ru ? "НАВИГАЦИЯ" : "SCIENTIFIC LEDGER"}
                </div>
                <div role="tablist" aria-label={ru ? "Разделы научного реестра" : "Scientific ledger sections"} className="flex gap-1 overflow-x-auto lg:flex-col">
                  {TABS.map((item, index) => (
                    <button key={item.id} type="button" role="tab"
                      aria-selected={tab === item.id} aria-controls="frontier-research-panel"
                      onClick={() => setTab(item.id)}
                      className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-left text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff553d] lg:w-full ${tab === item.id ? "bg-[#ff553d]/[.10] text-[#ff866f]" : "text-white/45 hover:bg-white/[.06] hover:text-white"}`}
                    ><span className="font-mono text-[10px] opacity-55">0{index + 1}</span>{ru ? item.ru : item.en}</button>
                  ))}
                </div>
                <div className="mt-7 hidden rounded-xl border border-white/[.06] bg-black/20 p-3 lg:block">
                  <div className="flex items-center gap-2 text-[#efbc77]"><LockKeyhole className="size-3.5" /><span className="font-mono text-[9px]">RESEARCH ONLY</span></div>
                  <p className="mt-3 text-[11px] leading-5 text-white/40">
                    {ru ? "Исследования не управляют исполнением сделок." : "No authority to trade or promote models."}
                  </p>
                </div>
              </aside>

              <div id="frontier-research-panel" role="tabpanel" className="min-w-0 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[.075] pb-4">
                  <div>
                    <div className="font-mono text-[10px] tracking-[.16em] text-[#ff7869]">
                      {tab === "overview" ? "HYPOTHESIS REGISTER" : tab === "experiments" ? "IMMUTABLE EXPERIMENT LOG" : tab === "forward" ? "PROSPECTIVE HOLDOUT PROTOCOL" : tab === "memory" ? "LONGITUDINAL RESEARCH MEMORY" : tab === "worker" ? "WORKER EVIDENCE AUDIT" : "SCIENTIFIC ROLE AUDIT"}
                    </div>
                    <h3 className="mt-2 text-lg font-semibold tracking-[-.03em]">
                      {tab === "overview"
                        ? (ru ? "Исследовательский портфель" : "Research portfolio")
                        : tab === "experiments"
                          ? (ru ? "Вычислительные доказательства" : "Actual computational records")
                          : tab === "forward"
                            ? (ru ? "Проверка на ещё неизвестных данных" : "Pre-registered future observations")
                          : tab === "memory"
                            ? (ru ? "Память научных экспериментов" : "Scientific continuity and overlap")
                          : tab === "worker"
                            ? (ru ? "Проверенные запуски Research Worker" : "Reviewed research worker runs")
                            : (ru ? "История научных проверок" : "Review activity history")}
                    </h3>
                  </div>
                  <span className="rounded-md border border-[#efbc77]/[.22] bg-[#efbc77]/[.055] px-2.5 py-1.5 font-mono text-[9px] text-[#efbc77]">
                    {d.publicationMode.startsWith("EDITORIAL") ? "EDITORIAL SEED" : "REVIEWED EXPORT"}
                  </span>
                </div>

                {tab === "overview" && (
                  <div className="mt-4 space-y-3">
                    {d.hypotheses.map((item) => (
                      <div key={item.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/[.08] bg-white/[.02] px-4 py-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <div className="break-all font-mono text-[10px] text-[#ff806a]">{item.id}</div>
                          <h4 className="mt-2 text-sm font-semibold">{ru ? item.titleRu : item.titleEn}</h4>
                          <p className="mt-2 text-[11px] leading-6 text-white/50">{ru ? item.assessmentRu : item.assessmentEn}</p>
                        </div>
                        <span className="shrink-0 self-start rounded-md border border-white/[.1] px-2 py-1.5 font-mono text-[9px] text-[#efbc77]">
                          {item.status.includes("AWAITING") ? "AWAITING L2" : "INCONCLUSIVE"}
                        </span>
                      </div>
                    ))}
                    <div className="mt-6">
                      <div className="mb-3 flex items-center gap-2 font-mono text-[10px] text-white/50">
                        <FileClock className="size-4" /> {ru ? "ОПУБЛИКОВАННЫЕ ОТЧЁТЫ" : "DOCUMENTED PILOT REPORTS"}
                      </div>
                      {d.reportedStudies.map((study) => (
                        <a key={study.id} href={study.reportPath}
                          className="flex min-w-0 items-start justify-between gap-4 rounded-xl border border-white/[.08] bg-[#ff553d]/[.025] px-4 py-4 transition hover:border-[#ff553d]/[.24]">
                          <div className="min-w-0"><span className="font-mono text-[10px] text-[#ff806a]">{study.id} · {study.publishedOn}</span>
                            <div className="mt-2 text-sm font-semibold">{ru ? study.titleRu : study.titleEn}</div>
                            <p className="mt-2 text-[11px] leading-6 text-white/50">{ru ? study.noticeRu : study.noticeEn}</p>
                          </div><ArrowUpRight className="size-4 shrink-0 text-[#ff806a]" /></a>
                      ))}
                    </div>
                    {d.questions.length ? <div className="mt-4 rounded-lg border border-white/[.08] p-3 text-xs text-white/55">
                      {ru ? "Новых научных вопросов на проверке:" : "New proposed research questions:"} {d.questions.length}
                      <span className="ml-2 text-[#efbc77]">UNVERIFIED · NOT EXECUTABLE</span>
                    </div> : null}
                  </div>
                )}

                {tab === "experiments" && (
                  <div className="mt-4 space-y-3">
                    {d.experiments.length === 0 ? (
                      <EmptyState icon={Database} title={ru ? "Выгруженных записей пока нет" : "No registered experiment runs published"}
                        text={ru ? "Предварительный отчёт P04 доступен выше, но его численные результаты не выдаются за независимые записи в SQLite-реестре. После реального запуска и проверки здесь появится история."
                          : "The historical P04 pilot remains a separate reported study — not a fabricated SQLite experiment entry. Actual reviewed records will appear after an executed and published run."} />
                    ) : d.experiments.map((item) => (
                      <div key={item.id} className="rounded-xl border border-white/[.075] bg-white/[.025] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[#ff806a]">{item.id.slice(0, 18)}…</span>
                          <span className="font-mono text-[10px] text-[#efbc77]">EXPLORATORY · NOT REPLICATED</span>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                          <Detail value={formatDelta(item.brierDelta)} label="Δ Brier" />
                          <Detail value={String(item.testObservations)} label="OOS observations" />
                          <Detail value={item.descriptiveCi[0] <= 0 && item.descriptiveCi[1] >= 0 ? "INCLUDES ZERO" : "EXCLUDES ZERO"} label="Descriptive 95% CI" />
                        </div>
                        <div className="mt-4 border-t border-white/[.08] pt-3 font-mono text-[9px] leading-5 text-white/45">
                          {item.recordedAtUtc} · SHA256 {item.dataSha256.slice(0, 16)}… · BLOCKED FROM VETO
                        </div>
                      </div>
                    ))}
                    {d.missions.length > 0 && <div className="mt-4 rounded-xl border border-white/[.08] bg-black/20 px-4 py-4 text-xs leading-6 text-white/60">
                      {d.missions.length} {ru ? "исследовательских миссий по нескольким активам; это не независимые эксперименты." : "multi-asset missions recorded; these do not imply independent replication."}
                    </div>}
                    <div className="rounded-xl border border-white/[.09] bg-[linear-gradient(115deg,rgba(255,85,61,.06),rgba(6,8,10,.5))] p-5">
                      <div className="flex items-center gap-2 font-mono text-[10px] tracking-[.12em] text-[#ff806a]">
                        <Fingerprint className="size-4" />
                        EVIDENCE INTEGRITY / v0.9
                      </div>
                      {!d.integrityAssessment ? (
                        <p className="mt-4 text-xs leading-6 text-white/55">
                          {ru
                            ? "Проверенный исследовательский архив ещё не опубликован. Результаты предварительного отчёта P04 нельзя считать подтверждённой восстановимой историей."
                            : "No reviewed research integrity audit has been published. Earlier P04 pilot observations are not verified recoverable experimental history."}
                        </p>
                      ) : (
                        <>
                          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                            <Detail value={String(d.integrityAssessment.auditedMissions)} label={ru ? "Проверенные миссии" : "Audited missions"} />
                            <Detail value={String(d.integrityAssessment.availableRawSourceFingerprints)}
                              label={ru ? "Доступные исходные наборы" : "Available raw dataset fingerprints"} />
                            <Detail value={String(d.integrityAssessment.missingRawSourceFingerprints)}
                              label={ru ? "Недостающие исходные наборы" : "Missing raw dataset fingerprints"} />
                          </div>
                          <div className="mt-4 rounded-lg border border-white/[.08] px-3 py-3 text-[11px] leading-5 text-white/60">
                            {d.integrityAssessment.missingRawSourceFingerprints > 0
                              ? (ru
                                ? "Архив не содержит все прежние исходные свечи. Полная историческая воспроизводимость не подтверждена."
                                : "Older source candles are missing. Full historical replay is not available.")
                              : (ru
                                ? "Все зарегистрированные отпечатки исходных наборов имеют локальные файлы. Это не доказывает подлинность данных биржи."
                                : "Registered source fingerprints have local payloads. This is not an exchange-data authenticity proof.")}
                          </div>
                        </>
                      )}
                    </div>
                    <div className="flex items-start gap-3 rounded-xl border border-white/[.08] bg-black/20 p-4 text-xs leading-6 text-white/50">
                      <Fingerprint className="mt-1 size-4 shrink-0 text-[#ff806a]" />
                      <span>{ru ? "ID и SHA256 позволяют обнаруживать изменения опубликованных записей. Хеш не подтверждает подлинность биржевого источника и не заменяет независимую репликацию."
                        : "Record IDs and SHA256 help identify altered published evidence. A checksum does not verify exchange provenance or substitute for independent replication."}</span>
                    </div>
                  </div>
                )}

                {tab === "forward" && (
                  <div className="mt-4 space-y-4">
                    <div className="relative overflow-hidden rounded-xl border border-[#ff6652]/[.19] bg-[linear-gradient(135deg,rgba(255,85,61,.09),rgba(8,9,11,.85))] p-5">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-[.12em] text-[#ff806a]">
                        E1A · PROSPECTIVE SCIENCE / NOT FINANCIAL ADVICE
                      </div>
                      <h4 className="mt-3 text-xl font-semibold tracking-[-.035em]">
                        {ru ? "Гипотеза фиксируется раньше результата." : "The hypothesis must precede the result."}
                      </h4>
                      <p className="mt-3 max-w-3xl text-[11px] leading-6 text-white/55">
                        {ru
                          ? "Мы фиксируем исходную обучающую выборку, код и дату будущего теста. После закрытия всех свечей сравниваем два метода на заранее выбранных 96 или 192 наблюдениях — без переобучения на будущем отрезке."
                          : "We freeze the training sample, implementation and future test date. After every candle closes, we compare two methods on a fixed 96- or 192-observation holdout, without training on its labels."}
                      </p>
                      <div className="mt-5 flex flex-wrap gap-2">
                        {["FROZEN MODEL", "FUTURE LABELS", "NO TRADING", "HUMAN REVIEW"].map((s) => (
                          <span key={s} className="rounded-md border border-white/[.12] bg-black/30 px-2.5 py-1.5 font-mono text-[9px] text-white/65">{s}</span>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#ff765f]/20 bg-[linear-gradient(155deg,#151416,#0d0e10)] p-4 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-[.15em] text-[#ff806a]">
                            PROJECT ZERO / PRIVATE SOURCE COMMITMENT
                          </div>
                          <h4 className="mt-2 text-lg font-semibold text-white">
                            {ru ? "Три протокола зафиксированы до будущих наблюдений" : "Three future-study plans committed before observation"}
                          </h4>
                        </div>
                        <div className="rounded-full border border-[#efbc77]/25 bg-[#efbc77]/[.07] px-3 py-1.5 font-mono text-[9px] text-[#efbc77]">
                          COMMITTED · PENDING RESULT
                        </div>
                      </div>
                      <p className="mt-3 text-[11px] leading-6 text-white/55">
                        {ru
                          ? "Это реальные закрытые рыночные данные BTC, ETH и SOL, сохранённые с протоколом проверки в приватном GitHub. Это ещё НЕ результат исследования и НЕ одобренная публичная научная публикация."
                          : "Real previously closed BTC, ETH and SOL market observations were saved alongside fixed future protocols in private GitHub. These are NOT evaluated results or approved scientific publications."}
                      </p>
                      <div className="mt-5 grid gap-3 lg:grid-cols-3">
                        {stagedRealForwardPlans.plans.map((plan) => (
                          <div key={plan.planSha256} className="rounded-xl border border-white/[.09] bg-black/20 px-4 py-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-sm font-bold text-white">{plan.symbol.replace("USDT", " / USDT")}</span>
                              <span className="rounded border border-[#ff7b68]/25 px-2 py-1 font-mono text-[9px] text-[#ff8d79]">
                                0 RESULT
                              </span>
                            </div>
                            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/[.08]">
                              <div className="h-full w-1/3 rounded-full bg-[#ff6652]" />
                            </div>
                            <div className="mt-3 flex justify-between font-mono text-[9px] text-white/50">
                              <span>INPUT LOCKED</span><span>FUTURE</span><span>REVIEW</span>
                            </div>
                            <div className="mt-5 space-y-2 border-t border-white/[.07] pt-3 font-mono text-[10px] text-white/60">
                              <div>{plan.trainingBars} {ru ? "закрытых свечей" : "closed train candles"}</div>
                              <div>{ru ? "Начало" : "Start"} · {plan.holdoutStartUtc.slice(0, 16).replace("T", " ")} UTC</div>
                              <div>{ru ? "Результат не раньше" : "Earliest result"} · {plan.firstEligibleResultUtc.slice(0, 16).replace("T", " ")} UTC</div>
                              <div className="break-all pt-1 text-[9px] text-white/35">PLAN {plan.planSha256.slice(0, 24)}…</div>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="mt-4 border-t border-white/[.07] pt-3 font-mono text-[10px] leading-6 text-white/40">
                        SOURCE COMMIT {stagedRealForwardPlans.sourceCommit.slice(0, 12)} ·
                        {ru
                          ? " закрытые исходные данные · код зафиксирован · внешний независимый timestamp не подтверждён · торговля заблокирована"
                          : " closed market inputs · source code frozen · no independent timestamp attestation · trading blocked"}
                      </p>
                    </div>
                    {d.forwardStudies.length === 0 ? (
                      <EmptyState icon={FlaskConical}
                        title={ru ? "Новых опубликованных предварительно зарегистрированных проверок пока нет" : "No reviewed prospective trials have been published"}
                        text={ru
                          ? "Три реальных плана уже сохранены в приватном GitHub, но ещё не опубликованы в утверждённом научном реестре. Будущих результатов пока нет."
                          : "Three plans exist in private GitHub but have not entered the approved public evidence ledger. No future outcomes have been observed or reviewed."} />
                    ) : d.forwardStudies.map((trial) => (
                      <div key={trial.planId} className="rounded-xl border border-white/[.09] bg-white/[.025] px-4 py-5 sm:px-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="font-mono text-[11px] font-semibold text-white">{trial.symbol}</span>
                          <span className="rounded-md border border-[#efbc77]/20 px-2.5 py-1.5 font-mono text-[9px] text-[#efbc77]">
                            {trial.result ? "EXPLORATORY / EVALUATED" : "LOCAL PLAN / AWAITING FUTURE"}
                          </span>
                        </div>
                        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                          <Detail value={trial.holdoutStartUtc.slice(0, 16).replace("T", " ") + " UTC"} label={ru ? "Замороженное начало" : "Locked future start"} />
                          <Detail value={String(trial.holdoutBars)} label={ru ? "Будущие наблюдения" : "Future observations"} />
                          <Detail value={trial.result ? formatDelta(trial.result.brierDelta) : "AWAITING"}
                            label={ru ? "Δ Brier · без торговых решений" : "Δ Brier · research only"} />
                        </div>
                        {trial.result && (
                          <div className="mt-4 rounded-lg border border-white/[.09] bg-black/25 p-3">
                            <div className="font-mono text-[10px] text-white/55">
                              {ru ? "Описательный доверительный интервал 95%" : "Descriptive 95% bootstrap interval"}
                            </div>
                            <div className="mt-2 font-mono text-xs font-semibold text-white">
                              [{formatDelta(trial.result.descriptiveCi[0])}, {formatDelta(trial.result.descriptiveCi[1])}]
                            </div>
                            <p className="mt-2 text-[11px] leading-5 text-[#efbc77]">
                              {ru ? "Без независимого подтверждения и поправки на множественные проверки." : "Not independently replicated or multiple-test-adjusted."}
                            </p>
                          </div>
                        )}
                        <div className="mt-4 break-all border-t border-white/[.06] pt-4 font-mono text-[9px] text-white/45">
                          PLAN SHA256 {trial.planId} · NO EXTERNAL TIMESTAMP ATTESTATION
                        </div>
                      </div>
                    ))}
                    <p className="text-[11px] leading-6 text-white/45">
                      {ru
                        ? "Время фиксации на локальном компьютере не подтверждает, что протокол действительно существовал до появления будущих цен. Нужен независимый временной штамп и внешняя проверка — здесь такого подтверждения пока нет."
                        : "A local computer clock does not prove the protocol existed before future prices were known. Independent timestamp attestation and external replication remain separate requirements."}
                    </p>
                  </div>
                )}

                {tab === "memory" && (
                  <div className="mt-4 space-y-4">
                    {!d.memorySummary ? (
                      <EmptyState icon={Database}
                        title={ru ? "Научная память пока не опубликована" : "No reviewed scientific memory published"}
                        text={ru
                          ? "Данные появятся только после реального выполнения миссий, сохранения истории и отдельной научной проверки. Пустой экран — не имитация живой лаборатории."
                          : "Continuity appears only after actual mission execution, content-addressed archival and separate scientific review. This is not a simulated live laboratory."} />
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          <Detail value={String(d.memorySummary.missionCount)}
                            label={ru ? "Архивированные миссии" : "Reviewed missions"} />
                          <Detail value={String(d.memorySummary.highOverlapObservations)}
                            label={ru ? "Сильные перекрытия" : "High-overlap windows"} />
                          <Detail value={String(d.memorySummary.fullyOverlappingRetests)}
                            label={ru ? "Повторное использование выборки" : "Fully reused periods"} />
                        </div>
                        <div className="space-y-3 pt-3">
                          {d.memorySummary.assets.map((asset) => {
                            const pct = Math.min(100, Math.max(0,
                              asset.totalObservedBars ? asset.uniqueTimeBars / asset.totalObservedBars * 100 : 0));
                            return <div key={asset.symbol}
                              className="rounded-xl border border-white/[.08] bg-white/[.025] p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="font-mono text-xs font-semibold text-white">{asset.symbol}</div>
                                <span className="font-mono text-[10px] text-[#efbc77]">
                                  {asset.missionCount} {ru ? "проверок" : "missions"} · {Math.round(asset.latestOverlapFraction * 100)}% {ru ? "перекрытие последней" : "latest overlap"}
                                </span>
                              </div>
                              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[.08]">
                                <div className="h-full rounded-full bg-[#ff6652]" style={{ width: `${pct}%` }} />
                              </div>
                              <div className="mt-2 flex flex-wrap justify-between gap-2 font-mono text-[10px] text-white/45">
                                <span>{asset.uniqueTimeBars.toLocaleString()} / {asset.totalObservedBars.toLocaleString()} {ru ? "уникальных по времени баров" : "distinct time bars"}</span>
                                <span>Δ BRIER {formatDelta(asset.latestBrierDelta)}</span>
                              </div>
                              {asset.mixedDeltaSigns && (
                                <p className="mt-3 text-[11px] leading-5 text-[#efbc77]">
                                  {ru ? "Знак изменения ошибки менялся между проверками; устойчивость не доказана." : "The direction of error change reversed across runs; no stable effect established."}
                                </p>
                              )}
                            </div>;
                          })}
                        </div>
                        <div className="rounded-xl border border-[#efbc77]/20 bg-[#efbc77]/[.04] p-4">
                          <div className="font-mono text-[10px] font-semibold text-[#efbc77]">
                            {ru ? "НЕЗАВИСИМАЯ РЕПЛИКАЦИЯ НЕ ПОДТВЕРЖДЕНА" : "INDEPENDENT REPLICATION NOT ESTABLISHED"}
                          </div>
                          <p className="mt-2 text-[11px] leading-6 text-white/55">
                            {ru
                              ? "Уникальные по времени бары — не доказательство статистической независимости. Активы могут двигаться под влиянием одних и тех же рыночных факторов."
                              : "Distinct timestamps do not establish independent evidence. Assets may still share risk factors, selection effects and market regimes."}
                          </p>
                        </div>
                        <div>
                          <h4 className="mb-3 font-mono text-[10px] uppercase tracking-[.12em] text-white/55">
                            {ru ? "Предложенные проверки — не открытия" : "Proposed next tests — not discoveries"}
                          </h4>
                          <div className="space-y-2">
                            {d.memorySummary.proposedQuestions.map((q) => (
                              <div key={q.id} className="rounded-lg border border-white/[.07] px-4 py-3">
                                <p className="text-xs leading-6 text-white/75">{ru ? q.titleRu : q.titleEn}</p>
                                <span className="mt-2 block font-mono text-[9px] text-[#efbc77]">AWAITING PROTOCOL APPROVAL</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {tab === "worker" && (
                  <div className="mt-4 space-y-3">
                    {d.workerRuns.length === 0 ? (
                      <EmptyState icon={Database}
                        title={ru ? "Публичных запусков пока нет" : "No reviewed worker runs published"}
                        text={ru
                          ? "Реальный worker запускается отдельно от сайта, а его результаты публикуются только после проверки. Сама настройка расписания не означает, что он уже работает."
                          : "The research worker runs outside the website. Its records appear here only after explicit review and publication. A schedule in source code does not prove execution."} />
                    ) : d.workerRuns.slice(-30).reverse().map((run) => (
                      <div key={run.id} className="rounded-xl border border-white/[.09] bg-white/[.025] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="break-all font-mono text-[11px] text-[#ff806a]">RUN {run.id.slice(0, 20)}…</span>
                          <span className={`rounded-md border px-2 py-1.5 font-mono text-[10px] ${run.status === "FAILED_CLOSED" ? "border-[#e89476]/25 text-[#e89476]" : "border-[#a9d8be]/25 text-[#a9d8be]"}`}>
                            {run.status === "FAILED_CLOSED" ? "FAILED / SAFE" : "EXPLORATORY / REVIEWED"}
                          </span>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-white/60">
                          <span>{run.assets.join(" · ")}</span>
                          <span>{run.validatedAcquisitions} {ru ? "валидированных источников" : "verified local inputs"}</span>
                          <span>{new Date(run.finishedAtUtc).toISOString().slice(0, 16).replace("T", " ")} UTC</span>
                        </div>
                        <div className="mt-3 break-all font-mono text-[10px] text-white/40">RECEIPT SHA256 {run.evidenceSha256}</div>
                      </div>
                    ))}
                    <div className="flex items-start gap-3 rounded-xl border border-white/[.07] bg-black/20 p-4 text-[11px] leading-6 text-white/50">
                      <ShieldCheck className="mt-1 size-4 shrink-0 text-[#ff806a]" />
                      <span>{ru
                        ? "Эти сведения из проверенных файлов, а не из live-биржи. Фоновые научные расчёты не дают торговых полномочий."
                        : "This panel reads reviewed publication files, not live exchange activity. A scheduled scientific calculation never grants trading authority."}</span>
                    </div>
                  </div>
                )}

                {tab === "scientists" && (
                  <div className="mt-4 space-y-3">
                    {[
                      ["mathematical_theorist", "Mathematical theorist", "Математический исследователь", FlaskConical],
                      ["adversarial_scientist", "Scientific falsifier", "Научный критик", ShieldAlert],
                      ["independent_replication_planner", "Replication planner", "Проверка воспроизводимости", Bot],
                    ].map(([role, en, ruTitle, Icon]) => {
                      const IconComp = Icon as typeof FlaskConical;
                      const records = d.agentActivity.filter((x) => x.role === role);
                      return <div key={role as string} className="flex min-w-0 items-start justify-between gap-4 rounded-xl border border-white/[.08] bg-white/[.02] p-4">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#ff553d]/20 bg-[#ff553d]/[.06] text-[#ff806a]"><IconComp className="size-4" /></div>
                          <div><h4 className="text-sm font-semibold">{ru ? ruTitle as string : en as string}</h4>
                            <p className="mt-1 text-[11px] leading-5 text-white/45">{ru ? "Роль в исследовательском коде; не считается научным доказательством." : "Programmed research role; not independent empirical evidence."}</p></div>
                        </div>
                        <div className="min-w-[55px] text-right"><div className="font-mono text-xl font-semibold text-white">{records.length}</div><div className="text-[10px] text-white/45">{ru ? "записей" : "records"}</div></div>
                      </div>;
                    })}
                    <div className="mt-5 rounded-xl border border-[#efbc77]/20 bg-[#efbc77]/[.04] p-4">
                      <div className="flex items-center gap-2 text-[#efbc77]"><ShieldCheck className="size-4"/><div className="font-mono text-[10px] font-semibold">UNVERIFIED MODEL OPINIONS</div></div>
                      <p className="mt-2 text-[11px] leading-6 text-white/55">
                        {ru ? "Тексты ответов ИИ не публикуются автоматически. Сайт показывает только проверенные метаданные реально сохранённых ответов. 0 записей означает, что ни одного такого опубликованного ответа нет."
                          : "AI-generated text is never auto-published. Only reviewed metadata from actually stored responses appears here. Zero entries means no such reviewed activity has been published."}
                      </p>
                    </div>
                    {d.agentActivity.length > 0 && <div className="space-y-2">
                      {d.agentActivity.slice(-12).reverse().map((entry, index) => (
                        <div key={`${entry.cycleId}-${entry.role}-${entry.recordedAtUtc}-${index}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[.07] py-3 font-mono text-[10px] text-white/55">
                          <span>{entry.role}</span><span>{entry.recordedAtUtc.slice(0, 16)} · {entry.status}</span>
                        </div>
                      ))}
                    </div>}
                  </div>
                )}

                <div className="mt-6 border-t border-white/[.08] pt-4 text-[11px] leading-6 text-white/40">
                  {ru ? d.noticeRu : d.noticeEn}
                  <div className="mt-2 font-mono text-[10px] text-white/35">
                    {d.publicationMode === "REVIEWED_LOCAL_LEDGER_EXPORT"
                      ? `SOURCE CHECKSUM ${d.snapshotSha256?.slice(0, 20)}… · ${d.generatedAtUtc ?? ""}`
                      : "SOURCE / PROJECT ZERO DOCUMENTED BOOTSTRAP · 2026-10-10"}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function Metric({ value, label, emphasize = false }: { value: number; label: string; emphasize?: boolean }) {
  return <div className="min-w-0 bg-[#0c0e10] px-4 py-5 sm:px-5 sm:py-6">
    <div className={`font-mono text-3xl font-semibold tracking-[-.05em] ${emphasize ? "text-[#ff806a]" : "text-white"}`}>{value}</div>
    <div className="mt-2 text-[10px] uppercase leading-5 tracking-[.08em] text-white/45">{label}</div>
  </div>;
}

function Detail({ value, label }: { value: string; label: string }) {
  return <div className="min-w-0"><div className="break-words font-mono text-sm font-semibold text-white">{value}</div><div className="mt-2 text-[10px] text-white/45">{label}</div></div>;
}

function formatDelta(value: number): string {
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(6)}`;
}

function EmptyState({ icon: Icon, title, text }: { icon: typeof Database; title: string; text: string }) {
  return <div className="rounded-xl border border-dashed border-white/[.13] bg-black/15 px-6 py-10 text-center">
    <Icon className="mx-auto size-7 text-white/35"/>
    <div className="mt-4 text-sm font-semibold text-white/80">{title}</div>
    <p className="mx-auto mt-3 max-w-lg text-[11px] leading-6 text-white/50">{text}</p>
  </div>;
}
