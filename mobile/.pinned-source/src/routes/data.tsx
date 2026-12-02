import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Database, Layers3, ShieldCheck, Waves } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { PublicDataEvidence } from "@/components/public/public-intelligence";
import { VisualDatasetChart } from "@/components/public/visual-dataset-chart";
import { MarketSourceStatus } from "@/components/system/market-source-status";
import { TechnicalTerms } from "@/components/system/technical-terms";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/data")({
  head: () => ({ meta: [
    { title: "VETO Data Observatory — Verified Market Intelligence Infrastructure" },
    { name: "description", content: "Evidence-bound market observation, data lineage, decision records and measured outcomes. Updated source timestamps, honest limits and read-only public links." },
  ] }),
  component: DataObservatory,
});
function DataObservatory() {
  const {locale} = useI18n();
  const ru = locale === "ru";
  return <div className="min-h-screen bg-[#050608] text-[#f3f3f4]">
    <PublicNav/>
    <main className="mx-auto w-full max-w-[1450px] px-4 pb-24 pt-12 sm:px-8">
      <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[.18em] text-[#ff806b]"><Database size={16}/> VETO / DATA OBSERVATORY</div>
      <h1 className="mt-6 max-w-5xl text-[clamp(2.6rem,7vw,6.5rem)] font-semibold leading-[.98] tracking-[-.065em]">{ru?"Проверяйте инфраструктуру. Не верьте лозунгам.":"Inspect the infrastructure. Question the claims."}</h1>
      <p className="mt-6 max-w-3xl text-sm leading-7 text-[#b3b7c0] sm:text-base">{ru?"Публикуем только агрегированные технические показатели. Покрытие бирж и масштабы архива не означают торговую доходность, право повторно распространять данные бирж или независимый инвестиционный аудит.":"Read-only, aggregated technical facts only. Venue coverage and historical scale do not imply trading profitability, unrestricted redistribution rights, or independent financial certification."}</p>
      <MarketSourceStatus/>
      <TechnicalTerms compact/>
      <PublicDataEvidence/>
      <VisualDatasetChart/>
      <section aria-label={ru?"Как формируются показатели":"How these figures are produced"} className="grid gap-4 border-b border-white/10 py-12 lg:grid-cols-3">
        <Explanation icon={Layers3} title={ru?"Источники и происхождение":"Source and lineage"} text={ru?"Показатели загружаются из публичного RLS-каталога veto_data_core_catalog. Исходные биржевые данные и личные записи пользователей не открываются.":"Metrics are read from the existing public RLS-protected veto_data_core_catalog; neither raw exchange datasets nor private user records are released."}/>
        <Explanation icon={Waves} title={ru?"Актуальность и ограничения":"Freshness and limitations"} text={ru?"Каждое число сопровождается временем отчёта. Устаревшие, отсутствующие и повреждённые метрики не подменяются красивыми числами.":"Every figure carries a reporting timestamp. Stale, missing and malformed reports fail closed instead of becoming fabricated counters."}/>
        <Explanation icon={ShieldCheck} title={ru?"Не доходность":"Not performance claims"} text={ru?"Рыночные записи не равны сделкам VETO. Измеренные исходы могут относиться к повторяющимся наблюдениям и не являются подтверждённой PnL.":"Market records are not executed VETO trades. Measured outcomes may overlap and do not establish audited trading PnL."}/>
      </section>
      <section className="mt-12 grid gap-4 sm:grid-cols-2">
        <Link to="/live" className="group rounded-2xl border border-white/10 bg-white/[.03] p-6 hover:border-[#ff725f]/35"><div className="flex items-center gap-2 text-xs font-semibold tracking-[.12em] text-[#ff927c]"><Waves size={16}/> LIVE DECISIONS</div><h2 className="mt-5 text-2xl font-semibold tracking-[-.04em]">{ru?"Проверить наблюдения":"Inspect observed decisions"}</h2><p className="mt-3 text-xs leading-6 text-[#aeb2ba]">{ru?"Публичная история решений, время источника, свежесть и условия пересмотра.":"Public decision timeline, source time, freshness and reconsideration rules."}</p><ArrowRight className="mt-5 size-5 text-[#ff927c] group-hover:translate-x-1"/></Link>
        <Link to="/frontier" className="group rounded-2xl border border-white/10 bg-white/[.03] p-6 hover:border-[#ff725f]/35"><div className="flex items-center gap-2 text-xs font-semibold tracking-[.12em] text-[#ff927c]"><BookOpen size={16}/> FINANCIAL FRONTIER</div><h2 className="mt-5 text-2xl font-semibold tracking-[-.04em]">{ru?"Читать результаты исследований":"Read the research ledger"}</h2><p className="mt-3 text-xs leading-6 text-[#aeb2ba]">{ru?"Методики, отрицательные результаты, неподтверждённые гипотезы и научные ограничения.":"Methods, negative results, unverified hypotheses and scientific limits."}</p><ArrowRight className="mt-5 size-5 text-[#ff927c] group-hover:translate-x-1"/></Link>
      </section>
      <p className="mt-9 text-xs leading-6 text-[#9297a0]">{ru?"VETO не предоставляет гарантий доходности. Исследовательские результаты не дают полномочий на совершение сделок.":"VETO makes no guaranteed-return claims. Research outputs never grant trading authority."}</p>
    </main>
  </div>;
}
function Explanation({icon:Icon,title,text}:{icon:typeof Database,title:string,text:string}) {
  return <div className="rounded-2xl border border-white/[.08] bg-white/[.018] p-5"><Icon className="size-5 text-[#ff927c]"/><h3 className="mt-5 text-lg font-semibold">{title}</h3><p className="mt-3 text-xs leading-6 text-[#aeb2ba]">{text}</p></div>;
}
