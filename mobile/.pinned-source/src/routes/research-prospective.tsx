import {createFileRoute,Link} from "@tanstack/react-router";
import {ArrowLeft,ArrowRight,Clock4,ShieldCheck} from "lucide-react";
import {PublicNav} from "@/components/public/public-nav";
import { ResearchSectionNav } from "@/components/research/research-section-nav";
import {ProspectiveResearchMr05} from "@/components/research/prospective-research-mr05";
import {useI18n} from "@/lib/i18n";

export const Route=createFileRoute("/research-prospective")({
  head:()=>({meta:[
    {title:"Prospective Research MR-05 — VETO Intelligence | Margaryan Labs"},
    {name:"description",content:"Server-registered prospective market-state study with DB-clock evidence, append-only hourly observations and fixed negative controls. No trading authority or validated alpha claims."},
  ]}),
  component:Mr05Page,
});
function Mr05Page(){
  const {locale}=useI18n();const ru=locale==="ru";
  return <div className="min-h-screen min-w-0 bg-[#050607] text-white">
    <PublicNav/>
    <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
    <main className="mx-auto max-w-[1600px] min-w-0 px-3 pb-24 pt-8 min-[380px]:px-5 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-6">
        <span className="inline-flex items-center gap-2 text-[10px] font-black tracking-[.12em] text-[#ffa08c]"><Clock4 size={17}/> MARGARYAN LABS / FINANCIAL FRONTIER / PROSPECTIVE OBSERVATORY</span>
        <Link to="/research-discovery" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/[.03] px-3 text-xs font-bold text-white/70"><ArrowLeft size={15}/>{ru?"Discovery Engine":"Discovery Engine"}</Link>
      </div>
      <section className="mt-8 max-w-5xl">
        <div className="flex items-center gap-2 text-xs font-extrabold tracking-[.08em] text-[#ff9e8c]">MR-05 / FROZEN RESEARCH / DB CLOCK</div>
        <h1 className="mt-5 text-[clamp(2.7rem,6vw,6.5rem)] font-black leading-[.95] tracking-[-.075em]">SCIENCE,<br/><span className="text-[#ffa18c]">BEFORE RESULTS.</span></h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-white/55">{ru
          ?"Вместо исследования уже увиденных цен и подгонки результатов: правила эксперимента фиксируются заранее в базе, а сервер сохраняет только следующие завершённые часовые наблюдения."
          :"Rather than adjusting hypotheses after seeing the results: the protocol is frozen in the database first, and only later completed UTC hours may enter the append-only evidence ledger."}</p>
      </section>
      <ProspectiveResearchMr05/>
      <div className="mt-7 flex flex-wrap items-start justify-between gap-5 rounded-2xl border border-[#ff9f88]/20 bg-[#ff9f88]/[.03] p-6">
        <div className="flex max-w-3xl gap-3"><ShieldCheck size={21} className="shrink-0 text-[#c3dfc9]"/><div><strong className="text-base">{ru?"Научная осторожность встроена в систему":"Research integrity is part of the product"}</strong>
          <p className="mt-2 text-xs leading-6 text-white/55">{ru
            ?"Время базы не подтверждает подлинность независимых биржевых данных. Это шаг к корректной перспективной проверке, а не готовое открытие финансового закона или подтверждённая прибыльная стратегия."
            :"The database clock is not an independent exchange signature. This is infrastructure for prospective research, not a discovered financial law or profitable trading strategy."}</p>
        </div></div>
        <Link to="/research-review" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#ff9f88]/30 px-4 text-xs font-bold text-[#ffb19c]">{ru?"Исследовательский аудит":"Research review"}<ArrowRight size={15}/></Link>
      </div>
    </main>
  </div>;
}
