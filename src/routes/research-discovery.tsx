import {createFileRoute,Link} from "@tanstack/react-router";
import {ArrowLeft,ArrowRight,FlaskConical,ShieldCheck,Workflow} from "lucide-react";
import {PublicNav} from "@/components/public/public-nav";
import { ResearchSectionNav } from "@/components/research/research-section-nav";
import {CrossAssetResearchMr02} from "@/components/research/cross-asset-research-mr02";
import {ProspectiveResearchMr05} from "@/components/research/prospective-research-mr05";
import {useI18n} from "@/lib/i18n";

export const Route=createFileRoute("/research-discovery")({
  head:()=>({meta:[
    {title:"Research Discovery Engine MR-04 | VETO Intelligence — Margaryan Labs"},
    {name:"description",content:"Evidence-backed, fail-closed BTC/ETH/SOL research hypothesis screening: frozen shift controls, early/late diagnostic, three source-backed candidates, no trading or alpha claims."},
  ]}),
  component:ResearchDiscoveryPage,
});
function ResearchDiscoveryPage(){
  const {locale}=useI18n(),ru=locale==="ru";
  return <div className="min-h-screen min-w-0 bg-[#050607] text-white">
    <PublicNav/>
    <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
    <main className="mx-auto max-w-[1600px] min-w-0 px-3 pb-28 pt-8 min-[380px]:px-5 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-6">
        <span className="flex items-center gap-2 text-[10px] font-black tracking-[.13em] text-[#ffa58a]"><Workflow size={16}/> MARGARYAN LABS / FINANCIAL FRONTIER / DISCOVERY ENGINE</span>
        <Link to="/research-ops" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/75"><ArrowLeft size={15}/>{ru?"Центр исследований":"Research Mission Control"}</Link>
      </div>
      <header className="mt-9 max-w-5xl">
        <div className="flex items-center gap-2 text-[10px] font-black tracking-[.1em] text-[#f9a38f]"><FlaskConical size={16}/> EXPERIMENT 004 / SOURCE-BACKED RETROSPECTIVE SCREEN</div>
        <h1 className="mt-5 text-[clamp(2.6rem,6vw,6.7rem)] font-black leading-[.98] tracking-[-.075em]">DISCOVER.<br/><span className="text-[#ffa088]">THEN DISPROVE.</span></h1>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-white/55">{ru
          ?"Вместо тысячи придуманных торговых идей — три проверяемых вопроса к реальным записанным состояниям рынка, фиксированные контрольные сдвиги и честное выявление противоречий."
          :"Instead of a thousand improvised trading tips: three falsifiable questions addressed to actual recorded market states, fixed negative controls, and transparent contradictions."}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <span className="rounded-full border border-[#ff9b87]/25 bg-[#ff9b87]/[.06] px-3 py-2 text-[11px] font-bold text-[#ffc6b7]">MR-04 / 3 FROZEN QUESTIONS</span>
          <span className="rounded-full border border-white/10 bg-white/[.025] px-3 py-2 text-[11px] font-semibold text-white/60">BTC / ETH / SOL</span>
          <span className="rounded-full border border-white/10 bg-white/[.025] px-3 py-2 text-[11px] font-semibold text-white/60">RETROSPECTIVE · NOT VALIDATED ALPHA</span>
        </div>
      </header>
      <CrossAssetResearchMr02 showDiscovery/>
      <ProspectiveResearchMr05 compact/>
      <section className="mt-8 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-[#ff9e87]/20 bg-[#ff9e87]/[.045] p-5 sm:p-7">
        <div className="flex max-w-3xl items-start gap-3"><ShieldCheck size={22} className="mt-1 shrink-0 text-[#ffd0c0]"/><div>
          <h2 className="text-xl font-bold tracking-[-.04em]">{ru?"От гипотезы к проверке, а не к ордеру":"From hypothesis to audit — not an order"}</h2>
          <p className="mt-2 text-xs leading-6 text-white/55">{ru
            ?"Скрининг прошлых событий не регистрирует будущее исследование задним числом. Чтобы установить новый принцип, необходим отдельный заранее зарегистрированный независимый эксперимент."
            :"Past-event screening cannot retroactively preregister a future experiment. Genuine scientific confirmation requires a separate independently preregistered prospective study."}</p>
        </div></div>
        <Link to="/research-review" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#ff937b] px-4 text-xs font-extrabold text-[#21100d]">{ru?"Проверить методологию":"Review methodology"}<ArrowRight size={16}/></Link>
      </section>
    </main>
  </div>;
}
