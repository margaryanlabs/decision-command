import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, BookOpen, GraduationCap, LineChart, FlaskConical } from "lucide-react";
import { BOOK_CHAPTERS } from "@/lib/academy-manuscripts";
import { getCompletedChapters, getReaderProgress } from "@/lib/academy-reading-progress";
import { getFoundationMilestones } from "@/lib/academy-foundation-progress";
import { nextUnexploredAcademyLab, type AcademyLabId } from "@/lib/academy-lab-milestones";
import type { AcademyLanguage } from "@/lib/academy-language";
import "./academy-learning-desk.css";

type LearningState = { chapterId:string; chapterPercent:number; readCount:number; lessonCount:number };
const INITIAL:LearningState = { chapterId:"00",chapterPercent:0,readCount:0,lessonCount:0 };
const WORDING:Record<AcademyLanguage,{
  eyebrow:string;title:string;intro:string;resume:string;readLabel:string;chapter:string;readProgress:string;
  foundation:string;foundationBody:string;foundationCta:string;labs:string;labsBody:string;labsCta:string;labsCompletedCta:string;
  chart:string;chartBody:string;chartCta:string;deviceOnly:string;
}> = {
  ru:{
    eyebrow:"ТВОЙ МАРШРУТ / VETO ACADEMY",title:"Учись через решения, а не сигналы.",
    intro:"Вернись к книге, проверь понимание и перенеси метод на график — без обещаний результата.",
    resume:"ПРОДОЛЖИТЬ ЧТЕНИЕ",readLabel:"Открыть главу",chapter:"Глава",
    readProgress:"Пройдено глав",foundation:"FOUNDATION / 09",foundationBody:"Девять последовательных блоков с короткими проверками понимания.",
    foundationCta:"Перейти к урокам",labs:"LABORATORY / 09",labsBody:"Девять практикумов. От размера риска до честного walk-forward.",
    labsCta:"Открыть лаборатории",labsCompletedCta:"Повторить практикумы",chart:"CHART → EXPLAIN",chartBody:"Посмотри рыночные данные и исследуй, почему система может выбрать WAIT.",
    chartCta:"Перейти к графику",deviceOnly:"Прогресс сохраняется только в этом браузере — не в аккаунте и не на сервере.",
  },
  en:{
    eyebrow:"YOUR PATH / VETO ACADEMY",title:"Learn decisions, not signals.",
    intro:"Return to your book, test the reasoning and apply the method on charts. No profit promises.",
    resume:"CONTINUE READING",readLabel:"Open chapter",chapter:"Chapter",
    readProgress:"Chapters finished",foundation:"FOUNDATION / 09",foundationBody:"Nine ordered modules with short checks of understanding.",
    foundationCta:"Open lessons",labs:"LABORATORY / 09",labsBody:"Nine hands-on labs, from position risk to honest walk-forward testing.",
    labsCta:"Explore labs",labsCompletedCta:"Review the labs",chart:"CHART → EXPLAIN",chartBody:"Inspect live-source market data and why a system may choose WAIT.",
    chartCta:"Go to chart",deviceOnly:"Progress is saved only in this browser, not in your account or on a server.",
  },
  hy:{
    eyebrow:"ՔՈ ՈՒՂԻՆ / VETO ACADEMY",title:"Սովորիր որոշումներ, ոչ թե ազդանշաններ։",
    intro:"Վերադարձիր գրքին, ստուգիր գիտելիքներդ և կիրառիր մեթոդը գրաֆիկի վրա՝ առանց եկամտի խոստումների։",
    resume:"ՇԱՐՈՒՆԱԿԵԼ ԸՆԹԵՐՑՈՒՄԸ",readLabel:"Բացել գլուխը",chapter:"Գլուխ",
    readProgress:"Ավարտված գլուխներ",foundation:"FOUNDATION / 09",foundationBody:"Ինը դաս՝ կարճ ստուգիչ հարցերով։",
    foundationCta:"Բացել դասերը",labs:"LABORATORY / 09",labsBody:"Ինը գործնական փորձ՝ ռիսկից մինչև walk-forward ստուգում։",
    labsCta:"Բացել լաբորատորիաները",labsCompletedCta:"Կրկնել լաբորատորիաները",chart:"CHART → EXPLAIN",chartBody:"Դիտիր շուկայական տվյալները և պարզիր, թե ինչու համակարգը կարող է ընտրել WAIT։",
    chartCta:"Դեպի գրաֆիկ",deviceOnly:"Առաջընթացը պահվում է միայն այս բրաուզերում, ոչ սերվերում։",
  },
};

export function AcademyLearningDesk({language,completedLabs}:{language:AcademyLanguage;completedLabs:readonly AcademyLabId[]}){
  const allLabsExplored=completedLabs.length===9;
  const nextLabId=nextUnexploredAcademyLab(completedLabs)??"reality-lab";
  const t=WORDING[language];
  const [state,setState]=useState<LearningState>(INITIAL);
  useEffect(()=>{
    try{
      const store=window.localStorage;
      const id=store.getItem("veto-academy-last-chapter") ?? "00";
      const chapterId=BOOK_CHAPTERS.some(ch=>ch.id===id)?id:"00";
      setState({
        chapterId,chapterPercent:getReaderProgress(store,language,chapterId),
        readCount:getCompletedChapters(store,language).length,
        lessonCount:getFoundationMilestones(store,language).length,
      });
    }catch{setState(INITIAL);}
  },[language]);
  const selectedChapter=BOOK_CHAPTERS.find(ch=>ch.id===state.chapterId) ?? BOOK_CHAPTERS[0]!;
  return <section aria-labelledby="academy-learning-desk-title" className="academy-learning-desk" id="learning-path">
    <header className="academy-learning-desk__intro">
      <div>
        <p className="academy-learning-desk__eyebrow">{t.eyebrow}</p>
        <h2 id="academy-learning-desk-title">{t.title}</h2>
      </div>
      <p>{t.intro}</p>
    </header>
    <div className="academy-learning-desk__grid">
      <article className="academy-learning-desk__feature">
        <div className="academy-learning-desk__top"><BookOpen size={22}/><span>{t.resume}</span></div>
        <p className="academy-learning-desk__chapter"><span>{t.chapter} {selectedChapter.id}</span>{selectedChapter.title[language]}</p>
        <div className="academy-learning-desk__reading-progress"><span>{t.readProgress} {state.readCount}/{BOOK_CHAPTERS.length}</span><span>{state.chapterPercent}%</span></div>
        <div className="academy-learning-desk__track"><div style={{width:state.chapterPercent+"%"}}/></div>
        <a className="academy-learning-desk__cta" href={`/academy/book#chapter-${selectedChapter.id}`}>{t.readLabel}<ArrowUpRight size={16}/></a>
      </article>
      <div className="academy-learning-desk__stack">
        <article className="academy-learning-desk__tile">
          <div className="academy-learning-desk__top"><GraduationCap size={20}/><span>{t.foundation}</span></div>
          <p>{t.foundationBody}</p>
          <div className="academy-learning-desk__tile-bottom"><span>{state.lessonCount}/9</span><Link to="/academy/foundation">{t.foundationCta}<ArrowUpRight size={14}/></Link></div>
        </article>
        <article className="academy-learning-desk__tile">
          <div className="academy-learning-desk__top"><FlaskConical size={20}/><span>{t.labs}</span></div>
          <p>{t.labsBody}</p>
          <div className="academy-learning-desk__tile-bottom">
            <span className="academy-learning-desk__lab-count">{completedLabs.length}/9</span>
            <a href={"#"+nextLabId}>{allLabsExplored?t.labsCompletedCta:t.labsCta}<ArrowUpRight size={14}/></a>
          </div>
          <div className="academy-learning-desk__lab-track" role="progressbar"
            aria-label={language==="ru"?"Изученные лаборатории":language==="hy"?"Ուսումնասիրված լաբորատորիաներ":"Labs explored"}
            aria-valuemin={0} aria-valuemax={9} aria-valuenow={completedLabs.length}>
            <span style={{width:(completedLabs.length/9*100)+"%"}}/>
          </div>
        </article>
      </div>
      <article className="academy-learning-desk__chart">
        <div className="academy-learning-desk__top"><LineChart size={20}/><span>{t.chart}</span></div>
        <div aria-hidden="true" className="academy-learning-desk__chart-lines">
          <svg viewBox="0 0 300 120" role="img" focusable="false">
            <path d="M2 85L28 70L51 81L86 47L109 58L140 43L162 70L190 35L214 46L244 24L275 43L298 29" fill="none" stroke="#a8526a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M0 83H300" stroke="#a8526a" strokeDasharray="5 7" opacity=".32"/>
            <path d="M0 43H300" stroke="#d6bdc4" strokeDasharray="4 9" opacity=".14"/>
          </svg>
        </div>
        <p>{t.chartBody}</p>
        <Link className="academy-learning-desk__cta" to="/veto-charts">{t.chartCta}<ArrowUpRight size={16}/></Link>
      </article>
    </div>
    <p className="academy-learning-desk__footnote">{t.deviceOnly}</p>
  </section>;
}
