import { ArrowRight, Database, Info, ShieldAlert } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePublicDatasetProof } from "@/data/intelligence/use-public-dataset-proof";
import { useI18n } from "@/lib/i18n";
import type { PublicEvidenceNumber } from "@/domain/public-dataset-proof";

/**
 * Three DISTINCT observable record classes, displayed on the same count axis.
 * Not a funnel/conversion rate and never a trading-profit claim.
 * All values are gated by the existing public catalog's freshness parser.
 */
export function VisualDatasetChart() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { evidence, state } = usePublicDatasetProof();
  const rows: Array<{ key: string; title: string; metric: PublicEvidenceNumber }> = [
    { key: "raw", title: ru ? "Рыночные записи" : "Market records", metric: evidence.rawAndFeatureRows },
    { key: "decisions", title: ru ? "Решения" : "Decisions", metric: evidence.decisionRecords },
    { key: "outcomes", title: ru ? "Измерения" : "Outcomes", metric: evidence.measuredOutcomes },
  ];
  const observed = rows.filter(row => row.metric.status === "CURRENT" && row.metric.value != null).map(row => ({
    label: row.title, count: row.metric.value ?? 0,
  }));
  const number = (v: number) => new Intl.NumberFormat(ru ? "ru-RU" : "en-US").format(v);
  const lastUpdated = rows.map(row => row.metric.updatedAt).filter((v): v is string => Boolean(v))
    .map(v => Date.parse(v)).filter(Number.isFinite);
  const latest = lastUpdated.length ? new Date(Math.max(...lastUpdated)).toLocaleString(ru ? "ru-RU" : "en-US", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  }) + " UTC" : "—";
  return <section className="my-10 min-w-0 overflow-hidden rounded-[1.5rem] border border-white/10 bg-[radial-gradient(ellipse_at_98%_0%,rgba(255,100,78,.08),transparent_55%),#0b0d11] p-4 text-white sm:p-7" aria-label={ru?"Визуальный отчёт публичных данных":"Visual public dataset report"}>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[10px] font-extrabold tracking-[.16em] text-[#ff8c79]"><Database size={15}/> VETO / DATA VISUAL</div>
        <h2 className="mt-3 text-2xl font-bold tracking-[-.04em] sm:text-4xl">{ru ? "Данные — в масштабе." : "Evidence at a glance."}</h2>
        <p className="mt-3 max-w-2xl text-xs leading-6 text-[#aeb4bd] sm:text-sm">{ru ? "Количество опубликованных записей по трём разным категориям. Это НЕ воронка, процент успеха или доказательство доходности." : "Published record counts across three distinct categories. Not a funnel, success rate or proof of trading returns."}</p>
      </div>
      <Link to="/data" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#ff705b]/25 bg-[#ff705b]/[.06] px-4 text-xs font-semibold text-[#ffa08e] transition hover:border-[#ff705b]/50">{ru?"Происхождение данных":"Data provenance"}<ArrowRight size={15}/></Link>
    </div>
    <div className="mt-7 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,.85fr)]">
      <div className="min-w-0 rounded-2xl border border-white/[.075] bg-black/25 p-3 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold tracking-[.07em] text-[#aab0bb]">
          <span>{ru?"ПОДТВЕРЖДЁННЫЕ ПУБЛИЧНЫЕ СЧЁТЧИКИ":"VERIFIED PUBLIC COUNTERS"}</span>
          <span>{observed.length}/3 {ru?"актуальны":"current"}</span>
        </div>
        {observed.length > 0 ? <div className="h-[245px] w-full sm:h-[300px]" role="img" aria-label={ru?"Сравнение количества записей по категориям":"Count comparison by record class"}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={observed} layout="vertical" margin={{ top: 10, right: 18, left: 8, bottom: 10 }}>
              <CartesianGrid stroke="rgba(255,255,255,.07)" strokeDasharray="3 7" horizontal={false}/>
              <XAxis type="number" tick={{ fill: "#a4aeb9", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={value => new Intl.NumberFormat(ru?"ru-RU":"en-US",{notation:"compact",maximumFractionDigits:1}).format(Number(value))}/>
              <YAxis type="category" dataKey="label" width={ru?118:112} tick={{ fill: "#cfd3d8", fontSize: 10 }} axisLine={false} tickLine={false}/>
              <Tooltip cursor={{ fill: "rgba(255,255,255,.035)" }} contentStyle={{ background: "#11151a", border: "1px solid rgba(255,255,255,.16)", color: "#f6f6f6", borderRadius: 12 }} formatter={value => [typeof value === "number" ? number(value) : "—", ru?"Записей":"Records"]}/>
              <Bar dataKey="count" fill="#fa7968" radius={[0,5,5,0]} barSize={30} isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>
        </div> : <div className="flex min-h-[245px] flex-col items-center justify-center gap-4 px-5 text-center">
          <ShieldAlert size={26} className="text-[#eaa184]" />
          <strong className="text-sm font-semibold">{state==="LOADING"?(ru?"Проверяем публичный каталог":"Checking public catalog"):(ru?"Актуальные значения недоступны":"No current record counts available")}</strong>
          <p className="max-w-sm text-xs leading-6 text-[#a1a9b4]">{ru?"Мы не рисуем синтетический график и не заменяем отсутствующие значения нулями.":"No synthetic chart or invented zeros when verified metrics are missing."}</p>
        </div>}
      </div>
      <div className="min-w-0 space-y-2">
        {rows.map(row => <div key={row.key} className="rounded-xl border border-white/[.075] bg-white/[.025] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#b0b8c3]"><span>{row.title}</span><span className={row.metric.status==="CURRENT"?"text-[#9bdfb5]":"text-[#f0b18f]"}>{row.metric.status==="CURRENT"?(ru?"АКТУАЛЬНО":"CURRENT"):(ru?"НЕТ СВЕЖИХ ДАННЫХ":"NOT CURRENT")}</span></div>
          <strong className="mt-2 block text-2xl font-bold tracking-[-.04em] tabular-nums">{row.metric.status==="CURRENT" && row.metric.value!==null?number(row.metric.value):"—"}</strong>
        </div>)}
        <div className="flex items-start gap-2 px-2 pt-2 text-[11px] leading-5 text-[#929aa5]"><Info size={15} className="mt-0.5 shrink-0"/><span>{ru?"Последняя временная отметка источника: ":"Most recent source timestamp: "}{latest}. {ru?"График обновляется только при наличии доступных актуальных показателей.":"Bars appear only for available current measurements."}</span></div>
      </div>
    </div>
  </section>;
}
