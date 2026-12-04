import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ChevronUp, ExternalLink, Languages, Bookmark, Search, Settings2 } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { ACADEMY_LANGUAGES, type AcademyLanguage, useAcademyLanguage } from "@/lib/academy-language";
import { BOOK_CHAPTERS, CHAPTER_TEXT, ACADEMY_SOURCES, type ChapterId } from "@/lib/academy-manuscripts";
import { getCompletedChapters, getReaderProgress, setCompletedChapters, setReaderProgress } from "@/lib/academy-reading-progress";
import { DEFAULT_READING_PREFERENCES, getBookmarkedChapters, getReadingPreferences, saveReadingPreferences, toggleBookmarkedChapter, type ReadingPreferences } from "@/lib/academy-reader-preferences";
import "@/components/academy/academy-reader-premium.css";

export const Route = createFileRoute("/academy/book")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({ meta: [
    { title: "VETO REAL TRADING — Finance Without Illusions" },
    { name: "description", content: "Thirty-five research draft chapters and a founder prologue of VETO REAL TRADING in Russian, English and Armenian, free to read." },
  ] }),
  component: BookReader,
});

const UI = {
  ru: {
    back:"В Академию",volume:"КНИГА / ПРОЛОГ И ЧАСТИ I–XI",draft:"Редакционный черновик",
    note:"35 глав и пролог: рынки, крипто, риск, психология и исследование стратегий. Книга ещё в работе.",
    progress:"Прочитано",sources:"Проверяемые первоисточники",chapters:"Оглавление",next:"Следующая глава",
    previous:"Назад",end:"Продолжение книги готовится",
    part0:"ПРОЛОГ / ИСТОРИЯ VETO",part11:"XI / ОТ ВОПРОСОВ К СИСТЕМЕ",
    part1:"I / ВЕЛИКАЯ ИЛЛЮЗИЯ",part2:"II / ДЕНЬГИ И ФИНАНСОВАЯ СИСТЕМА",part3:"III / АНАТОМИЯ КРИПТОВАЛЮТ",part4:"IV / МИКРОСТРУКТУРА РЫНКА",part5:"V / ТЕХНИЧЕСКИЙ АНАЛИЗ И ПРОВЕРКИ",part6:"VI / ДЕРИВАТИВЫ И МАРЖА",part7:"VII / МАТЕМАТИКА РИСКА",part8:"VIII / ПСИХОЛОГИЯ РЕШЕНИЙ",part9:"IX / ИССЛЕДОВАНИЕ СТРАТЕГИЙ",part10:"X / ЦЕНА ВЫБОРА", 
    chapterCount:"35 глав + пролог · бесплатно",openChapters:"Открыть оглавление",closeChapters:"Свернуть оглавление",
    disclosure:"Этот материал предназначен для образования, а не для получения индивидуальной инвестиционной рекомендации.",
    completed:"Завершено", markRead:"Отметить главу прочитанной", unmarkRead:"Вернуть в чтение", completedBadge:"Прочитано",
    settings:"Настройки чтения",theme:"Фон страницы",scale:"Размер текста",measure:"Ширина строки",night:"Тёмный",paper:"Бумага",regular:"Обычный",large:"Крупный",extra:"Очень крупный",focused:"Удобная",wide:"Широкая",search:"Поиск по главам и текстам",noResults:"По запросу ничего не найдено",bookmark:"Сохранить главу",unbookmark:"Убрать закладку",bookmarked:"Закладка",
  },
  en: {
    back:"Back to Academy",volume:"BOOK / PROLOGUE + PARTS I–XI",draft:"Editorial draft",
    note:"35 draft chapters and a prologue covering markets, crypto, risk and strategy research. Editing continues.",
    progress:"Read",sources:"Primary source references",chapters:"Contents",next:"Next chapter",
    previous:"Previous",end:"More chapters in development",
    part0:"PROLOGUE / THE VETO STORY",part11:"XI / FROM QUESTIONS TO SYSTEMS",
    part1:"I / THE GREAT ILLUSION",part2:"II / MONEY AND FINANCIAL SYSTEM",part3:"III / CRYPTOCURRENCY ANATOMY",part4:"IV / MARKET MICROSTRUCTURE",part5:"V / TECHNICAL ANALYSIS AND TESTING",part6:"VI / DERIVATIVES AND MARGIN",part7:"VII / MATHEMATICS OF RISK",part8:"VIII / BEHAVIORAL FINANCE",part9:"IX / STRATEGY RESEARCH",part10:"X / THE PRICE OF CHOICE",
    chapterCount:"35 chapters + prologue · free",openChapters:"Open chapter list",closeChapters:"Close chapter list",
    disclosure:"Educational material only, not personalised investment advice.",
    completed:"Completed", markRead:"Mark chapter as read", unmarkRead:"Mark as unfinished", completedBadge:"Read",
    settings:"Reading settings",theme:"Page theme",scale:"Text size",measure:"Reading width",night:"Dark",paper:"Paper",regular:"Normal",large:"Large",extra:"Extra large",focused:"Comfortable",wide:"Wide",search:"Search chapters and texts",noResults:"No matching chapters",bookmark:"Bookmark chapter",unbookmark:"Remove bookmark",bookmarked:"Saved",
  },
  hy: {
    back:"Վերադառնալ ակադեմիա",volume:"ԳԻՐՔ / ՆԱԽԱԲԱՆ + ՄԱՍԵՐ I–XI",draft:"Խմբագրական սևագիր",
    note:"35 գլուխ և նախաբան՝ ֆինանսներ, կրիպտո, ռիսկեր և ռազմավարության ստուգում։ Խմբագրումը շարունակվում է։",
    progress:"Կարդացված",sources:"Սկզբնաղբյուրներ",chapters:"Բովանդակություն",next:"Հաջորդ գլուխը",
    previous:"Նախորդը",end:"Գրքի շարունակությունը պատրաստվում է",
    part0:"ՆԱԽԱԲԱՆ / VETO ՊԱՏՄՈՒԹՅՈՒՆԸ",part11:"XI / ՀԱՐՑԵՐԻՑ ԴԵՊԻ ՀԱՄԱԿԱՐԳ",
    part1:"I / ՄԵԾ ՊԱՏՐԱՆՔԸ",part2:"II / ՓՈՂ ԵՎ ՖԻՆԱՆՍԱԿԱՆ ՀԱՄԱԿԱՐԳ",part3:"III / ԿՐԻՊՏՈԱՐԺՈՒՅԹՆԵՐԻ ԿԱՌՈՒՑՎԱԾՔ",part4:"IV / ՇՈՒԿԱՅԻ ԿԱՌՈՒՑՎԱԾՔ",part5:"V / ՏԵԽՆԻԿԱԿԱՆ ՎԵՐԼՈՒԾՈՒԹՅՈՒՆ",part6:"VI / ԱԾԱՆՑՅԱԼՆԵՐ ԵՎ ՄԱՐԺԱ",part7:"VII / ՌԻՍԿԻ ՄԱԹԵՄԱՏԻԿԱ",part8:"VIII / ՖԻՆԱՆՍԱԿԱՆ ՈՐՈՇՈՒՄՆԵՐ",part9:"IX / ՌԱԶՄԱՎԱՐՈՒԹՅԱՆ ՀԵՏԱԶՈՏՈՒԹՅՈՒՆ",part10:"X / ԸՆՏՐՈՒԹՅԱՆ ԳԻՆԸ", 
    chapterCount:"35 գլուխ + նախաբան · անվճար",openChapters:"Բացել բովանդակությունը",closeChapters:"Փակել բովանդակությունը",
    disclosure:"Միայն կրթական նպատակներով, ոչ անհատական ներդրումային խորհուրդ։",
    completed:"Ավարտված", markRead:"Նշել գլուխը որպես կարդացված", unmarkRead:"Նշել որպես չավարտված", completedBadge:"Կարդացված",
    settings:"Ընթերցման կարգավորումներ",theme:"Էջի թեմա",scale:"Տառաչափ",measure:"Տեքստի լայնություն",night:"Մուգ",paper:"Թուղթ",regular:"Սովորական",large:"Մեծ",extra:"Շատ մեծ",focused:"Հարմար",wide:"Լայն",search:"Գլուխների և տեքստի որոնում",noResults:"Գլուխ չի գտնվել",bookmark:"Պահպանել գլուխը",unbookmark:"Հեռացնել էջանիշը",bookmarked:"Էջանիշ",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;

function TextWithEmphasis({text}:{text:string}) {
  // Editorial emphasis only. Text remains escaped by React, never parsed as HTML.
  return <>{text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((chunk,index)=>
    chunk.startsWith("**")&&chunk.endsWith("**")
      ? <strong key={index} className="font-semibold text-[#f5f5f3]">{chunk.slice(2,-2)}</strong>
      : chunk.startsWith("*")&&chunk.endsWith("*")&&chunk.length>2
        ? <em key={index} className="italic">{chunk.slice(1,-1)}</em>
        : <span key={index}>{chunk}</span>
  )}</>;
}

export function BookReader(){
  const { language, changeLanguage } = useAcademyLanguage();
  const t=UI[language];
  const [chapterId,setChapterId]=useState<ChapterId>("00");
  const [openContents,setOpenContents]=useState(false);
  const [progress,setProgress]=useState(0);
  const [completed,setCompleted]=useState<string[]>([]);
  const [bookmarks,setBookmarks]=useState<string[]>([]);
  const [preferences,setPreferences]=useState<ReadingPreferences>(DEFAULT_READING_PREFERENCES);
  const [searchQuery,setSearchQuery]=useState("");
  const chapterIndex=BOOK_CHAPTERS.findIndex(ch=>ch.id===chapterId);
  const chapter=BOOK_CHAPTERS[chapterIndex] ?? BOOK_CHAPTERS[0];
  const previous=BOOK_CHAPTERS[chapterIndex-1];
  const next=BOOK_CHAPTERS[chapterIndex+1];
  const sections=useMemo(()=>CHAPTER_TEXT[language][chapter.id].trim().split(/\n\s*\n/),[language,chapter.id]);
  const matchingChapters=useMemo(()=>{
    const query=searchQuery.trim().toLocaleLowerCase();
    if(!query)return BOOK_CHAPTERS;
    return BOOK_CHAPTERS.filter(ch=>
      ch.title[language].toLocaleLowerCase().includes(query) ||
      CHAPTER_TEXT[language][ch.id].toLocaleLowerCase().includes(query));
  },[language,searchQuery]);
  const partTitle=chapter.part===0?t.part0:chapter.part===11?t.part11:chapter.part===1?t.part1:chapter.part===2?t.part2:chapter.part===3?t.part3:chapter.part===4?t.part4:chapter.part===5?t.part5:chapter.part===6?t.part6:chapter.part===7?t.part7:chapter.part===8?t.part8:chapter.part===9?t.part9:t.part10;

  useEffect(()=>{
    const restore=()=>{
      const hash=window.location.hash.match(/^#chapter-(\d{2})$/)?.[1];
      if(hash&&BOOK_CHAPTERS.some(ch=>ch.id===hash)){setChapterId(hash as ChapterId);return;}
      try{
        const last=window.localStorage.getItem("veto-academy-last-chapter");
        if(last&&BOOK_CHAPTERS.some(ch=>ch.id===last))setChapterId(last as ChapterId);
      }catch{/* optional storage */}
    };
    restore();
    window.addEventListener("hashchange",restore);
    return()=>window.removeEventListener("hashchange",restore);
  },[]);

  useEffect(()=>{
    setCompleted(getCompletedChapters(window.localStorage,language));
  },[language]);
  useEffect(()=>{
    setBookmarks(getBookmarkedChapters(window.localStorage));
    setPreferences(getReadingPreferences(window.localStorage));
  },[]);

  useEffect(()=>{
    try{window.localStorage.setItem("veto-academy-last-chapter",chapter.id);}catch{/* optional storage */}
    const update=()=>{
      if(completed.includes(chapter.id)){
        setProgress(100);
        return;
      }
      const element=document.getElementById("veto-chapter-body");
      if(!element)return;
      const top=element.getBoundingClientRect().top+window.scrollY;
      const distance=Math.max(1,element.offsetHeight-window.innerHeight*.7);
      const value=Math.round(Math.max(0,Math.min(1,(window.scrollY-top+150)/distance))*100);
      setProgress(setReaderProgress(window.localStorage,language,chapter.id,value));
    };
    setProgress(getReaderProgress(window.localStorage,language,chapter.id));
    update();
    window.addEventListener("scroll",update,{passive:true});
    window.addEventListener("resize",update);
    return()=>{window.removeEventListener("scroll",update);window.removeEventListener("resize",update);};
  },[chapter.id,language,completed]);

  function toggleCompleted(){
    const next=completed.includes(chapter.id)
      ?completed.filter(id=>id!==chapter.id)
      :[...completed,chapter.id];
    setCompleted(setCompletedChapters(window.localStorage,language,next));
    if(next.includes(chapter.id))setProgress(100);
  }

  function changePreference(next:ReadingPreferences){
    setPreferences(saveReadingPreferences(window.localStorage,next));
  }
  function toggleBookmark(){
    setBookmarks(toggleBookmarkedChapter(window.localStorage,chapter.id));
  }
  function choose(id:ChapterId){
    setChapterId(id);
    setOpenContents(false);
    if(typeof window!=="undefined"){
      window.history.replaceState(null,"","#chapter-"+id);
      window.requestAnimationFrame(()=>document.getElementById("veto-chapter-body")?.scrollIntoView({behavior:"instant",block:"start"}));
    }
  }

  const contents=<div className="space-y-1.5">
    {matchingChapters.length===0&&<p className="py-5 text-xs text-white/50">{t.noResults}</p>}
    {matchingChapters.map((ch,index)=><div key={ch.id}>
      {(index===0||matchingChapters[index-1]?.part!==ch.part)&&
        <div className="pb-2 pt-4 text-[10px] font-bold uppercase leading-5 tracking-[.12em] text-[#bb5a6f]">{ch.part===0?t.part0:ch.part===11?t.part11:ch.part===1?t.part1:ch.part===2?t.part2:ch.part===3?t.part3:ch.part===4?t.part4:ch.part===5?t.part5:ch.part===6?t.part6:ch.part===7?t.part7:ch.part===8?t.part8:ch.part===9?t.part9:t.part10}</div>}
      <button type="button" onClick={()=>choose(ch.id)} aria-current={chapterId===ch.id?"page":undefined}
        className={`flex min-h-[46px] w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#bb5a6f] ${chapterId===ch.id?"border-[#bb5a6f]/40 bg-[#bb5a6f]/10 text-white":"border-white/[.07] bg-white/[.02] text-white/60 hover:bg-white/[.055] hover:text-white"}`}>
        <span className="w-7 shrink-0 font-mono text-[11px] text-[#bb5a6f]">{ch.id}</span>
        <span className="min-w-0 flex-1 break-words text-xs font-semibold leading-5">{ch.title[language]}</span>
        {bookmarks.includes(ch.id)&&<Bookmark aria-label={t.bookmarked} className="size-3.5 shrink-0 text-[#dc9caf]"/>}
        {completed.includes(ch.id)&&<Check aria-label={t.completedBadge} className="size-4 shrink-0 text-[#bb5a6f]"/>}
      </button>
    </div>)}
  </div>;

  return <main lang={language} className="veto-academy-reader veto-academy-theme-page min-h-screen min-w-0 overflow-x-clip bg-[#070809] text-[#f4f4f2]">
    <PublicNav />
    <div className="sticky top-[120px] z-40 h-[2px] bg-white/10 lg:top-[72px]" aria-hidden="true">
      <div className="h-full bg-[#923347] transition-[width] duration-150" style={{width:progress+"%"}}/>
    </div>
    <div className="mx-auto grid w-full max-w-[1390px] min-w-0 grid-cols-1 gap-6 px-3 pb-20 pt-6 min-[380px]:px-5 sm:gap-9 sm:px-8 sm:pt-10 lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-12 xl:grid-cols-[310px_minmax(0,1fr)]">
      <aside className="min-w-0 lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8.5rem)] lg:overflow-y-auto lg:pr-2">
        <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-xs font-semibold text-white/70 hover:text-white">
          <ArrowLeft className="size-4 shrink-0"/>{t.back}
        </Link>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 lg:mt-8">
          <div className="text-xs font-black tracking-[.12em]">VETO <span className="text-[#923347]">/</span> REAL TRADING</div>
          <div className="text-[10px] uppercase tracking-[.13em] text-white/45">{t.volume}</div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-1.5" role="group" aria-label="Book language">
          {ACADEMY_LANGUAGES.map(x=><button type="button" key={x.code} onClick={()=>changeLanguage(x.code)}
            aria-pressed={language===x.code} aria-label={x.label}
            className={`min-h-[44px] rounded-lg border px-2 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#bb5a6f] ${language===x.code?"border-[#bb5a6f] bg-[#923347] text-black":"border-white/15 text-white/65 hover:bg-white/5"}`}>{x.code.toUpperCase()}</button>)}
        </div>

        <details className="mt-5 rounded-xl border border-white/10 bg-white/[.025] p-3">
          <summary className="flex min-h-[32px] cursor-pointer list-none items-center gap-2 text-xs font-semibold text-white/80">
            <Settings2 className="size-4 text-[#bb5a6f]"/>{t.settings}<ChevronDown className="ml-auto size-4 text-white/45"/>
          </summary>
          <div className="mt-3 grid gap-3">
            <label className="grid gap-1 text-[11px] text-white/60">{t.theme}
              <select className="veto-reader-control" value={preferences.theme} onChange={event=>changePreference({...preferences,theme:event.target.value==="paper"?"paper":"night"})}>
                <option value="night">{t.night}</option><option value="paper">{t.paper}</option>
              </select>
            </label>
            <label className="grid gap-1 text-[11px] text-white/60">{t.scale}
              <select className="veto-reader-control" value={preferences.scale} onChange={event=>changePreference({...preferences,scale:event.target.value==="extra"?"extra":event.target.value==="large"?"large":"regular"})}>
                <option value="regular">{t.regular}</option><option value="large">{t.large}</option><option value="extra">{t.extra}</option>
              </select>
            </label>
            <label className="grid gap-1 text-[11px] text-white/60">{t.measure}
              <select className="veto-reader-control" value={preferences.measure} onChange={event=>changePreference({...preferences,measure:event.target.value==="wide"?"wide":"focused"})}>
                <option value="focused">{t.focused}</option><option value="wide">{t.wide}</option>
              </select>
            </label>
          </div>
        </details>
        <label className="mt-4 flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[.025] px-3 focus-within:border-[#923347]/50">
          <Search size={16} className="shrink-0 text-[#bb5a6f]"/>
          <input className="min-h-[46px] w-full min-w-0 bg-transparent text-xs text-white outline-none placeholder:text-white/35" type="search"
            value={searchQuery} onChange={event=>{setSearchQuery(event.target.value);setOpenContents(true);}}
            placeholder={t.search} aria-label={t.search}/>
        </label>
        <div className="mt-4 flex items-center justify-between gap-2 text-[11px] text-white/50">
          <span className="inline-flex items-center gap-2"><BookOpen className="size-3.5 shrink-0"/>{t.chapterCount}</span>
          <span className="shrink-0 font-mono text-white/70">{t.progress} {progress}%</span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-[#923347]" style={{width:progress+"%"}}/></div>
        <div role="status" className="mt-3 text-[11px] tracking-wide text-white/55">{t.completed}: <span className="font-semibold tabular-nums text-white">{completed.length}/{BOOK_CHAPTERS.length}</span></div>

        <button type="button" onClick={()=>setOpenContents(v=>!v)} aria-expanded={openContents}
          aria-controls="veto-mobile-toc" className="mt-4 flex min-h-[48px] w-full items-center justify-between rounded-xl border border-[#923347]/25 bg-[#923347]/[.065] px-4 text-left text-sm font-semibold text-white lg:hidden">
          <span className="flex min-w-0 items-center gap-2"><Languages className="size-4 shrink-0 text-[#923347]"/><span className="truncate">{chapter.id}. {chapter.title[language]}</span></span>
          {openContents?<ChevronUp className="ml-2 size-4 shrink-0"/>:<ChevronDown className="ml-2 size-4 shrink-0"/>}
        </button>
        {openContents&&<nav id="veto-mobile-toc" aria-label={t.chapters} className="mt-2 max-h-[min(65dvh,580px)] overflow-y-auto rounded-xl border border-white/10 bg-[#101114] p-3 lg:hidden">{contents}</nav>}
        <nav aria-label={t.chapters} className="mt-6 hidden lg:block">{contents}</nav>
      </aside>

      <article id="veto-chapter-body" data-reading-theme={preferences.theme} data-reading-scale={preferences.scale} data-reading-measure={preferences.measure}
        className="veto-reader-surface min-w-0 w-full max-w-[790px] scroll-mt-[142px] pb-20 lg:scroll-mt-28">
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase leading-5 tracking-[.11em] text-white/45">
          <span className="rounded-full border border-[#923347]/35 px-3 py-1 text-[#bb5a6f]">{t.draft}</span>
          <span>VETO PRESS · 2026</span><span>{chapter.id} / {BOOK_CHAPTERS.length}</span>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="veto-reader-editorial text-[10px] font-bold uppercase leading-5 tracking-[.14em] text-[#bb5a6f]">{partTitle}</div>
          <button className="veto-reader-bookmark" type="button" aria-pressed={bookmarks.includes(chapter.id)} onClick={toggleBookmark}>
            <Bookmark size={15} fill={bookmarks.includes(chapter.id)?"currentColor":"none"}/>{bookmarks.includes(chapter.id)?t.unbookmark:t.bookmark}
          </button>
        </div>
        <div aria-hidden="true" className="my-9 h-px w-24 bg-gradient-to-r from-[#923347] via-[#923347]/40 to-transparent sm:my-12" />
        <div className="space-y-5 sm:space-y-6">
          {sections.map((paragraph,index)=>{
            const item=paragraph.trim();
            if(item.startsWith("# "))return <h1 key={index} className="break-words pb-3 text-[clamp(2rem,5.5vw,4.4rem)] font-black leading-[1.04] tracking-[-.045em] [overflow-wrap:anywhere]">{item.slice(2)}</h1>;
            if(item.startsWith("## "))return <h2 key={index} className="break-words pt-7 text-[clamp(1.4rem,3.1vw,2rem)] font-bold leading-tight tracking-[-.03em] [overflow-wrap:anywhere]">{item.slice(3)}</h2>;
            if(item.startsWith("### "))return <h3 key={index} className="break-words pt-4 text-lg font-semibold [overflow-wrap:anywhere]">{item.slice(4)}</h3>;
            if(/^(-{3,}|\*{3,})$/.test(item))return <hr key={index} className="veto-reader-rule"/>;
            const lines=item.split("\n").map(line=>line.trim());
            if(lines.length>0&&lines.every(line=>/^\d+[.)]\s+/.test(line)))return <ol key={index} className="veto-reader-list list-decimal space-y-2 pl-6 text-white/75">{lines.map((line,i)=><li key={i}><TextWithEmphasis text={line.replace(/^\d+[.)]\s+/,"")}/></li>)}</ol>;
            if(lines.length>0&&lines.every(line=>/^[-*]\s+/.test(line)))return <ul key={index} className="veto-reader-list list-disc space-y-2 pl-6 text-white/75">{lines.map((line,i)=><li key={i}><TextWithEmphasis text={line.replace(/^[-*]\s+/,"")}/></li>)}</ul>;
            const literaryOpening=index===2&&["00","01","02","03","31","32","33","34","35"].includes(chapter.id);
            return <p key={index} className={literaryOpening
              ?"veto-reader-paragraph veto-reader-opening whitespace-pre-line break-words border-l-2 border-[#923347]/65 pl-4 text-[clamp(1.12rem,2.4vw,1.42rem)] font-medium leading-[1.8] tracking-[-.01em] text-white/90 [overflow-wrap:anywhere] sm:pl-6"
              :"veto-reader-paragraph whitespace-pre-line break-words text-[15px] leading-[1.9] text-white/75 [overflow-wrap:anywhere] sm:text-[18px]"}><TextWithEmphasis text={item}/></p>;
          })}
        </div>
        {chapter.sources.length>0&&<section className="mt-14 border-t border-white/10 pt-8">
          <h2 className="mb-5 text-[10px] font-semibold uppercase tracking-[.16em] text-[#bb5a6f]">{t.sources}</h2>
          <div className="grid gap-2 sm:grid-cols-2">{chapter.sources.map(key=>{const source=ACADEMY_SOURCES[key];return source?<a key={key} href={source.url} target="_blank" rel="noopener noreferrer"
            className="veto-reader-source flex min-h-[54px] min-w-0 items-center justify-between gap-3 rounded-xl border border-white/10 p-3 text-xs leading-5 text-white/70 transition hover:border-white/25 hover:text-white">
              <span className="min-w-0 break-words">{source.title}</span><ExternalLink className="size-4 shrink-0"/>
            </a>:null;})}</div>
        </section>}
        {(chapter.id==="16"||chapter.id==="17"||chapter.id==="18")&&<a href="/academy#execution-lab"
          className="veto-reader-lab-link mt-10 flex min-h-[64px] items-center justify-between gap-4 rounded-xl border border-[#923347]/30 bg-[#923347]/[.08] p-4 text-left transition hover:bg-[#923347]/[.13]">
          <span className="min-w-0"><span className="block text-[10px] font-bold tracking-[.15em] text-[#bb5a6f]">EXECUTION LAB / 005</span>
          <span className="mt-1 block break-words text-sm font-semibold">{language==="ru"?"Проверить эту механику в учебной лаборатории":language==="hy"?"Ուսումնասիրել մեխանիկան ինտերակտիվ լաբորատորիայում":"Explore this mechanism in the interactive lab"}</span></span>
          <ArrowRight className="size-5 shrink-0 text-[#bb5a6f]"/>
        </a>}
        {(chapter.id==="19"||chapter.id==="20"||chapter.id==="21")&&<a href="/academy#strategy-lab"
          className="veto-reader-lab-link mt-10 flex min-h-[64px] items-center justify-between gap-4 rounded-xl border border-[#923347]/30 bg-[#923347]/[.08] p-4 text-left transition hover:bg-[#923347]/[.13]">
          <span className="min-w-0"><span className="block text-[10px] font-bold tracking-[.15em] text-[#bb5a6f]">STRATEGY LAB / 006</span>
          <span className="mt-1 block break-words text-sm font-semibold">{language==="ru"?"Проверить переобучение и комиссии на учебных данных":language==="hy"?"Ստուգել գերհարմարեցումը ուսումնական տվյալներով":"Explore selection bias and trading costs in the learning lab"}</span></span>
          <ArrowRight className="size-5 shrink-0 text-[#bb5a6f]"/>
        </a>}
        {(chapter.id==="22"||chapter.id==="23"||chapter.id==="24")&&<a href="/academy#monte-carlo-lab"
          className="veto-reader-lab-link mt-10 flex min-h-[64px] items-center justify-between gap-4 rounded-xl border border-[#923347]/30 bg-[#923347]/[.08] p-4 text-left transition hover:bg-[#923347]/[.13]">
          <span className="min-w-0"><span className="block text-[10px] font-bold tracking-[.15em] text-[#bb5a6f]">RISK LAB / 007</span>
          <span className="mt-1 block break-words text-sm font-semibold">{language==="ru"?"Изучить просадки и условный риск в Monte Carlo":language==="hy"?"Ուսումնասիրել անկումը Monte Carlo լաբորատորիայում":"Explore synthetic drawdown and tail risk in Monte Carlo"}</span></span>
          <ArrowRight className="size-5 shrink-0 text-[#bb5a6f]"/>
        </a>}
        {(chapter.id==="25"||chapter.id==="26"||chapter.id==="27")&&<a href="/academy#behavior-lab"
          className="veto-reader-lab-link mt-10 flex min-h-[64px] items-center justify-between gap-4 rounded-xl border border-[#923347]/30 bg-[#923347]/[.08] p-4 text-left transition hover:bg-[#923347]/[.13]">
          <span className="min-w-0"><span className="block text-[10px] font-bold tracking-[.15em] text-[#bb5a6f]">BEHAVIOR LAB / 008</span>
          <span className="mt-1 block break-words text-sm font-semibold">{language==="ru"?"Исследовать решения в учебной лаборатории":language==="hy"?"Ուսումնասիրել որոշումները լաբորատորիայում":"Explore decisions in the interactive lab"}</span></span>
          <ArrowRight className="size-5 shrink-0 text-[#bb5a6f]"/>
        </a>}
        {(chapter.id==="28"||chapter.id==="29"||chapter.id==="30")&&<a href="/academy#research-lab" className="veto-reader-lab-link mt-10 flex min-h-[64px] items-center justify-between gap-4 rounded-xl border border-[#923347]/30 bg-[#923347]/[.08] p-4 text-left transition hover:bg-[#923347]/[.13]">
          <span className="min-w-0"><span className="block text-[10px] font-bold tracking-[.15em] text-[#bb5a6f]">RESEARCH LAB / 009</span>
          <span className="mt-1 block break-words text-sm font-semibold">{language==="ru"?"Проверить стратегию на своём локальном CSV":language==="hy"?"Փորձարկել ռազմավարությունը սեփական CSV-ով":"Explore walk-forward with your own local CSV"}</span></span>
          <ArrowRight className="size-5 shrink-0 text-[#bb5a6f]"/>
        </a>}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#923347]/25 bg-[#923347]/[.045] p-4">
          <span className="text-xs text-white/60">{chapter.id} / {BOOK_CHAPTERS.length} · {t.progress} {progress}%</span>
          <button type="button" onClick={toggleCompleted} aria-pressed={completed.includes(chapter.id)}
            className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border px-4 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#923347] ${completed.includes(chapter.id)?"border-[#923347] bg-[#923347] text-[#160504]":"border-white/20 bg-white/[.06] text-white hover:bg-white/[.12]"}`}>
            <Check className="size-4" />{completed.includes(chapter.id)?t.unmarkRead:t.markRead}
          </button>
        </div>
        <div className="veto-reader-disclaimer mt-5 rounded-xl border border-white/10 bg-white/[.025] p-4 text-xs leading-6 text-white/55">{t.disclosure}</div>
        <nav aria-label="Reader pagination" className="mt-10 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
          {previous?<button onClick={()=>choose(previous.id)} className="veto-reader-pager flex min-h-[68px] min-w-0 items-center gap-2 rounded-xl border border-white/10 p-4 text-left hover:bg-white/5">
            <ArrowLeft className="size-4 shrink-0 text-[#bb5a6f]"/><span className="min-w-0"><span className="block text-[10px] uppercase text-white/40">{t.previous}</span><span className="line-clamp-2 text-xs font-semibold">{previous.title[language]}</span></span></button>:<div className="hidden min-[360px]:block"/>}
          {next?<button onClick={()=>choose(next.id)} className="veto-reader-pager flex min-h-[68px] min-w-0 items-center justify-between gap-2 rounded-xl border border-[#923347]/25 bg-[#923347]/[.07] p-4 text-left hover:bg-[#923347]/[.13]">
            <span className="min-w-0"><span className="block text-[10px] uppercase text-[#bb5a6f]">{t.next}</span><span className="line-clamp-2 text-xs font-semibold">{next.title[language]}</span></span><ArrowRight className="size-4 shrink-0 text-[#bb5a6f]"/></button>
            :<div className="rounded-xl border border-white/10 p-4 text-xs text-white/50">{t.end}</div>}
        </nav>
      </article>
    </div>
  </main>;
}
