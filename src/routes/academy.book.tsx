import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BookOpen, ChevronRight, ExternalLink } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { ACADEMY_LANGUAGES, type AcademyLanguage, useAcademyLanguage } from "@/lib/academy-language";
import ruChapter from "../../education/book/ru/01-market-owes-you-nothing.md?raw";
import enChapter from "../../education/book/en/01-market-owes-you-nothing.md?raw";
import hyChapter from "../../education/book/hy/01-market-owes-you-nothing.md?raw";

export const Route = createFileRoute("/academy/book")({
  head: () => ({ meta: [
    { title: "Read VETO REAL TRADING — The Market Owes You Nothing" },
    { name: "description", content: "Read the first editorial chapter of VETO REAL TRADING in Russian, English or Armenian. Free, no sign-up." },
  ] }),
  component: BookReader,
});

const chapterByLanguage: Record<AcademyLanguage, string> = { ru: ruChapter, en: enChapter, hy: hyChapter };
const UI: Record<AcademyLanguage,{back:string; volume:string; draft:string; note:string; progress:string; notReleased:string; sources:string;}> = {
  ru:{back:"В Академию",volume:"ТОМ I / ВЕЛИКАЯ ИЛЛЮЗИЯ",draft:"Редакционный черновик",note:"Читать бесплатно. Первая глава находится на редакционной проверке; полная книга ещё пишется.",progress:"Прочитано",notReleased:"Следующие главы готовятся",sources:"Проверяемые первоисточники"},
  en:{back:"Back to Academy",volume:"VOLUME I / THE GREAT ILLUSION",draft:"Editorial draft",note:"Read for free. This first chapter is in editorial review; the complete book is still being written.",progress:"Read",notReleased:"Further chapters are in development",sources:"Primary source references"},
  hy:{back:"Վերադառնալ ակադեմիա",volume:"ՀԱՏՈՐ I / ՄԵԾ ՊԱՏՐԱՆՔԸ",draft:"Խմբագրական սևագիր",note:"Կարդալն անվճար է։ Առաջին գլուխը դեռ խմբագրվում է, իսկ ամբողջ գիրքը պատրաստ չէ։",progress:"Կարդացված",notReleased:"Հաջորդ գլուխները պատրաստվում են",sources:"Սկզբնաղբյուրներ"},
};

const SOURCES = [
  {name:"SEC · Trading Seminar Fraud",href:"https://www.sec.gov/files/investor/alerts/tradingseminars.htm"},
  {name:"CFTC · Virtual Currency Risks",href:"https://www.cftc.gov/LearnAndProtect/AdvisoriesAndArticles/understand_risks_of_virtual_currency.html"},
  {name:"BIS · Working Paper 1049",href:"https://www.bis.org/publications/working-paper-1049-crypto-trading-and-bitcoin-prices-evidence-new-database-retail-adoption"},
];

function BookReader(){
  const {language,changeLanguage}=useAcademyLanguage();
  const t=UI[language];
  const [progress,setProgress]=useState(0);
  const paragraphs=useMemo(()=>chapterByLanguage[language].trim().split(/\n\s*\n/),[language]);

  useEffect(()=>{
    const key="veto-book-progress-v1-"+language;
    const update=()=>{
      const max=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
      const value=Math.min(100,Math.round(window.scrollY/max*100));
      setProgress(value);
      try{ window.localStorage.setItem(key,String(value)); }catch{/* nonessential */}
    };
    update();
    window.addEventListener("scroll",update,{passive:true});
    window.addEventListener("resize",update);
    return()=>{window.removeEventListener("scroll",update);window.removeEventListener("resize",update);};
  },[language]);

  return <main lang={language} className="min-h-screen bg-[#070809] text-[#f4f4f2]">
    <PublicNav />
    <div className="sticky top-[72px] z-40 h-[2px] bg-white/5"><div className="h-full bg-[#ff553d] transition-[width] duration-150" style={{width:progress+"%"}}/></div>
    <div className="mx-auto grid max-w-[1440px] gap-12 px-5 pb-24 pt-10 sm:px-8 lg:grid-cols-[275px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-28 lg:h-[calc(100vh-9rem)]">
        <Link to="/academy" className="inline-flex items-center gap-2 text-xs font-semibold text-white/65 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
        <div className="mt-10 text-xs font-black tracking-[.15em]">VETO <span className="text-[#ff553d]">/</span> REAL TRADING</div>
        <div className="mt-7 text-[10px] font-bold tracking-[.17em] text-[#ff553d]">{t.volume}</div>
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-[#ff553d]/25 bg-[#ff553d]/[.07] p-4">
          <BookOpen className="size-4 shrink-0 text-[#ff553d]"/>
          <div className="text-xs font-semibold">{paragraphs[0]?.replace(/^#\s*/,"")}</div>
        </div>
        <div className="mt-4 flex items-center gap-2 px-3 text-xs text-white/45"><ChevronRight className="size-3.5"/>{t.notReleased}</div>
        <div className="mt-8 border-t border-white/10 pt-6">
          <div className="mb-3 text-[10px] font-semibold uppercase tracking-[.16em] text-white/45">LANGUAGE / ԼԵԶՈՒ</div>
          <div className="grid grid-cols-3 gap-1">
            {ACADEMY_LANGUAGES.map(x=><button key={x.code} onClick={()=>changeLanguage(x.code)} aria-pressed={language===x.code}
              className={`rounded-lg px-2 py-2 text-xs font-semibold ${language===x.code?"bg-[#ff553d] text-black":"border border-white/10 text-white/60 hover:bg-white/5"}`}>{x.code.toUpperCase()}</button>)}
          </div>
        </div>
        <div className="mt-7 text-xs text-white/50">{t.progress}: <span className="font-mono text-white">{progress}%</span></div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-[#ff553d]" style={{width:progress+"%"}}/></div>
      </aside>

      <article className="min-w-0 max-w-[790px] pb-24">
        <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold uppercase tracking-[.16em] text-white/45"><span className="rounded-full border border-[#ff553d]/30 px-3 py-1 text-[#ff553d]">{t.draft}</span> VETO PRESS · 2026</div>
        <div className="mt-6 mb-12 border-b border-white/10 pb-9 text-sm leading-7 text-white/55">{t.note}</div>
        <div className="space-y-6">
          {paragraphs.map((p,index)=>{
            const item=p.trim();
            if(item.startsWith("# "))return <h1 key={index} className="pb-4 text-[clamp(2.65rem,6vw,5.4rem)] font-black leading-[.98] tracking-[-.055em]">{item.slice(2)}</h1>;
            if(item.startsWith("## "))return <h2 key={index} className="pt-9 text-2xl font-bold leading-tight tracking-[-.03em] sm:text-3xl">{item.slice(3)}</h2>;
            if(item.startsWith("### "))return <h3 key={index} className="pt-5 text-xl font-semibold">{item.slice(4)}</h3>;
            return <p key={index} className="whitespace-pre-line text-[15px] leading-[1.9] text-white/75 sm:text-[17px]">{item}</p>;
          })}
        </div>
        <section className="mt-16 border-t border-white/10 pt-8">
          <div className="mb-5 text-[10px] font-semibold uppercase tracking-[.18em] text-[#ff553d]">{t.sources}</div>
          <div className="space-y-3">{SOURCES.map(source=><a key={source.href} href={source.href} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-4 rounded-xl border border-white/[.08] p-4 text-sm text-white/65 transition hover:border-white/25 hover:text-white">{source.name}<ExternalLink className="size-4 shrink-0"/></a>)}</div>
        </section>
      </article>
    </div>
  </main>;
}
