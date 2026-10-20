import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ChevronRight,
  CircleDot, Database, FlaskConical, LockKeyhole, RotateCcw, ShieldCheck, Target, Waves,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useI18n } from "@/lib/i18n";
import { MarketMiniTerminal, RiskMiniFirewall, ResearchMiniLab, type SandboxAsset } from "@/components/public/veto-intro-sandbox";
import { calculateTrainingFirewall } from "@/lib/onboarding-risk-model";
import { VetoExperienceObserved } from "@/components/public/veto-experience-observed";
import "../veto-experience-lab.css";

export const Route = createFileRoute("/experience-lab")({
  head: () => ({
    meta: [
      { title: "VETO Experience Lab — Interactive Decision Intelligence Demo" },
      { name: "description", content: "Try a public, source-backed read-only VETO market observer alongside a clearly separate training terminal, Risk Firewall and research lab. No trades or capital permission." },
      { property: "og:title", content: "VETO Experience Lab — Try Intelligence Before Capital" },
      { property: "og:description", content: "Interactive VETO tour with independent public source observations, synthetic risk training and local-only decision memory. No live trading authority." },
    ],
  }),
  component: ExperienceLab,
});

type LabMode = "market" | "risk" | "research" | "memory";
type LocalCase = {
  id: number;
  asset: SandboxAsset;
  positionUsd: number;
  evidenceReady: boolean;
  verdict: "WAIT" | "VETO" | "REVIEW";
  estimatedLossUsd: number;
  savedAt: string;
};
const MODES: LabMode[] = ["market", "risk", "research", "memory"];
const LOCAL_LIMIT = 6;
const MODULES = [
  { id: "market" as const, number: "01", icon: Waves, ru: "Рыночный терминал", en: "Market intelligence", ruShort: "Рынок", enShort: "Market", ruHint: "Выберите актив и период", enHint: "Choose an asset and interval" },
  { id: "risk" as const, number: "02", icon: ShieldCheck, ru: "Risk Firewall", en: "Risk Firewall", ruShort: "Риск", enShort: "Risk", ruHint: "Измените позицию и доказательства", enHint: "Test position and evidence" },
  { id: "research" as const, number: "03", icon: FlaskConical, ru: "Financial Frontier", en: "Financial Frontier", ruShort: "Наука", enShort: "Research", ruHint: "Проверьте гипотезу", enHint: "Explore a falsifiable idea" },
  { id: "memory" as const, number: "04", icon: Database, ru: "Decision Memory", en: "Decision Memory", ruShort: "Память", enShort: "Memory", ruHint: "Создайте учебный снимок", enHint: "Capture a local scenario" },
] as const;
const COPY = {
  ru: {
    kicker: "MARGARYAN LABS / VETO EXPERIENCE LAB",
    topLabel: "ОТКРЫТО · БЕЗ РЕГИСТРАЦИИ",
    headlineA: "Не покупайте обещания.",
    headlineB: "Проверьте принцип.",
    lead: "Проверьте реальные публичные наблюдения отдельно от учебного терминала, а затем самостоятельно изучите Risk Firewall, научные гипотезы и журнал решений.",
    sampleNotice: "Два изолированных слоя: симуляция использует синтетический график и учебный риск, а отдельная вкладка показывает доступные публичные наблюдения VETO со временем источника. Никаких сделок и доступа к капиталу.",
    progress: "МАРШРУТ / ОТ НАБЛЮДЕНИЯ ДО РЕШЕНИЯ",
    workspace: "РАБОЧАЯ ЗОНА / НАБЛЮДЕНИЕ И СИМУЛЯЦИЯ",
    sampleTab: "Учебная симуляция",
    observedTab: "Публичные наблюдения VETO",
    observedBoundary: "Наблюдения доступны только для чтения. Они не меняют учебный Risk Firewall.",
    context: "ПОЧЕМУ ЭТО ВАЖНО",
    next: "Следующий этап",
    previous: "Назад",
    reset: "Сбросить сценарий",
    live: "Открыть настоящий VETO",
    academy: "Изучить VETO Academy",
    account: "Создать мой VETO",
    start: "Начать с терминала",
    finish: "Изучить продукт",
    noPermission: "В этой лаборатории невозможно отправить ордер или изменить реальные средства.",
    hintMarketTitle: "Рынок сам по себе ничего не разрешает",
    hintMarketBody: "Вкладка «Симуляция» показывает вымышленный график. «Публичные наблюдения VETO» запрашивает отдельные данные и проверяет свежесть. Ни цена, ни наблюдение не дают торгового допуска.",
    hintRiskTitle: "Доказательство важнее уверенности",
    hintRiskBody: "При отсутствии данных результат — WAIT. Если условная потеря превышает 1% от учебного капитала — VETO. REVIEW означает только дальнейший анализ.",
    hintResearchTitle: "Гипотеза — ещё не открытие",
    hintResearchBody: "Выберите исследовательскую идею и раскройте протокол. Научный результат появляется только после работы с реальными данными, OOS-тестирования и репликации.",
    hintMemoryTitle: "Решение должно оставлять след",
    hintMemoryBody: "Сохраните учебный снимок решения только в этой вкладке. Он не отправляется в VETO, не отображает реальный рынок и не является торговым сигналом.",
    systemBoundary: "ГРАНИЦА ПРОДУКТА",
    gateway: "Как это выглядит в реальной платформе?",
    gatewayBody: "Режим чтения может показывать публичные наблюдения VETO, но торговые полномочия и персональный риск существуют только внутри защищённой платформы, отдельно от этого стенда.",
    sectionHeading: "Один маршрут. Четыре уровня мышления.",
    routeSample: "01 НАБЛЮДАТЬ → 02 ОГРАНИЧИТЬ → 03 ПРОВЕРИТЬ → 04 ЗАПОМНИТЬ",
    memoryTitle: "Учебная память решений",
    memoryLead: "Проверьте, как фиксируются входные условия и причина отказа. Сохранение работает только в памяти этой вкладки.",
    currentCase: "ТЕКУЩИЙ СНИМОК / TRAINING ONLY",
    asset: "Актив",
    evidence: "Данные подтверждены",
    evidenceYes: "Да (учебное допущение)",
    evidenceNo: "Нет",
    position: "Размер позиции",
    modeled: "Условная потеря",
    riskLimit: "Лимит",
    rule: "ОСНОВНОЕ ПРАВИЛО",
    ruleWait: "Нет проверенных данных → WAIT. Решение не получает дальнейшего допуска.",
    ruleVeto: "Размер риска выше учебного лимита → VETO. Действие отвергнуто.",
    ruleReview: "Условный риск не превышает лимит → REVIEW. Это не разрешение реальной торговли.",
    save: "Сохранить учебный снимок",
    export: "Экспортировать JSON",
    ledger: "ЛОКАЛЬНЫЙ ЖУРНАЛ ПРИМЕРОВ",
    empty: "Пока нет снимков. Сохраните первый учебный пример.",
    storage: "Снимки существуют только в памяти текущей вкладки. Перезагрузка их удаляет.",
    disclaimer: "Никаких торговых рекомендаций: $10 000 учебного капитала, 1% лимит, 2% условный стоп и 0,25% модельные издержки. Нет подключений к биржам.",
    chooseStep: "Этапы демонстрации",
    learningOnly: "Публичные данные видны только в режиме чтения и никогда не используются как вход учебного Risk Firewall.",
  },
  en: {
    kicker: "MARGARYAN LABS / VETO EXPERIENCE LAB",
    topLabel: "OPEN ACCESS · NO ACCOUNT REQUIRED",
    headlineA: "Don't buy a prediction.",
    headlineB: "Test the principle.",
    lead: "Inspect real public observations independently of the training terminal, then explore risk, research protocols and the decision journal — without trading.",
    sampleNotice: "Two isolated layers: the simulator contains synthetic prices and training-only risk; a separate read-only tab can show available VETO public observations with source timestamps. No execution or capital access.",
    progress: "THE PATH / FROM OBSERVATION TO DECISION",
    workspace: "WORKSPACE / PUBLIC OBSERVATION + TRAINING",
    sampleTab: "Training simulation",
    observedTab: "Observed VETO evidence",
    observedBoundary: "Read-only observations never change or approve the training Risk Firewall.",
    context: "WHY THIS MATTERS",
    next: "Next stage",
    previous: "Previous",
    reset: "Reset scenario",
    live: "Open actual VETO",
    academy: "Explore VETO Academy",
    account: "Create My VETO",
    start: "Start with the terminal",
    finish: "Explore the real product",
    noPermission: "This lab cannot submit an order or move real funds.",
    hintMarketTitle: "A market chart is not permission",
    hintMarketBody: "Simulation shows a synthetic chart. Public VETO Observations loads separate data with freshness controls. Neither the observed price nor decision permits a real trade.",
    hintRiskTitle: "Evidence outranks confidence",
    hintRiskBody: "Without evidence, the verdict is WAIT. Above 1% of training capital, it is VETO. REVIEW only allows further consideration.",
    hintResearchTitle: "A hypothesis is not a finding",
    hintResearchBody: "Choose a research question and inspect the protocol. Real discoveries require source-backed data, OOS tests and independent replication.",
    hintMemoryTitle: "A decision should leave a trace",
    hintMemoryBody: "Save a training snapshot in this tab only. Nothing is sent to VETO, and no real market observations or trading signals are recorded.",
    systemBoundary: "PRODUCT BOUNDARY",
    gateway: "How does the real system work?",
    gatewayBody: "The read-only view can show actual public VETO observations. Personal risk and execution permissions remain exclusively inside the governed application, not this Experience Lab.",
    sectionHeading: "One journey. Four layers of thinking.",
    routeSample: "01 OBSERVE → 02 GOVERN → 03 TEST → 04 REMEMBER",
    memoryTitle: "Your training Decision Memory",
    memoryLead: "Capture the inputs and the reason a decision was deferred or rejected. Snapshots live only in this browser tab.",
    currentCase: "CURRENT SNAPSHOT / TRAINING ONLY",
    asset: "Asset",
    evidence: "Evidence verified",
    evidenceYes: "Yes (training assumption)",
    evidenceNo: "No",
    position: "Position size",
    modeled: "Modeled loss",
    riskLimit: "Risk budget",
    rule: "KEY RULE",
    ruleWait: "No verified evidence → WAIT. No further permission.",
    ruleVeto: "Modelled loss exceeds the example budget → VETO. Action refused.",
    ruleReview: "Within example risk budget → REVIEW. Not live trade authority.",
    save: "Save sample snapshot",
    export: "Export JSON",
    ledger: "LOCAL EXAMPLE JOURNAL",
    empty: "No snapshots yet. Capture an example to begin.",
    storage: "Snapshots only exist in this tab's memory. Reloading clears them.",
    disclaimer: "No trading advice: $10,000 sample equity, 1% budget, assumed 2% stop and 0.25% friction. No exchange connection.",
    chooseStep: "Demo stages",
    learningOnly: "The read-only public observation view is isolated from the training risk calculator.",
  },
} as const;

function ExperienceLab() {
  const { locale } = useI18n();
  const language = locale === "ru" ? "ru" : "en";
  const t = COPY[language];
  const [mode, setMode] = useState<LabMode>("market");
  const [marketView, setMarketView] = useState<"simulation" | "observed">("simulation");
  const [asset, setAsset] = useState<SandboxAsset>("BTC");
  const [positionUsd, setPositionUsd] = useState(3000);
  const [evidenceReady, setEvidenceReady] = useState(false);
  const [journal, setJournal] = useState<LocalCase[]>([]);
  const result = useMemo(() => calculateTrainingFirewall(positionUsd, evidenceReady), [positionUsd, evidenceReady]);
  const activeIndex = MODES.indexOf(mode);
  const module = MODULES[activeIndex] ?? MODULES[0];
  const notes = {
    market: { title: t.hintMarketTitle, body: t.hintMarketBody },
    risk: { title: t.hintRiskTitle, body: t.hintRiskBody },
    research: { title: t.hintResearchTitle, body: t.hintResearchBody },
    memory: { title: t.hintMemoryTitle, body: t.hintMemoryBody },
  }[mode];
  const setNext = () => setMode(MODES[Math.min(activeIndex + 1, MODES.length - 1)] ?? "market");
  const setPrevious = () => setMode(MODES[Math.max(activeIndex - 1, 0)] ?? "market");
  const reset = () => { setMarketView("simulation"); setMode("market"); setAsset("BTC"); setPositionUsd(3000); setEvidenceReady(false); setJournal([]); };
  const save = () => {
    const record: LocalCase = {
      id: 0,
      savedAt: new Date().toISOString(),
      asset, positionUsd, evidenceReady,
      verdict: result.verdict,
      estimatedLossUsd: result.estimatedLossUsd,
    };
    setJournal((items) => [{ ...record, id: (items[0]?.id ?? 0) + 1 }, ...items].slice(0, LOCAL_LIMIT));
  };
  const exportJournal = () => {
    if (typeof window === "undefined" || journal.length === 0) return;
    const payload = {
      disclaimer: "EDUCATIONAL SYNTHETIC RISK DEMO. PUBLIC OBSERVATIONS ARE NOT INCLUDED. NO LIVE TRADES. NOT ACTUAL VETO DECISION MEMORY.",
      model: { equityUsd: 10000, budgetUsd: 100, stopPercent: 2, frictionPercent: 0.25 },
      cases: journal,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "veto-experience-training-snapshots.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="veto-lab min-h-screen text-[#f6f4f1]">
      <PublicNav />
      <main className="veto-lab__main mx-auto max-w-[1600px] px-4 pb-24 sm:px-7 lg:px-10">
        <header className="veto-lab__hero">
          <div className="veto-lab__eyebrow"><CircleDot size={13} /> {t.kicker}</div>
          <div className="veto-lab__hero-grid">
            <div className="veto-lab__hero-copy">
              <p className="veto-lab__availability"><span /> {t.topLabel}</p>
              <h1>{t.headlineA}<br /><em>{t.headlineB}</em></h1>
              <p className="veto-lab__lead">{t.lead}</p>
              <div className="veto-lab__hero-actions">
                <a href="#lab-workspace" onClick={() => setMode("market")} className="veto-lab__button veto-lab__button--primary">{t.start}<ArrowRight size={18}/></a>
                <Link to="/live" className="veto-lab__button veto-lab__button--outline">{t.live}<ChevronRight size={17}/></Link>
                <Link to="/scenario-explorer" className="veto-lab__button veto-lab__button--outline">{language==="ru"?"Сценарии риска":language==="hy"?"Ռիսկի սցենարներ":"Scenario Explorer"}<ArrowRight size={17}/></Link>
              </div>
            </div>
            <div className="veto-lab__hero-display" aria-label={t.routeSample}>
              <div className="veto-lab__display-header"><span>VETO / EXPERIENCE 01—04</span><span className="veto-lab__sample-badge">SANDBOX / SAFE</span></div>
              <div className="veto-lab__display-core">
                <div className="veto-lab__display-rings" aria-hidden="true"><i/><i/><i/></div>
                <img src="/veto-mark.svg" alt="" />
                <div><span>VETO</span><strong>INTELLIGENCE ≠ EXECUTION</strong></div>
              </div>
              <div className="veto-lab__display-stages">{MODULES.map((item, idx) => <span key={item.id} className={idx===0?"is-lit":""}>{item.number} / {idx===0?"OBSERVE":idx===1?"GOVERN":idx===2?"TEST":"REMEMBER"}</span>)}</div>
            </div>
          </div>
          <p className="veto-lab__boundary"><LockKeyhole size={15}/>{t.sampleNotice}</p>
        </header>

        <section id="lab-workspace" className="veto-lab__experience" aria-label={t.chooseStep}>
          <div className="veto-lab__section-heading">
            <div><span className="veto-lab__micro">{t.progress}</span><h2>{t.sectionHeading}</h2></div>
            <button type="button" className="veto-lab__reset" onClick={reset}><RotateCcw size={15}/>{t.reset}</button>
          </div>
          <div className="veto-lab__stage-nav" role="group" aria-label={t.chooseStep}>
            {MODULES.map((item,idx) => {
              const Icon=item.icon;
              return <button type="button" key={item.id} aria-pressed={mode===item.id} className={"veto-lab__stage"+(mode===item.id?" is-active":"")} onClick={()=>setMode(item.id)}>
                <span className="veto-lab__stage-number">{item.number}</span><Icon size={20}/><span className="veto-lab__stage-text"><strong>{language==="ru"?item.ru:item.en}</strong><small>{language==="ru"?item.ruHint:item.enHint}</small></span>{idx<3?<ChevronRight className="veto-lab__stage-arrow" size={15}/>:null}
              </button>;
            })}
          </div>
          <div className="veto-lab__workstation">
            <div className="veto-lab__workspace-main">
              <div className="veto-lab__workspace-head"><span>{t.workspace}</span><strong>{module.number} / 04 · {language==="ru"?module.ru:module.en}</strong></div>
              <div className="veto-lab__module-shell" key={mode}>
                {mode==="market" && <div className="veto-lab__market-view">
                  <div className="veto-lab__view-switch" role="group" aria-label={language==="ru"?"Режим рыночных данных":"Market data mode"}>
                    <button type="button" onClick={()=>setMarketView("simulation")} className={marketView==="simulation"?"is-active":""} aria-pressed={marketView==="simulation"}>{t.sampleTab}<span>SYNTHETIC</span></button>
                    <button type="button" onClick={()=>setMarketView("observed")} className={marketView==="observed"?"is-active":""} aria-pressed={marketView==="observed"}>{t.observedTab}<span>READ ONLY</span></button>
                  </div>
                  {marketView==="simulation"
                    ? <MarketMiniTerminal language={language} asset={asset} onAssetChange={setAsset} onInspectRisk={()=>setMode("risk")}/>
                    : <VetoExperienceObserved language={language} symbol={asset} onSymbolChange={setAsset}/>}
                  <p className="veto-lab__view-boundary"><LockKeyhole size={13}/>{t.observedBoundary}</p>
                </div>}
                {mode==="risk" && <RiskMiniFirewall language={language} asset={asset} positionUsd={positionUsd} onPositionChange={setPositionUsd} evidenceReady={evidenceReady} onEvidenceChange={setEvidenceReady}/>}
                {mode==="research" && <ResearchMiniLab language={language}/>}
                {mode==="memory" && <section className="veto-lab__memory" aria-labelledby="veto-lab-memory-title">
                  <div className="veto-lab__memory-head"><div><span className="veto-lab__micro">DECISION MEMORY / LOCAL DEMO</span><h3 id="veto-lab-memory-title">{t.memoryTitle}</h3><p>{t.memoryLead}</p></div><span className="veto-lab__sample-badge">LOCAL ONLY</span></div>
                  <div className="veto-lab__snapshot">
                    <p className="veto-lab__micro">{t.currentCase}</p>
                    <div className="veto-lab__snapshot-grid">
                      <div><small>{t.asset}</small><strong>{asset}/USDT</strong></div>
                      <div><small>{t.position}</small><strong>{"$"+positionUsd.toLocaleString("en-US")}</strong></div>
                      <div><small>{t.evidence}</small><strong>{evidenceReady?t.evidenceYes:t.evidenceNo}</strong></div>
                      <div><small>{t.modeled}</small><strong>{"$"+result.estimatedLossUsd.toFixed(2)}</strong></div>
                    </div>
                    <div className="veto-lab__verdict-card" data-verdict={result.verdict}><div><span>{t.rule}</span><strong>{result.verdict}</strong></div><p>{result.verdict==="WAIT"?t.ruleWait:result.verdict==="VETO"?t.ruleVeto:t.ruleReview}</p></div>
                    <div className="veto-lab__memory-actions"><button type="button" onClick={save}><CheckCircle2 size={16}/>{t.save}</button><button type="button" onClick={exportJournal} disabled={journal.length===0}><ArrowDownToLine size={16}/>{t.export}</button></div>
                  </div>
                  <div className="veto-lab__ledger">
                    <div className="veto-lab__ledger-head"><span>{t.ledger}</span><span>{String(journal.length).padStart(2,"0")} / 06</span></div>
                    {journal.length===0?<p>{t.empty}</p>:<ul aria-live="polite">{journal.map((row)=><li key={row.id}><span>{row.asset} / <small>{"$"+row.positionUsd.toLocaleString("en-US")}</small></span><strong data-verdict={row.verdict}>{row.verdict}</strong><span>{"$"+row.estimatedLossUsd.toFixed(2)}</span></li>)}</ul>}
                    <small>{t.storage}</small>
                  </div>
                  <p className="veto-lab__memory-disclaimer">{t.disclaimer}</p>
                </section>}
              </div>
              <div className="veto-lab__workspace-footer">
                <button type="button" onClick={setPrevious} disabled={activeIndex===0}><ArrowLeft size={16}/>{t.previous}</button>
                {activeIndex===MODES.length-1?<Link to="/app">{t.finish}<ArrowRight size={17}/></Link>:<button type="button" onClick={setNext}>{t.next}<ArrowRight size={17}/></button>}
              </div>
            </div>
            <aside className="veto-lab__aside">
              <div className="veto-lab__aside-card veto-lab__aside-card--accent">
                <span className="veto-lab__micro">{t.context}</span>
                <div className="veto-lab__aside-index">0{activeIndex+1}<i> / 04</i></div>
                <h3>{notes.title}</h3>
                <p>{notes.body}</p>
                <div className="veto-lab__aside-rule"><Target size={16}/>{mode==="risk"?t.ruleWait:mode==="market"?t.hintMarketTitle:mode==="research"?t.hintResearchTitle:t.hintMemoryTitle}</div>
              </div>
              <div className="veto-lab__aside-card">
                <span className="veto-lab__micro">{t.systemBoundary}</span>
                <h3>{t.gateway}</h3>
                <p>{t.gatewayBody}</p>
                <Link to="/live">{t.live}<ArrowRight size={15}/></Link>
                <Link to="/academy">{t.academy}<BookOpen size={15}/></Link>
              </div>
              <div className="veto-lab__aside-safe"><LockKeyhole size={18}/><p>{t.noPermission}</p></div>
            </aside>
          </div>
        </section>
        <section className="veto-lab__closing">
          <div><span className="veto-lab__micro">VETO / NEXT LEVEL</span><h2>{language==="ru"?"Теперь вы знаете принцип.":"Now you know the principle."}</h2><p>{language==="ru"?"Настоящие данные, история решений и персональный риск-контроль находятся в основном VETO. Учебный пример не даёт торговых полномочий.":"Actual market evidence, decision history and personal risk governance live in VETO. This training demo never grants trading authority."}</p></div>
          <div><Link to="/live" className="veto-lab__button veto-lab__button--outline">{t.live}<ArrowRight size={16}/></Link><Link to="/auth" className="veto-lab__button veto-lab__button--primary">{t.account}<ArrowRight size={17}/></Link></div>
        </section>
      </main>
    </div>
  );
}
