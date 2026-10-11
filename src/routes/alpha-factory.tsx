import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, FlaskConical, ShieldCheck } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { ResearchSectionNav } from "@/components/research/research-section-nav";
import { AlphaFactoryConsole } from "@/components/research/alpha-factory-console";
import { AlphaFactoryAutomation } from "@/components/research/alpha-factory-automation";
import { ProspectiveResearchMr05 } from "@/components/research/prospective-research-mr05";
import { CrossAssetResearchMr02 } from "@/components/research/cross-asset-research-mr02";
import { useI18n } from "@/lib/i18n";

export const Route=createFileRoute("/alpha-factory")({
  head:()=>({meta:[
    {title:"VETO Alpha Factory — Reproducible Research Batch | Margaryan Labs"},
    {name:"description",content:"Run on-demand BTC/ETH/SOL public-candle research with fixed train/OOS candidate protocols, costed walk-forward comparisons and exportable, quarantined evidence. No trading authority."},
  ]}),
  component:AlphaFactoryPage,
});
function AlphaFactoryPage(){
  const {locale}=useI18n(),ru=locale==="ru";
  return <div className="min-h-screen min-w-0 bg-[#050607] text-white">
    <PublicNav/>
    <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
    <main className="mx-auto max-w-[1580px] min-w-0 px-3 pb-24 pt-6 min-[380px]:px-5 sm:px-8 sm:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.08] pb-5">
        <span className="inline-flex items-center gap-2 text-[10px] font-extrabold tracking-[.12em] text-[#ff9b85]"><FlaskConical size={17}/> MARGARYAN LABS / FINANCIAL FRONTIER / AF-01</span>
        <Link to="/research-discovery" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#ff9a83]/25 bg-[#ff9a83]/[.04] px-4 text-xs font-bold text-[#ffb19e]">{ru?"Discovery Engine · MR-04":"Discovery Engine · MR-04"}<ArrowUpRight size={15}/></Link>
        <Link to="/research-ops" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/[.13] bg-white/[.035] px-4 text-xs font-bold text-white/85">{ru?"Центр исследований":"Research Mission Control"}<ArrowUpRight size={15}/></Link>
      </div>
      <AlphaFactoryConsole/>
      <CrossAssetResearchMr02/>
      <ProspectiveResearchMr05 compact/>
      <AlphaFactoryAutomation/>
      <div className="mt-7 grid gap-3 border-t border-white/10 pt-7 sm:grid-cols-3">
        {[
          {to:"/academy/discovery" as const,n:"01",en:"Research Protocol",ru:"Исследовательский протокол",desc:ru?"Математика Discovery 011, отбор train и независимая проверка OOS.":"Discovery 011 maths, train selection, separate OOS check."},
          {to:"/forward-paper" as const,n:"02",en:"Paper Observatory",ru:"Paper Observatory",desc:ru?"Публичная просматриваемая среда — без автоматической передачи стратегий.":"Public paper observatory with no auto-handoff from research."},
          {to:"/research-health" as const,n:"03",en:"Evidence Health",ru:"Целостность исследований",desc:ru?"Проверка полноты наблюдений и последовательности данных.":"Inspect recorded observation quality and completeness."},
        ].map(item=><Link to={item.to} key={item.n} className="group flex min-h-32 flex-col justify-between rounded-2xl border border-white/10 bg-white/[.025] p-5 transition hover:border-[#ff8a72]/40">
          <span className="flex items-center justify-between text-xs font-extrabold text-[#ff9b89]">{item.n}<ArrowRight size={16}/></span>
          <div><strong className="text-base font-bold">{ru?item.ru:item.en}</strong><p className="mt-2 text-xs leading-5 text-white/55">{item.desc}</p></div>
        </Link>)}
      </div>
      <p className="mt-8 flex items-center gap-2 text-xs leading-6 text-white/50"><ShieldCheck size={17} className="text-[#9fcdaa]"/>{ru?"Результаты не подтверждают торговое преимущество; модельные доходности не являются реальными сделками или гарантией прибыли.":"Research outputs are not validated trading alpha; modelled returns are not executed trades or guaranteed gains."}</p>
    </main>
  </div>;
}
