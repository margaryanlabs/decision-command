import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { ACADEMY_LANGUAGES, type AcademyLanguage, useAcademyLanguage } from "@/lib/academy-language";
import { BOOK_CHAPTERS, CHAPTER_TEXT, ACADEMY_SOURCES, type ChapterId } from "@/lib/academy-manuscripts";

export const Route = createFileRoute("/academy/book")({
  head: () => ({ meta: [
    { title: "Read VETO REAL TRADING — The Market Owes You Nothing" },
    { name: "description", content: "Nine draft chapters of VETO REAL TRADING in Russian, English and Armenian." },
  ] }),
  component: BookReader,
});

const UI: Record<AcademyLanguage,{back:string; volume:string; draft:string; note:string; progress:string; notReleased:string; sources:string;}> = {
  ru:{back:"В Академию",volume:"КНИГА / ЧАСТИ I–II",draft:"Редакционный черновик",note:"Шесть глав о финансовых иллюзиях и три главы о денежной системе доступны бесплатно. Материал находится на редакционной проверке.",progress:"Прочитано",notReleased:"Следующие главы готовятся",sources:"Проверяемые первоисточники"},
  en:{back:"Back to Academy",volume:"BOOK / PARTS I–II",draft:"Editorial draft",note:"Six chapters on financial illusions plus three on the monetary system are free to read. All are editorial drafts.",progress:"Read",notReleased:"Further chapters are in development",sources:"Primary source references"},
  hy:{back:"Վերադառնալ ակադեմիա",volume:"ԳԻՐՔ / ՄԱՍԵՐ I–II",draft:"Խմբագրական սևագիր",note:"Վեց գլուխ ֆինանսական պատրանքների և երեք գլուխ դրամական համակարգի մասին հասանելի են անվճար։ Բոլորը խմբագրական սևագրեր են։",progress:"Կարդացված",notReleased:"Հաջորդ գլուխները պատրաստվում են",sources:"Սկզբնաղբյուրներ"},
};



function InlineText({text}:{text:string}) {
  return <>{text.split(/(\\*\\*[^*]+\\*\\*)/g).map((segment,index)=>
    segment.startsWith("**")&&segment.endsWith("**")
      ?<strong key={index} className="font-semibold text-white">{segment.slice(2,-2)}</strong>
      :<span key={index}>{segment}</span>
  )}</>;
}

function BookReader(){
  const {language,changeLanguage}=useAcademyLanguage();
  const t=UI[language];
  const [progress,setProgress]=useState(0);
  const [chapterId,setChapterId]=useState<ChapterId>("01");
  const chapterIndex=BOOK_CHAPTERS.findIndex(ch=>ch.id===chapterId);
  const chapter=BOOK_CHAPTERS[chapterIndex] ?? BOOK_CHAPTERS[0];
  const nextChapter=BOOK_CHAPTERS[chapterIndex+1];
  const currentPart=chapter.part===1?(language==="ru"?"I / ВЕЛИКАЯ ИЛЛЮЗИЯ":language==="hy"?"I / ՄԵԾ ՊԱՏՐԱՆՔԸ":"I / THE GREAT ILLUSION"):(language==="ru"?"II / ДЕНЬГИ И ФИНАНСОВАЯ СИСТЕМА":language==="hy"?"II / ՓՈՂ ԵՎ ՖԻՆԱՆՍԱԿԱՆ ՀԱՄԱԿԱՐԳ":"II / MONEY AND FINANCIAL SYSTEM");
  const paragraphs=useMemo(()=>CHAPTER_TEXT[language][chapter.id].trim().split(/\n\s*\n/),[language,chapter.id]);

  useEffect(()=>{
    const sync=()=>{
      const fromHash=window.location.hash.match(/^#chapter-(0[1-9])$/)?.[1];
      if(fromHash&&BOOK_CHAPTERS.some(ch=>ch.id===fromHash)) {setChapterId(fromHash as ChapterId);return;}
      try {const stored=window.localStorage.getItem("veto-academy-last-chapter");if(stored&&BOOK_CHAPTERS.some(ch=>ch.id===stored))setChapterId(stored as ChapterId);}catch{/* optional */}
    };
    sync();
    window.addEventListener("hashchange",sync);
    return()=>window.removeEventListener("hashchange",sync);
  },[]);

  function chooseChapter(id:ChapterId) {
    setChapterId(id);
    window.history.replaceState(null,"","#chapter-"+id);
    window.scrollTo({top:0,behavior:"instant"});
  }

  useEffect(()=>{
    const key="veto-book-progress-v2-"+language+"-"+chapter.id;
    try {window.localStorage.setItem("veto-academy-last-chapter",chapter.id);}catch{/* optional */}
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
  },[language,chapter.id]);

  return <main lang={language} className="min-h-screen bg-[#070809] text-[#f4f4f2]">
    <PublicNav />
    <div className="sticky top-[72px] z-40 h-[2px] bg-white/5"><div className="h-full bg-[#ff553d] transition-[width] duration-150" style={{width:progress+"%"}}/></div>
    <div className="mx-auto grid max-w-[1440px] gap-12 px-5 pb-24 pt-10 sm:px-8 lg:grid-cols-[305px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-28 lg:h-[calc(100vh-9rem)] lg:overflow-y-auto lg:pr-2">
        <Link to="/academy" className="inline-flex items-center gap-2 text-xs font-semibold text-white/65 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
        <div className="mt-10 text-xs font-black tracking-[.15em]">VETO <span className="text-[#ff553d]">/</span> REAL TRADING</div>
        <div className="mt-7 text-[10px] font-bold tracking-[.17em] text-[#ff553d]">{t.volume}</div>
        <nav aria-label="Chapters" className="mt-5 flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
          {BOOK_CHAPTERS.map(ch=><button type="button" key={ch.id} onClick={()=>chooseChapter(ch.id)} aria-current={chapterId===ch.id?"page":undefined} className={`flex min-w-[155px] items-start gap-3 rounded-xl border p-3 text-left transition lg:w-full lg:min-w-0 ${ch.id===chapterId?"border-[#ff553d]/30 bg-[#ff553d]/[.08] text-white":"border-white/10 bg-white/[.02] text-white/55 hover:text-white"}`}>
            <span className="font-mono text-xs text-[#ff553d]">{ch.id}</span><span><span className="block text-[9px] uppercase tracking-wide text-white/40">{ch.part===1?"PART I":"PART II"}</span><span className="text-xs font-semibold leading-5">{ch.title[language]}</span></span>
          </button>)}
        </nav>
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
        <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold uppercase tracking-[.16em] text-white/45"><span className="rounded-full border border-[#ff553d]/30 px-3 py-1 text-[#ff553d]">{t.draft}</span> VETO PRESS · 2026 <span>{chapter.id} / 09</span> <span>{currentPart}</span></div>
        <div className="mt-6 mb-12 border-b border-white/10 pb-9 text-sm leading-7 text-white/55">{t.note}</div>
        <div className="space-y-6">
          {paragraphs.map((p,index)=>{
            const item=p.trim();
            if(item.startsWith("# "))return <h1 key={index} className="pb-4 text-[clamp(2.65rem,6vw,5.4rem)] font-black leading-[.98] tracking-[-.055em]">{item.slice(2)}</h1>;
            if(item.startsWith("## "))return <h2 key={index} className="pt-9 text-2xl font-bold leading-tight tracking-[-.03em] sm:text-3xl">{item.slice(3)}</h2>;
            if(item.startsWith("### "))return <h3 key={index} className="pt-5 text-xl font-semibold">{item.slice(4)}</h3>;
            return <p key={index} className="whitespace-pre-line text-[15px] leading-[1.9] text-white/75 sm:text-[17px]"><InlineText text={item}/></p>;
          })}
        </div>
        <section className="mt-16 border-t border-white/10 pt-8">
          <div className="mb-5 text-[10px] font-semibold uppercase tracking-[.18em] text-[#ff553d]">{t.sources}</div>
          <div className="space-y-3">{chapter.sources.map(key=>{const source=ACADEMY_SOURCES[key];return source?<a key={key} href={source.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-4 rounded-xl border border-white/[.08] p-4 text-sm text-white/65 transition hover:border-white/25 hover:text-white">{source.title}<ExternalLink className="size-4 shrink-0"/></a>:null;})}</div>
        </section>
        {nextChapter?<button type="button" onClick={()=>chooseChapter(nextChapter.id)} className="mt-12 flex w-full items-center justify-between gap-5 rounded-xl border border-[#ff553d]/20 bg-[#ff553d]/[.07] p-6 text-left transition hover:bg-[#ff553d]/[.12]">
          <div><div className="text-xs uppercase tracking-widest text-[#ff553d]">{language==="ru"?"Следующая глава":language==="hy"?"Հաջորդ գլուխը":"Next chapter"}</div><div className="mt-2 text-lg font-bold">{nextChapter.title[language]}</div></div><ArrowRight className="size-5 shrink-0 text-[#ff553d]"/>
        </button>:<div className="mt-12 border-t border-white/10 pt-6 text-xs uppercase tracking-[.16em] text-white/50">{language==="ru"?"Продолжение книги готовится":language==="hy"?"Գրքի շարունակությունը պատրաստվում է":"Further chapters in development"}</div>}
      </article>
    </div>
  </main>;
}
