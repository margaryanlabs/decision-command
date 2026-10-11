import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Activity, ArrowRight, BookOpen, Bot, ChartNoAxesCombined,
  Database, FlaskConical, GitBranch, LockKeyhole, Microscope,
  Network, Radio, Search, ShieldCheck, Sparkles, Wallet,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useI18n } from "@/lib/i18n";
import "../visual-explorer.css";

export const Route = createFileRoute("/explore")({
  head: () => ({ meta: [
    { title: "Explore VETO — Visual Map of Intelligence, Research & Learning" },
    { name: "description", content: "Navigate VETO's real market observatories, science, experiments, educational laboratories and private intelligence. Availability and evidence limitations are visible." },
  ] }),
  component: VisualExplorer,
});

type Group = "all" | "markets" | "research" | "learning" | "workspace";
type Availability = "public" | "source" | "account" | "waiting" | "review";
type Entry = {
  id: string; title: string; ru: string; en: string;
  group: Exclude<Group, "all">; status: Availability;
  href: string | null; icon: typeof Activity;
};
const ENTRIES: readonly Entry[] = [
  { id: "experience-lab", title: "VETO Experience Lab", ru: "Бесплатный интерактивный терминал, Risk Firewall, научная лаборатория и локальный журнал учебных решений. Никаких реальных сделок.", en: "Free interactive sample terminal, Risk Firewall, science lab and local-only sample Decision Memory. No real trades.", group: "learning", status: "public", href: "/experience-lab", icon: Sparkles },
  { id: "live", title: "Live Observatory", ru: "Решения и их история, только при наличии свежих данных.", en: "Observed decisions, history and evidence when a fresh source exists.", group: "markets", status: "source", href: "/live", icon: Radio },
  { id: "markets", title: "Markets", ru: "Рынки, котировки и контекст торговых инструментов.", en: "Market prices, venue observations and trading context.", group: "markets", status: "public", href: "/markets", icon: ChartNoAxesCombined },
  { id: "proof", title: "Proof of Intelligence", ru: "Сравнение моделей с базовыми политиками — если хватает проверенных наблюдений.", en: "Model comparisons with fixed baselines, only when eligible observations exist.", group: "markets", status: "source", href: "/proof", icon: ShieldCheck },
  { id: "data", title: "Data Observatory", ru: "Наблюдаемые размеры наборов данных, время обновления и происхождение.", en: "Published dataset counts, source freshness and provenance.", group: "markets", status: "source", href: "/data", icon: Database },
  { id: "mission", title: "Research Mission Control", ru: "Интерактивная лаборатория переходов Market State на реальном журнале VETO и карта научных инструментов.", en: "Interactive market-state transition experiments on VETO\x27s observed journal and a scientific workspace map.", group: "research", status: "source", href: "/research-ops", icon: Microscope },
  { id: "mr05-prospective", title: "Prospective Science MR-05", ru: "Серверная регистрация научного протокола до будущего часа, неизменяемые снимки данных, журнал и честный контроль качества источников.", en: "DB-clock frozen protocol, future-only append-only observation ledger, source-quality controls and 12 negative controls; no automatic trades.", group: "research", status: "public", href: "/research-prospective", icon: FlaskConical },
  { id: "mr04-discovery", title: "Research Discovery MR-04", ru: "Скрининг трёх проверяемых гипотез на реальных переходах BTC/ETH/SOL; контрольные временные сдвиги и ретроспективная проверка без претензий на прибыльность.", en: "Three source-backed hypothesis candidates, frozen negative controls and retrospective contradiction checks, no alpha claims.", group: "research", status: "public", href: "/research-discovery", icon: FlaskConical },
  { id: "alpha-batch", title: "Alpha Factory AF-01", ru: "Реальный запуск пакета гипотез на BTC/ETH/SOL с графиками ошибок и модельных OOS-результатов. Только ручной запуск, без автоматической торговли.", en: "On-demand BTC/ETH/SOL research batch with source-backed forecast and OOS charts; no automatic trading.", group: "research", status: "public", href: "/alpha-factory", icon: FlaskConical },
  { id: "history", title: "Historical Decision Lab", ru: "Стабильность решений на опубликованной истории; не торговая доходность.", en: "Decision-state stability on published history, not strategy P&L.", group: "research", status: "source", href: "/history-lab", icon: Activity },
  { id: "frontier", title: "Financial Frontier", ru: "Научный журнал, гипотезы, отрицательные результаты, протоколы.", en: "Research ledger, hypotheses, negative results and test protocols.", group: "research", status: "public", href: "/frontier", icon: Microscope },
  { id: "discovery", title: "Discovery Bench", ru: "Лаборатория хронологических проверок и опровержений гипотез.", en: "Research bench for chronological testing and falsification.", group: "research", status: "public", href: "/academy/discovery", icon: Search },
  { id: "review", title: "Evidence Review", ru: "Проверка вычислений исследовательского пакета без подтверждения его происхождения.", en: "Recalculate research results without falsely certifying data origin.", group: "research", status: "public", href: "/academy/evidence", icon: ShieldCheck },
  { id: "forward", title: "Forward Paper 014", ru: "Монитор перспективного paper-эксперимента. Нет опубликованных наблюдений без запуска worker.", en: "Prospective paper monitor. No published observations until the worker is enabled and reviewed.", group: "research", status: "waiting", href: "/forward-paper", icon: GitBranch },
  { id: "paper", title: "Paper Lab + Research Arena", ru: "Исторический replay и сравнение моделей пока проходят ревью в PR #466.", en: "Historical replay and model arena are under review in PR #466, not released.", group: "research", status: "review", href: null, icon: ChartNoAxesCombined },
  { id: "alpha", title: "Alpha Factory", ru: "Исследовательская фабрика стратегий находится в отдельном процессе ревью.", en: "Autonomous research factory remains in a separate review track.", group: "research", status: "review", href: null, icon: Sparkles },
  { id: "academy", title: "VETO Academy", ru: "Книга, интерактивные учебные сценарии, риски и финансовые модели.", en: "Book, interactive financial models, risk lessons and training labs.", group: "learning", status: "public", href: "/academy", icon: BookOpen },
  { id: "quant", title: "Quantitative Lab", ru: "Эксперименты с исторической волатильностью и независимой проверкой.", en: "Historical volatility and holdout experiments.", group: "learning", status: "public", href: "/academy/quantitative", icon: FlaskConical },
  { id: "command", title: "Decision Command", ru: "Персональный центр решений, требующий входа в аккаунт.", en: "Private decision command, sign-in required.", group: "workspace", status: "account", href: "/app", icon: Network },
  { id: "portfolio", title: "Portfolio & Risk", ru: "Персональный капитал и ограничения риска — только после авторизации.", en: "Personal capital and risk governance after sign-in.", group: "workspace", status: "account", href: "/portfolio", icon: Wallet },
  { id: "agent", title: "Agent Overview", ru: "Публичное объяснение агента; это не разрешение на live-торговлю.", en: "Public agent explanation; not live trade authority.", group: "workspace", status: "public", href: "/bot", icon: Bot },
];
const GROUPS: readonly Group[] = ["all", "markets", "research", "learning", "workspace"];
const GROUP_LABELS: Record<Group, [string, string]> = {
  all: ["Все разделы", "Everything"],
  markets: ["Рынки и доказательства", "Markets & evidence"],
  research: ["Наука и эксперименты", "Research & experiments"],
  learning: ["Обучение", "Learning"],
  workspace: ["Личный кабинет", "Private workspace"],
};
const STATUS: Record<Availability, [string, string]> = {
  public: ["ДОСТУПЕН", "OPEN"],
  source: ["ЗАВИСИТ ОТ ДАННЫХ", "SOURCE-DEPENDENT"],
  account: ["ТРЕБУЕТ ВХОДА", "SIGN-IN REQUIRED"],
  waiting: ["ОЖИДАЕТ ЗАПУСКА", "AWAITING ACTIVATION"],
  review: ["НЕ ОПУБЛИКОВАНО", "IN REVIEW"],
};
const STAGES = [
  { id: "01", label: "OBSERVE", ru: "Источники и качество", en: "Sources & quality" },
  { id: "02", label: "DECIDE", ru: "Режим и риск", en: "Regime & risk" },
  { id: "03", label: "TEST", ru: "Эксперименты", en: "Experiments" },
  { id: "04", label: "VERIFY", ru: "Результат и проверка", en: "Outcomes & verification" },
];
function VisualExplorer() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [group, setGroup] = useState<Group>("all");
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase();
  const visible = ENTRIES.filter(item =>
    (group === "all" || item.group === group) &&
    (!normalized || [item.title, item.ru, item.en].join(" ").toLocaleLowerCase().includes(normalized)),
  );
  return <div className="veto-explore min-h-screen text-white">
    <PublicNav />
    <main className="mx-auto max-w-[1450px] px-4 pb-24 sm:px-8">
      <header className="veto-explore-hero">
        <div className="veto-explore-kicker"><span className="veto-explore-dot"/> VETO / PLATFORM MAP · 2026</div>
        <div className="veto-explore-hero-grid">
          <div className="min-w-0">
            <h1>{ru ? "ВИДЕТЬ." : "SEE."}<br/><em>{ru ? "ПОНИМАТЬ." : "QUESTION."}</em></h1>
            <p className="veto-explore-lead">{ru ? "От рыночного наблюдения до проверяемого исследования — все возможности VETO на одной карте." : "From market observation to falsifiable research — explore the actual VETO surfaces in one place."}</p>
            <p className="veto-explore-note">{ru ? "Публичные страницы, функции аккаунта и незавершённые эксперименты помечены отдельно. Красивая визуализация никогда не заменяет данные." : "Public pages, private tools and unreleased experiments are identified separately. Visual polish is not a substitute for evidence."}</p>
            <a className="veto-explore-cta" href="#capabilities">{ru ? "Исследовать платформу" : "Explore capabilities"}<ArrowRight size={17}/></a>
          </div>
          <div className="veto-explore-system" aria-label={ru ? "Концептуальная схема исследовательского цикла — не рыночные данные" : "Conceptual research workflow, not live market data"}>
            <div className="veto-explore-system-head"><span>SYSTEM / EVIDENCE FLOW</span><span>CONCEPTUAL</span></div>
            <div className="veto-explore-stages">
              {STAGES.map((s,index)=><div className="veto-explore-stage" key={s.id}>
                <div className="veto-explore-stage-index"><b>{s.id}</b>{index<STAGES.length-1&&<span aria-hidden="true"/>}</div>
                <div className="veto-explore-stage-content"><span>{s.label}</span><strong>{ru?s.ru:s.en}</strong></div>
              </div>)}
            </div>
            <div className="veto-explore-system-foot"><span/><span>{ru ? "Гипотеза ≠ подтверждённый результат" : "Hypothesis ≠ validated result"}</span></div>
          </div>
        </div>
      </header>
      <section id="capabilities" className="veto-explore-directory" aria-label={ru ? "Каталог возможностей" : "Capability directory"}>
        <div className="veto-explore-section-head">
          <div><span className="veto-explore-kicker">01 / CAPABILITY INDEX</span><h2>{ru ? "Выберите направление." : "Choose a workspace."}</h2></div>
          <span className="veto-explore-count">{visible.length} / {ENTRIES.length}</span>
        </div>
        <div className="veto-explore-controls">
          <div className="veto-explore-tabs" role="group" aria-label={ru?"Направление":"Category"}>
            {GROUPS.map(key=><button key={key} type="button" aria-pressed={group===key} onClick={()=>setGroup(key)}>{ru?GROUP_LABELS[key][0]:GROUP_LABELS[key][1]}</button>)}
          </div>
          <label className="veto-explore-search"><Search size={16}/><span className="sr-only">{ru?"Найти функцию":"Find a feature"}</span><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={ru?"Поиск по платформе":"Search capabilities"}/></label>
        </div>
        <div className="veto-explore-grid">
          {visible.map((item,index)=>{
            const Icon=item.icon;
            return <article className="veto-explore-card" key={item.id}>
              <div className="veto-explore-card-top"><span>{String(index+1).padStart(2,"0")} / {item.group.toUpperCase()}</span><Icon size={21}/></div>
              <h3>{item.title}</h3><p>{ru?item.ru:item.en}</p>
              <div className="veto-explore-card-foot"><span className={"veto-explore-status is-"+item.status}>{ru?STATUS[item.status][0]:STATUS[item.status][1]}</span>
                {item.href?<a href={item.href} className="veto-explore-open" aria-label={(ru?"Открыть ":"Open ")+item.title}>{ru?"Открыть":"Open"}<ArrowRight size={16}/></a>:<span className="veto-explore-locked"><LockKeyhole size={15}/>{ru?"После ревью":"Not released"}</span>}
              </div>
            </article>;
          })}
          {visible.length===0&&<div className="veto-explore-empty">{ru?"Ничего не найдено. Попробуйте другую категорию или запрос.":"No matching capabilities. Try another category or search."}</div>}
        </div>
      </section>
      <section className="veto-explore-bottom"><div><span className="veto-explore-kicker">02 / VERIFY THE SYSTEM</span><h2>{ru?"Не верьте презентации. Проверьте данные.":"Don't trust the pitch. Inspect the evidence."}</h2><p>{ru?"Доступные источники, возраст записей и научные ограничения всегда важнее эффектов." : "Source access, observation age and scientific limits matter more than effects."}</p></div><div className="veto-explore-bottom-actions"><Link to="/data">{ru?"Данные":"Data"}<ArrowRight size={16}/></Link><Link to="/frontier">{ru?"Исследования":"Research"}<ArrowRight size={16}/></Link></div></section>
    </main>
  </div>;
}
