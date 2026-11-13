import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, FlaskConical, GraduationCap, ShieldAlert } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { ACADEMY_LANGUAGES, useAcademyLanguage, type AcademyLanguage } from "@/lib/academy-language";
import { FOUNDATION_LESSONS, type FoundationLessonId } from "@/lib/academy-foundation-data";
import { getFoundationMilestones, gradeFoundationAnswer, recordFoundationMilestone } from "@/lib/academy-foundation-progress";

export const Route = createFileRoute("/academy/foundation")({
  head: () => ({
    meta: [
      { title: "VETO Academy Foundation — Evidence Before Trading" },
      { name: "description", content: "Nine free source-linked study units and formative checks on money, crypto, trading risk and research. No trading promises or accreditation." },
    ],
  }),
  component: FoundationPath,
});

const COPY: Record<AcademyLanguage,{
  back:string; eyebrow:string; headline:string; intro:string; progress:string; navigation:string;
  reading:string; lab:string; assignment:string; knowledge:string; answer:string;
  correct:string; incorrect:string; next:string; complete:string; disclaimer:string;
  read:string; openLab:string; preview:string; selected:string; allDone:string;
}> = {
  ru: {
    back:"Академия",eyebrow:"VETO ACADEMY / FOUNDATION · БЕТА",
    headline:"ОТ МИФОВ К ДОКАЗАТЕЛЬСТВАМ.",
    intro:"Девять последовательных учебных блоков. В каждом — конкретные главы книги, действующая учебная лаборатория и мини-проверка понимания. Это первый образовательный маршрут, а не полный курс на 80–100 часов.",
    progress:"Успешных мини-проверок",navigation:"Учебные блоки",reading:"Изучить главы",lab:"Учебная лаборатория",assignment:"Практическое задание",
    knowledge:"ПРОВЕРКА ПОНИМАНИЯ",answer:"Выбери один вариант ответа.",correct:"Верно. Объяснение:",incorrect:"Пока неверно. Разбор:",
    next:"Следующий блок",complete:"Мини-проверка пройдена",disclaimer:"Один верный ответ не означает завершение профессионального курса, готовность к торговле или финансовую квалификацию. Только обучение. Результат сохраняется локально в этом браузере; сервер его не получает. Полные материалы и переводы проходят редакционную проверку.",
    read:"Читать главу",openLab:"Открыть лабораторию",preview:"Материал в разработке · бесплатный доступ",selected:"Текущий блок",allDone:"Все девять мини-проверок пройдены. Это не диплом и не подтверждение торгового навыка.",
  },
  en: {
    back:"Academy",eyebrow:"VETO ACADEMY / FOUNDATION · BETA",
    headline:"FROM HYPE TO EVIDENCE.",
    intro:"Nine sequential study units. Each links actual book chapters, an educational lab and one formative question. This is an introductory learning path, not the complete planned 80–100-hour curriculum.",
    progress:"Formative checks answered",navigation:"Study units",reading:"Read chapters",lab:"Educational lab",assignment:"Your research task",
    knowledge:"KNOWLEDGE CHECK",answer:"Choose one answer.",correct:"Correct. Explanation:",incorrect:"Not yet. Explanation:",
    next:"Next unit",complete:"Formative check passed",disclaimer:"A correct answer does not constitute professional training, trading competence or accreditation. Educational use only. Milestones are saved in this browser, never to a server. Long-form lessons and translations still require editorial review.",
    read:"Read chapter",openLab:"Open lab",preview:"Editorial beta · free access",selected:"Current unit",allDone:"All nine formative checks passed. This is not a certificate or verification of trading ability.",
  },
  hy: {
    back:"Ակադեմիա",eyebrow:"VETO ACADEMY / FOUNDATION · ՓՈՐՁՆԱԿԱՆ",
    headline:"ԽՈՍՏՈՒՄՆԵՐԻՑ ԴԵՊԻ ԱՊԱՑՈՒՅՑՆԵՐ։",
    intro:"Ինը հաջորդական ուսումնական բաժին՝ գրքի գլուխներով, ուսումնական լաբորատորիայով և մեկ ստուգիչ հարցով։ Սա նախնական ուղի է, ոչ ամբողջական 80–100-ժամյա ծրագիր։",
    progress:"Անցած ստուգիչ հարցեր",navigation:"Ուսումնական բաժիններ",reading:"Կարդալ գլուխները",lab:"Ուսումնական լաբորատորիա",assignment:"Գործնական առաջադրանք",
    knowledge:"ԳԻՏԵԼԻՔԻ ՍՏՈՒԳՈՒՄ",answer:"Ընտրիր մեկ պատասխան։",correct:"Ճիշտ է։ Բացատրություն՝",incorrect:"Դեռ ճիշտ չէ։ Բացատրություն՝",
    next:"Հաջորդ բաժինը",complete:"Ստուգիչ հարցն անցած է",disclaimer:"Մեկ ճիշտ պատասխանը չի հաստատում մասնագիտական պատրաստվածություն կամ առևտրային հմտություն։ Սա միայն ուսուցում է։ Արդյունքը պահվում է այս բրաուզերում և չի ուղարկվում սերվերին։ Տեքստերը դեռ ենթակա են խմբագրման։",
    read:"Կարդալ գլուխը",openLab:"Բացել լաբորատորիան",preview:"Խմբագրական փորձնական տարբերակ · անվճար",selected:"Ընտրված բաժին",allDone:"Ինը ստուգիչ հարցերն անցած են։ Սա վկայական կամ առևտրային կարողության ապացույց չէ։",
  },
};

export function FoundationPath(){
  const {language,changeLanguage}=useAcademyLanguage();
  const t=COPY[language];
  const [lessonId,setLessonId]=useState<FoundationLessonId>("001");
  const [selectedAnswer,setSelectedAnswer]=useState<number|null>(null);
  const [milestones,setMilestones]=useState<string[]>([]);
  const index=FOUNDATION_LESSONS.findIndex(lesson=>lesson.id===lessonId);
  const lesson=FOUNDATION_LESSONS[index>=0?index:0]!;
  const localized=lesson.locale[language];
  const mastered=milestones.includes(lesson.id);
  const isCorrect=selectedAnswer!==null&&gradeFoundationAnswer(lesson.correct,selectedAnswer);

  useEffect(()=>{
    const restore=()=>{
      const hash=window.location.hash.match(/^#lesson-(00[1-9])$/)?.[1];
      if(hash&&FOUNDATION_LESSONS.some(lesson=>lesson.id===hash))setLessonId(hash as FoundationLessonId);
    };
    restore();
    window.addEventListener("hashchange",restore);
    return()=>window.removeEventListener("hashchange",restore);
  },[]);

  useEffect(()=>{
    setMilestones(getFoundationMilestones(window.localStorage,language));
    setSelectedAnswer(null);
  },[language]);

  useEffect(()=>{setSelectedAnswer(null);},[lessonId]);

  function chooseLesson(id:FoundationLessonId){
    setLessonId(id);
    window.history.replaceState(null,"","#lesson-"+id);
    window.requestAnimationFrame(()=>document.getElementById("foundation-unit")?.scrollIntoView({behavior:"auto",block:"start"}));
  }

  function chooseAnswer(choice:number){
    setSelectedAnswer(choice);
    if(gradeFoundationAnswer(lesson.correct,choice)){
      setMilestones(recordFoundationMilestone(window.localStorage,language,lesson.id));
    }
  }

  function menuItem(id:FoundationLessonId){
    const unit=FOUNDATION_LESSONS.find(item=>item.id===id)!;
    const active=lesson.id===id;
    const done=milestones.includes(id);
    return <button key={id} type="button" onClick={()=>chooseLesson(id)} aria-current={active?"step":undefined}
      className={`group flex min-h-[58px] w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff604a] ${active?"border-[#ff604a]/45 bg-[#ff604a]/[.095] text-white":"border-white/[.07] bg-white/[.02] text-white/65 hover:border-white/20 hover:bg-white/[.05]"}`}>
      <span className="w-8 shrink-0 font-mono text-xs font-semibold text-[#ff725d]">{id}</span>
      <span className="min-w-0 flex-1 break-words text-xs font-semibold leading-5">{unit.locale[language].title}</span>
      {done&&<Check aria-label={t.complete} className="size-4 shrink-0 text-[#ff725d]"/>}
    </button>;
  }

  return <main lang={language} className="veto-academy-theme-page min-h-screen min-w-0 overflow-x-clip bg-[#060708] text-[#f4f5f2]">
    <PublicNav />
    <div className="mx-auto w-full max-w-[1400px] min-w-0 px-3 pb-24 pt-7 min-[380px]:px-5 sm:px-8 sm:pt-11">
      <header className="border-b border-white/10 pb-9 sm:pb-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-white/60 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
          <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[.03] p-1" role="group" aria-label="Learning language">
            {ACADEMY_LANGUAGES.map(item=><button type="button" key={item.code} onClick={()=>changeLanguage(item.code)} aria-pressed={language===item.code}
              className={`min-h-11 rounded-lg px-3 text-xs font-bold ${language===item.code?"bg-[#ff604a] text-[#1a0804]":"text-white/65 hover:bg-white/10"}`}>{item.code.toUpperCase()}</button>)}
          </div>
        </div>
        <div className="mt-10 text-[10px] font-bold uppercase tracking-[.21em] text-[#ff6b53]">{t.eyebrow}</div>
        <h1 className="mt-4 max-w-[1050px] break-words text-[clamp(2.2rem,6vw,5.9rem)] font-black leading-[.99] tracking-[-.06em] [overflow-wrap:anywhere]">{t.headline}</h1>
        <p className="mt-6 max-w-[720px] text-sm leading-8 text-white/60 sm:text-base">{t.intro}</p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <div role="status" className="rounded-full border border-[#ff604a]/30 bg-[#ff604a]/[.08] px-4 py-2 text-xs font-semibold text-white/80">
            {t.progress} · <span className="font-mono text-[#ff806b]">{milestones.length} / {FOUNDATION_LESSONS.length}</span>
          </div>
          <div className="text-[11px] text-white/40">{t.preview}</div>
        </div>
        <div className="mt-5 h-1 max-w-[580px] overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div className="h-full bg-[#ff604a] transition-[width]" style={{width:`${milestones.length/FOUNDATION_LESSONS.length*100}%`}}/>
        </div>
        {milestones.length===FOUNDATION_LESSONS.length&&<p className="mt-5 text-sm text-white/70">{t.allDone}</p>}
      </header>
      <div className="mt-8 grid min-w-0 grid-cols-1 gap-7 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-12">
        <aside aria-label={t.navigation} className="min-w-0 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pr-2">
          <h2 className="mb-3 text-[10px] font-bold uppercase tracking-[.16em] text-white/40">{t.navigation}</h2>
          <nav className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">{FOUNDATION_LESSONS.map(item=>menuItem(item.id))}</nav>
        </aside>
        <article id="foundation-unit" className="min-w-0 scroll-mt-28 pb-14">
          <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] font-bold tracking-[.17em] text-[#ff6b53]">
            <span>FOUNDATION / {lesson.id}</span><span className="text-white/40">{t.selected}</span>
          </div>
          <h2 className="mt-4 max-w-[830px] break-words text-[clamp(1.9rem,4vw,3.8rem)] font-bold leading-[1.08] tracking-[-.045em]">{localized.title}</h2>
          <p className="mt-5 max-w-[790px] border-l-2 border-[#ff604a] pl-5 text-sm leading-8 text-white/70 sm:text-base">{localized.thesis}</p>
          <div className="mt-8 grid min-w-0 gap-4 xl:grid-cols-2">
            <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.035] p-5 sm:p-7">
              <div className="flex items-center gap-3"><BookOpen className="size-5 text-[#ff604a]"/><h3 className="text-sm font-bold">{t.reading}</h3></div>
              <div className="mt-5 flex flex-wrap gap-2">
                {lesson.chapters.map(id=><a key={id} href={`/academy/book#chapter-${id}`} aria-label={`${t.read} ${id}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm font-semibold hover:border-[#ff604a]/60 hover:bg-[#ff604a]/10">
                  <span className="font-mono text-[#ff6b53]">{id}</span><ArrowRight className="size-3.5 text-white/50"/>
                </a>)}
              </div>
            </section>
            <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.035] p-5 sm:p-7">
              <div className="flex items-center gap-3"><FlaskConical className="size-5 text-[#ff604a]"/><h3 className="text-sm font-bold">{t.lab}</h3></div>
              <a href={`/academy#${lesson.lab}`} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#ff604a]/35 bg-[#ff604a]/10 px-4 text-sm font-semibold text-white hover:bg-[#ff604a]/20">
                {t.openLab}<ArrowRight className="size-4 text-[#ff604a]"/>
              </a>
            </section>
          </div>
          <section className="mt-5 rounded-2xl border border-white/10 bg-white/[.02] p-5 sm:p-7">
            <h3 className="text-[10px] font-bold uppercase tracking-[.16em] text-[#ff6b53]">{t.assignment}</h3>
            <p className="mt-4 text-sm leading-8 text-white/75 sm:text-base">{localized.exercise}</p>
          </section>
          <section className="mt-7 rounded-2xl border border-[#ff604a]/25 bg-[linear-gradient(145deg,rgba(255,96,74,.075),rgba(255,255,255,.015))] p-5 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <GraduationCap className="size-5 text-[#ff604a]"/>
              <h3 className="text-[11px] font-bold uppercase tracking-[.16em]">{t.knowledge}</h3>
              {mastered&&<span className="ml-auto inline-flex items-center gap-1 rounded-full border border-[#ff604a]/30 px-3 py-1 text-[10px] text-[#ff9a89]"><Check className="size-3"/>{t.complete}</span>}
            </div>
            <p className="mt-6 text-lg font-bold leading-8">{localized.question}</p>
            <p className="mt-2 text-xs text-white/45">{t.answer}</p>
            <div className="mt-5 grid gap-2" role="group" aria-label={t.knowledge}>
              {localized.answers.map((answer,choice)=>{
                const active=selectedAnswer===choice;
                return <button key={choice} type="button" onClick={()=>chooseAnswer(choice)} aria-pressed={active}
                  className={`flex min-h-[56px] w-full min-w-0 items-start gap-4 rounded-xl border px-4 py-4 text-left text-sm leading-6 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff604a] ${active?"border-[#ff604a]/70 bg-[#ff604a]/15 text-white":"border-white/10 bg-[#08090b]/70 text-white/75 hover:border-white/30 hover:bg-white/5"}`}>
                  <span className="font-mono font-bold text-[#ff725d]">{String.fromCharCode(65+choice)}</span><span className="min-w-0 break-words">{answer}</span>
                </button>;
              })}
            </div>
            {selectedAnswer!==null&&<div aria-live="polite" role="status" className={`mt-5 rounded-xl border p-4 text-sm leading-7 ${isCorrect?"border-emerald-400/25 bg-emerald-400/[.055] text-white/85":"border-[#ff604a]/25 bg-[#ff604a]/[.045] text-white/85"}`}>
              <strong className="block">{isCorrect?t.correct:t.incorrect}</strong>{localized.explanation}
              {isCorrect&&<a href="/veto-charts?market=BTC&interval=15m"
                className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4">
                {language==="ru"?"Применить на графике BTC":language==="hy"?"Կիրառել BTC գծապատկերում":"Apply on the BTC chart"}
                <ArrowRight className="size-4" aria-hidden="true"/>
              </a>}
            </div>}
          </section>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-[690px] text-xs leading-6 text-white/45"><ShieldAlert className="mr-2 inline size-4 text-[#ff604a]"/>{t.disclaimer}</p>
            {index===FOUNDATION_LESSONS.length-1&&<Link to="/academy/professional"
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#ff604a]/40 bg-[#ff604a]/[.09] px-5 text-sm font-semibold text-white hover:bg-[#ff604a]/20">
              {language==="ru"?"Исследовать Professional Casebook":language==="hy"?"Ուսումնասիրել Professional դեպքերը":"Explore Professional Casebook"}
              <ArrowRight className="size-4 text-[#ff604a]"/>
            </Link>}
            {index<FOUNDATION_LESSONS.length-1&&<button type="button" onClick={()=>chooseLesson(FOUNDATION_LESSONS[index+1]!.id)}
              className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl border border-white/20 px-5 text-sm font-semibold hover:bg-white/5">
              {t.next}<ArrowRight className="size-4 text-[#ff604a]"/>
            </button>}
          </div>
        </article>
      </div>
    </div>
  </main>;
}
