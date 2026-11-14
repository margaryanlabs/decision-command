import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import "@/components/academy/academy-mobile-labs.css";
import "@/components/charts/veto-charts-v171-rooms.css";
import { ArrowRight, BookOpen, FlaskConical, GraduationCap, ShieldAlert, ArrowUpRight, Check } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { AcademyRiskLab } from "@/components/academy/risk-lab";
import { AcademyKnowledgeCheck } from "@/components/academy/knowledge-check";
import { AcademyMoneyLab } from "@/components/academy/money-lab";
import { AcademyBondLab } from "@/components/academy/bond-lab";
import { AcademyCryptoLab } from "@/components/academy/crypto-lab";
import { AcademyExecutionLab } from "@/components/academy/execution-lab";
import { AcademyStrategyLab } from "@/components/academy/strategy-lab";
import { AcademyMonteCarloLab } from "@/components/academy/monte-carlo-lab";
import { AcademyBehaviorLab } from "@/components/academy/behavior-lab";
import { AcademyResearchLab } from "@/components/academy/research-lab";
import { AcademyLearningDesk } from "@/components/academy/academy-learning-desk";
import { AcademyLabCheckpoint } from "@/components/academy/academy-lab-checkpoint";
import { ACADEMY_LAB_IDS, getAcademyLabMilestones, saveAcademyLabMilestones, toggleAcademyLabMilestone, type AcademyLabId } from "@/lib/academy-lab-milestones";
import { ACADEMY_LANGUAGES, type AcademyLanguage, useAcademyLanguage } from "@/lib/academy-language";

export const Route = createFileRoute("/academy")({
  head: () => ({ meta: [
    { title: "VETO Academy — Real Trading | Finance Without Illusions" },
    { name: "description", content: "A free, evidence-led introduction to crypto trading, finance and risk. No guaranteed profits, no trading hype." },
  ] }),
  component: Academy,
});

const COPY: Record<AcademyLanguage, {
  kicker:string; headline:string; subtitle:string; intro:string; read:string; study:string; upcoming:string; book:string;
  course:string; lab:string; bookDesc:string; courseDesc:string; labDesc:string; status:string; principle:string; disclaimer:string;
}> = {
  ru: {
    kicker:"VETO / ОБРАЗОВАНИЕ", headline:"ФИНАНСЫ БЕЗ РОЗОВЫХ ОЧКОВ",
    subtitle:"РЫНОК ТЕБЕ НИЧЕГО НЕ ДОЛЖЕН.",
    intro:"Настоящее понимание денег, крипторынков и риска начинается не с сигнала BUY. Оно начинается с вопроса: какие у тебя доказательства?",
    read:"Читать книгу", study:"Как устроена программа", upcoming:"В разработке", book:"КНИГА",
    course:"КУРС", lab:"ЛАБОРАТОРИИ",
    bookDesc:"35 глав и пролог об истории VETO: финансовые рынки, крипто, риски, психология и исследования стратегий. RU / EN / HY. Черновики.",
    courseDesc:"Foundation: девять учебных блоков с главами, лабораториями и мини-проверками. Это бета-программа, не сертификат.",
    labDesc:"Девять лабораторий: финансы, риск, психология и Research Lab с локальной проверкой CSV, walk-forward и стрессом комиссий.",
    status:"Публичный предпросмотр · 35 глав + пролог (черновики)", principle:"Не обещаем прибыль. Учим проверять утверждения.",
    disclaimer:"Образовательный проект. Не инвестиционная рекомендация. Прохождение курса не гарантирует доходность.",
  },
  en: {
    kicker:"VETO / EDUCATION", headline:"FINANCE WITHOUT ILLUSIONS",
    subtitle:"THE MARKET OWES YOU NOTHING.",
    intro:"Understanding money, crypto markets and risk does not begin with a BUY signal. It begins by asking: what is your evidence?",
    read:"Read the book", study:"Explore the learning path", upcoming:"In development", book:"THE BOOK",
    course:"THE COURSE", lab:"THE LABS",
    bookDesc:"35 draft chapters and a founder prologue in three languages: finance, crypto, risk and systematic strategy research.",
    courseDesc:"Foundation beta: nine study units with book chapters, labs and formative checks. Not an accredited qualification.",
    labDesc:"Nine labs: finance, risk, behavior and client-side CSV research with rolling walk-forward and fee stress.",
    status:"Public preview · 35 draft chapters + prologue", principle:"No profit promises. Learn to test the claims.",
    disclaimer:"For education, not personalised investment advice. Completing a course cannot guarantee returns.",
  },
  hy: {
    kicker:"VETO / ԿՐԹՈՒԹՅՈՒՆ", headline:"ՖԻՆԱՆՍՆԵՐ՝ ԱՌԱՆՑ ՊԱՏՐԱՆՔՆԵՐԻ",
    subtitle:"ՇՈՒԿԱՆ ՔԵԶ ՈՉԻՆՉ ՊԱՐՏՔ ՉԷ։",
    intro:"Փողի, կրիպտոշուկաների և ռիսկի ըմբռնումը չի սկսվում BUY ազդանշանից։ Այն սկսվում է հարցից՝ ի՞նչ ապացույցներ ունես։",
    read:"Կարդալ գիրքը", study:"Ծանոթանալ ծրագրին", upcoming:"Մշակման փուլում", book:"ԳԻՐՔ",
    course:"ԴԱՍԸՆԹԱՑ", lab:"ԼԱԲՈՐԱՏՈՐԻԱՆԵՐ",
    bookDesc:"35 սևագիր գլուխ և VETO-ի պատմության նախաբան՝ ֆինանսներ, կրիպտո, ռիսկեր և ռազմավարության հետազոտություն։",
    courseDesc:"Foundation-ի ինը ուսումնական բաժիններն ունեն գրքի գլուխներ, լաբորատորիաներ և ստուգիչ հարցեր։ Սա փորձնական ծրագիր է։",
    labDesc:"Ինը լաբորատորիա՝ ֆինանսներ, ռիսկ, հոգեբանություն և տեղական CSV հետազոտություն։",
    status:"Հանրային նախնական տարբերակ · 35 գլուխ + նախաբան (սևագիր)", principle:"Չենք խոստանում շահույթ։ Սովորեցնում ենք ստուգել պնդումները։",
    disclaimer:"Միայն կրթական նպատակներով։ Անհատական ներդրումային խորհուրդ չէ և եկամուտ չի երաշխավորում։",
  },
};

const LAB_ANCHORS = ACADEMY_LAB_IDS;
const LAB_LABELS:Record<AcademyLanguage,readonly string[]> = {
  ru:["Риск","Деньги","Облигации","Крипто","Стакан","Стратегии","Monte Carlo","Психология","Исследование"],
  en:["Risk","Money","Bonds","Crypto","Execution","Strategy","Monte Carlo","Behavior","Research"],
  hy:["Ռիսկ","Փող","Պարտատոմսեր","Կրիպտո","Կատարում","Ռազմավարություն","Monte Carlo","Վարքագիծ","Հետազոտություն"],
};
export function Academy() {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const { language, changeLanguage } = useAcademyLanguage();
  const [activeMobileLab,setActiveMobileLab]=useState<AcademyLabId>("reality-lab");
  const [completedLabs,setCompletedLabs]=useState<AcademyLabId[]>([]);
  useEffect(()=>{
    try{setCompletedLabs(getAcademyLabMilestones(window.localStorage,language));}
    catch{setCompletedLabs([]);}
  },[language]);
  const toggleLab=(id:AcademyLabId)=>{
    setCompletedLabs(previous=>{
      const updated=toggleAcademyLabMilestone(previous,id);
      try{return saveAcademyLabMilestones(window.localStorage,language,updated);}
      catch{return updated;}
    });
  };
  const nextLab=(id:AcademyLabId):AcademyLabId|null=>{
    const position=LAB_ANCHORS.indexOf(id);
    return LAB_ANCHORS[position+1]??null;
  };
  useEffect(()=>{
    const syncFromHash=()=>{
      const id=window.location.hash.slice(1);
      const match=LAB_ANCHORS.find(anchor=>anchor===id);
      if(match)setActiveMobileLab(match);
    };
    syncFromHash();
    window.addEventListener("hashchange",syncFromHash);
    return()=>window.removeEventListener("hashchange",syncFromHash);
  },[]);
  useEffect(()=>{
    if(typeof window==="undefined"||window.innerWidth>=768)return;
    if(window.location.hash!==("#"+activeMobileLab))return;
    const frame=window.requestAnimationFrame(()=>{
      document.getElementById(activeMobileLab)?.scrollIntoView({behavior:"auto",block:"start"});
    });
    return()=>window.cancelAnimationFrame(frame);
  },[activeMobileLab]);
  const t = COPY[language];
  const standalone = (import.meta.env.VITE_CHARTS_REVIEW === "true" ||
    import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true");
  if (pathname.startsWith("/academy/book") || pathname.startsWith("/academy/foundation") || pathname.startsWith("/academy/professional") || pathname.startsWith("/academy/quantitative") || pathname.startsWith("/academy/discovery") || pathname.startsWith("/academy/evidence") || pathname.startsWith("/academy/falsification")) return <Outlet />;

  return (
    <main className="veto-academy-theme-page min-h-screen min-w-0 overflow-x-clip bg-[#050607] text-[#f3f3f1]">
      <PublicNav />
      <div className="mx-auto w-full max-w-[1450px] min-w-0 px-3 pb-24 pt-5 min-[380px]:px-5 sm:px-8 sm:pt-9">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5 sm:gap-4 sm:pb-6">
          <div className="min-w-0 break-words text-[9px] font-semibold tracking-[.12em] text-[#923347] sm:text-[10px] sm:tracking-[.24em]">{t.kicker} <span className="mx-3 text-white/20">/</span> REAL TRADING</div>
          <div className="flex gap-1 rounded-lg border border-white/10 bg-white/[.025] p-1" role="group" aria-label="Book language">
            {ACADEMY_LANGUAGES.map(item => <button key={item.code} onClick={() => changeLanguage(item.code)} aria-pressed={language===item.code}
              className={`min-h-[44px] rounded-md px-3 py-2 text-[11px] font-semibold transition ${language===item.code?"bg-[#923347] text-[#170604]":"text-white/65 hover:bg-white/10"}`}>{item.code.toUpperCase()}</button>)}
          </div>
        </div>

        <section className="grid min-w-0 items-center gap-9 py-9 sm:gap-12 sm:py-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)] lg:py-24">
          <div className="min-w-0">
            <div className="mb-7 flex items-center gap-3 text-xs text-white/55"><span className="h-px w-10 bg-[#923347]"/>VETO · REAL TRADING <span className="text-[#923347]">/ 001</span></div>
            <h1 className="max-w-[820px] break-words text-[clamp(2.15rem,8.2vw,7.1rem)] font-black leading-[.94] tracking-[-.057em] [overflow-wrap:anywhere] min-[380px]:text-[clamp(2.5rem,8.2vw,7.1rem)]">{t.headline}</h1>
            <p className="mt-7 break-words border-l-2 border-[#923347] pl-4 text-lg font-bold tracking-[-.015em] sm:pl-5 sm:text-3xl">{t.subtitle}</p>
            <p className="mt-7 max-w-[640px] text-sm leading-8 text-white/60 sm:text-base">{t.intro}</p>
            <div className="mt-8 flex flex-col items-stretch gap-3 min-[410px]:flex-row min-[410px]:flex-wrap min-[410px]:items-center">
              <Link to="/academy/book" className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#923347] px-5 py-3 text-center text-sm font-bold text-[#1b0704] hover:bg-[#b74b64]">{t.read}<ArrowRight className="size-4"/></Link>
              <a href="/academy/book#chapter-00" className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#923347]/40 bg-[#923347]/[.09] px-5 py-3 text-center text-sm font-semibold text-white hover:bg-[#923347]/[.17]">
                {language==="ru"?"История VETO":language==="hy"?"VETO-ի պատմությունը":"The VETO story"}<BookOpen className="size-4"/>
              </a>
              <a href="#curriculum" className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-white/5">{t.study}<ArrowUpRight className="size-4"/></a>
            </div>
            <div className="mt-7 text-xs text-white/45">{t.status}</div>
          </div>
          <div className="relative mx-auto w-full max-w-[440px] min-w-0 px-3 py-4 min-[380px]:px-6 sm:max-w-[470px] lg:px-6">
            <div className="absolute inset-x-0 bottom-0 h-36 rounded-full bg-[#923347]/[.075] blur-[75px]" />
            <div className="relative aspect-[.73] overflow-hidden rounded-r-lg border border-white/[.16] bg-[radial-gradient(circle_at_78%_75%,rgba(125,43,72,.22),transparent_45%),linear-gradient(135deg,#191c21,#07080a_55%,#100b0c)] shadow-[-13px_15px_0_#131519,0_45px_120px_rgba(0,0,0,.6)]">
              <div className="absolute inset-y-0 left-0 w-3 border-r border-white/10 bg-gradient-to-r from-black/80 to-white/[.045]" />
              <div className="flex h-full min-w-0 flex-col justify-between px-6 py-9 min-[380px]:px-8 sm:px-10 sm:py-12">
                <div><div className="text-2xl font-black tracking-[.12em] sm:text-3xl">VETO<span className="text-[#923347]">.</span></div><div className="mt-3 text-[9px] font-semibold tracking-[.28em] text-white/40">EDUCATION / VOLUME 01</div></div>
                <div><div className="text-[clamp(2.3rem,9.3vw,5rem)] font-black leading-[.93] tracking-[-.06em]">REAL<br/>TRADING<span className="text-[#923347]">.</span></div><div className="mt-6 h-[3px] w-20 bg-[#923347]"/><div className="mt-5 break-words text-[10px] font-semibold uppercase leading-5 tracking-[.07em] text-white/65 sm:text-[11px] sm:tracking-[.1em]">{t.subtitle}</div></div>
                <div className="flex flex-wrap items-end justify-between gap-2 border-t border-white/15 pt-5 text-[9px] tracking-[.08em] text-white/40"><span>FINANCE / RISK / REALITY</span><span>VETO PRESS</span></div>
              </div>
            </div>
          </div>
        </section>

        <AcademyLearningDesk language={language} completedLabs={completedLabs} />
        <section id="curriculum" className="border-t border-white/10 pt-10">
          <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><h2 className="break-words text-2xl font-semibold tracking-[-.04em] sm:text-3xl">VETO ACADEMY <span className="text-[#923347]">/ {standalone ? "05" : "09"}</span></h2><span className="text-xs text-white/55">{t.principle}</span></div>
          <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Entry number="01" icon={BookOpen} title={t.book} description={t.bookDesc} status={t.status} link={t.read} />
            <Entry number="02" icon={GraduationCap} title={t.course} description={t.courseDesc} status={language==="ru"?"FOUNDATION · БЕТА":language==="hy"?"FOUNDATION · ՓՈՐՁՆԱԿԱՆ":"FOUNDATION · BETA"} link={language==="ru"?"Начать обучение":language==="hy"?"Սկսել ուսուցումը":"Start learning"} target="/academy/foundation"/>
            <Entry number="03" icon={GraduationCap} title={language==="ru"?"PROFESSIONAL":language==="hy"?"ՄԱՍՆԱԳԻՏԱԿԱՆ":"PROFESSIONAL"} description={language==="ru"?"Три интерактивных исследовательских кейса: стакан, фьючерсы и бэктест. Только модельные данные.":language==="hy"?"Երեք ուսումնական դեպք՝ պատվերների գիրք, ֆյուչերսներ և բեքթեստ։ Միայն պայմանական տվյալներ։":"Three interactive case studies: order books, perpetuals and backtests. Synthetic data only."} status="BETA" link={language==="ru"?"Изучить кейсы":language==="hy"?"Բացել դեպքերը":"Open casebook"} target="/academy/professional"/>
            <Entry number="04" icon={FlaskConical} title="QUANTITATIVE" description={language==="ru"?"Протокол Quant Lab 010: прошлая волатильность, хронологическая проверка на новых данных и границы выводов.":language==="hy"?"Quant Lab 010՝ անցյալ տատանողականություն, ժամանակագրական ստուգում և մեթոդի սահմանափակումներ։":"Quant Lab 010: past-only volatility, chronological holdout, descriptive uncertainty and strict limits."} status="RESEARCH BETA" link={language==="ru"?"Открыть Quant Lab":language==="hy"?"Բացել Quant Lab-ը":"Open Quant Lab"} target="/academy/quantitative"/>
            {!standalone && <Entry number="05" icon={FlaskConical} title="DISCOVERY ENGINE" description={language==="ru"?"Discovery Bench 011: три зафиксированные модели, отбор только на train, независимая по времени проверка и публикация отрицательных результатов.":language==="hy"?"Discovery 011՝ երեք նախապես սահմանված մոդել, ընտրություն միայն ուսուցման տվյալներով և անկախ ժամանակային ստուգում։":"Discovery 011: three predefined challengers, train-only selection, chronological holdout and explicit failure outcomes."} status="RESEARCH BETA" link={language==="ru"?"Исследовать гипотезы":language==="hy"?"Ուսումնասիրել վարկածները":"Open Discovery Bench"} target="/academy/discovery"/>}
            {!standalone && <Entry number="06" icon={FlaskConical} title="EVIDENCE REVIEW" description={language==="ru"?"Научная проверка 014: загрузите два файла исследований — математические результаты пересчитываются и ложные утверждения отклоняются. Не подтверждает происхождение данных.":language==="hy"?"Գիտական ստուգում 014՝ երկու ֆայլերի հաշվարկների վերարտադրություն, առանց տվյալների ծագման անկախ հաստատման։":"Evidence Review 014: inspect two research files, reproduce math, reject false claims. Does not authenticate their market origin."} status="RESEARCH BETA" link={language==="ru"?"Проверить доказательства":language==="hy"?"Ստուգել ապացույցները":"Review the evidence"} target="/academy/evidence"/>}
            <Entry number="07" icon={FlaskConical} title={t.lab} description={t.labDesc} status={language==="ru"?"REALITY CHECK · ДОСТУПЕН":language==="hy"?"REALITY CHECK · ՀԱՍԱՆԵԼԻ Է":"REALITY CHECK · AVAILABLE"}/>
            {!standalone && <Entry number="08" icon={FlaskConical} title="FALSIFICATION 023" description={language==="ru"?"Пять контрфактических стресс-тестов на отложенной истории. Выбранная на train модель заморожена. Негативные результаты и разрушение закономерности показываем прямо на графиках. Это НЕ независимая репликация.":language==="hy"?"Հինգ արհեստական սթրես՝ միայն OOS-ի վրա, ուսուցմամբ ընտրված անփոփոխ մոդելով։ Արդյունքները չեն հաստատում իրական շուկայական առավելություն։":"Five synthetic OOS stresses with a frozen train-selected winner. Charts reveal failures and fragility; no independent replication or alpha claims."} status="RESEARCH BETA / SYNTHETIC STRESS" link={language==="ru"?"Атаковать гипотезу":language==="hy"?"Ստուգել վարկածը":"Attack the hypothesis"} target="/academy/falsification"/>}
            {!standalone && <Entry number="09" icon={FlaskConical} title="FORWARD PAPER 014" description={language==="ru"?"Экспериментальные виртуальные счета на новых рыночных данных: пять стратегий, три аналитических графика, история капитала и научные ограничения. Без реальных сделок.":language==="hy"?"Նոր շուկայական տվյալներով վիրտուալ հաշիվներ՝ հինգ ռազմավարություն, երեք գրաֆիկ և հստակ գիտական սահմաններ։":"Prospective virtual accounts with five models, three interactive charts, timestamped results and explicit scientific limitations. No real trades."} status="FORWARD RESEARCH / OPT-IN" link={language==="ru"?"Открыть Forward Paper":language==="hy"?"Բացել Forward Paper":"Open Forward Paper"} target="/forward-paper"/>}
          </div>
        </section>

        <nav aria-label="Academy lab navigation" className="veto-academy-lab-nav sticky top-16 z-20 -mx-3 mt-9 border-y border-white/10 bg-[#090a0c]/95 py-2 shadow-[0_18px_35px_rgba(0,0,0,.3)] backdrop-blur-xl min-[380px]:-mx-5 sm:top-20 sm:-mx-8">
          <div className="flex min-w-0 items-center gap-3 px-3 min-[380px]:px-5 sm:px-8">
            <div className="hidden shrink-0 border-r border-white/15 pr-4 text-[10px] font-bold tracking-[.13em] text-[#bb5a6f] lg:block">LABS / 09</div>
            <div className="flex min-w-0 flex-1 snap-x snap-mandatory gap-2 overflow-x-auto pb-1 touch-pan-x" style={{scrollbarWidth:"thin",scrollbarColor:"#343434 transparent"}}>
              {LAB_ANCHORS.map((id,index)=><a key={id} href={`#${id}`} onClick={()=>setActiveMobileLab(id)} aria-current={activeMobileLab===id?"location":undefined}
                className="inline-flex min-h-11 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-lg border border-white/10 bg-white/[.035] px-3 py-2 text-[11px] font-semibold text-white/70 transition hover:border-[#923347]/60 hover:bg-[#923347]/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#923347]">
                <span className="font-mono text-[#bb5a6f]">{String(index+1).padStart(2,"0")}</span>{LAB_LABELS[language][index]}
                 {completedLabs.includes(id)&&<Check size={13} className="veto-academy-lab-nav__check" aria-label={language==="ru"?"Изучено":language==="hy"?"Ուսումնասիրված":"Explored"}/>} 
              </a>)}
            </div>
          </div>
          <div className="veto-academy-lab-navigation-progress" role="status">
            <span>{language==="ru"?"Мои практикумы":language==="hy"?"Իմ գործնականները":"My practice labs"}</span>
            <strong>{completedLabs.length}/9</strong>
            <span className="veto-academy-lab-navigation-progress__track" aria-hidden="true"><span style={{width:(completedLabs.length/9*100)+"%"}}/></span>
          </div>
        </nav>
        <div role="status" className="veto-academy-mobile-lab-state md:hidden">
          <span>{language==="ru"?"Выбрана лаборатория":language==="hy"?"Ընտրված լաբորատորիա":"Selected lab"}</span>
          <strong>{String(LAB_ANCHORS.indexOf(activeMobileLab)+1).padStart(2,"0")} / 09 · {LAB_LABELS[language][LAB_ANCHORS.indexOf(activeMobileLab)]}</strong>
        </div>
        <div className={activeMobileLab==="reality-lab"?"block":"hidden md:block"}>
          <AcademyRiskLab language={language} />
          <AcademyLabCheckpoint language={language} labId="reality-lab" completed={completedLabs.includes("reality-lab")}
            nextLabId={nextLab("reality-lab")} onToggle={toggleLab} onNavigate={setActiveMobileLab}/>
        </div>
        <div className={activeMobileLab==="money-lab"?"block":"hidden md:block"}>
          <AcademyMoneyLab language={language} />
          <AcademyLabCheckpoint language={language} labId="money-lab" completed={completedLabs.includes("money-lab")}
            nextLabId={nextLab("money-lab")} onToggle={toggleLab} onNavigate={setActiveMobileLab}/>
        </div>
        <div className={activeMobileLab==="bond-lab"?"block":"hidden md:block"}>
          <AcademyBondLab language={language} />
          <AcademyLabCheckpoint language={language} labId="bond-lab" completed={completedLabs.includes("bond-lab")}
            nextLabId={nextLab("bond-lab")} onToggle={toggleLab} onNavigate={setActiveMobileLab}/>
        </div>
        <div className={activeMobileLab==="crypto-lab"?"block":"hidden md:block"}>
          <AcademyCryptoLab language={language} />
          <AcademyLabCheckpoint language={language} labId="crypto-lab" completed={completedLabs.includes("crypto-lab")}
            nextLabId={nextLab("crypto-lab")} onToggle={toggleLab} onNavigate={setActiveMobileLab}/>
        </div>
        <div className={activeMobileLab==="execution-lab"?"block":"hidden md:block"}>
          <AcademyExecutionLab language={language} />
          <AcademyLabCheckpoint language={language} labId="execution-lab" completed={completedLabs.includes("execution-lab")}
            nextLabId={nextLab("execution-lab")} onToggle={toggleLab} onNavigate={setActiveMobileLab}/>
        </div>
        <div className={activeMobileLab==="strategy-lab"?"block":"hidden md:block"}>
          <AcademyStrategyLab language={language} />
          <AcademyLabCheckpoint language={language} labId="strategy-lab" completed={completedLabs.includes("strategy-lab")}
            nextLabId={nextLab("strategy-lab")} onToggle={toggleLab} onNavigate={setActiveMobileLab}/>
        </div>
        <div className={activeMobileLab==="monte-carlo-lab"?"block":"hidden md:block"}>
          <AcademyMonteCarloLab language={language} />
          <AcademyLabCheckpoint language={language} labId="monte-carlo-lab" completed={completedLabs.includes("monte-carlo-lab")}
            nextLabId={nextLab("monte-carlo-lab")} onToggle={toggleLab} onNavigate={setActiveMobileLab}/>
        </div>
        <div className={activeMobileLab==="behavior-lab"?"block":"hidden md:block"}>
          <AcademyBehaviorLab language={language} />
          <AcademyLabCheckpoint language={language} labId="behavior-lab" completed={completedLabs.includes("behavior-lab")}
            nextLabId={nextLab("behavior-lab")} onToggle={toggleLab} onNavigate={setActiveMobileLab}/>
        </div>
        <div className={activeMobileLab==="research-lab"?"block":"hidden md:block"}>
          <AcademyResearchLab language={language} />
          <AcademyLabCheckpoint language={language} labId="research-lab" completed={completedLabs.includes("research-lab")}
            nextLabId={nextLab("research-lab")} onToggle={toggleLab} onNavigate={setActiveMobileLab}/>
        </div>
        <AcademyKnowledgeCheck language={language} />
        <div className="mt-14 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.02] p-5 text-xs leading-6 text-white/55"><ShieldAlert className="mt-0.5 size-5 shrink-0 text-[#923347]"/>{t.disclaimer}</div>
      </div>
    </main>
  );
}

function Entry({number,icon:Icon,title,description,status,link,target}:{number:string;icon:typeof BookOpen;title:string;description:string;status:string;link?:string;target?:"/academy/book"|"/academy/foundation"|"/academy/professional"|"/academy/quantitative"|"/academy/discovery"|"/academy/evidence"|"/academy/falsification"|"/forward-paper"}) {
  return <article className="flex min-h-[240px] min-w-0 flex-col rounded-2xl border border-white/[.09] bg-gradient-to-b from-white/[.045] to-white/[.015] p-5 sm:min-h-[280px] sm:p-7">
    <div className="flex items-center justify-between text-[#923347]"><Icon className="size-6"/><span className="font-mono text-xs">{number}</span></div>
    <h3 className="mt-6 break-words text-2xl font-bold tracking-[-.04em]">{title}</h3>
    <p className="mt-3 flex-1 text-sm leading-7 text-white/55">{description}</p>
    {link?<Link to={target??"/academy/book"} className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#923347]">{link}<ArrowRight className="size-4"/></Link>:<div className="mt-7 text-[10px] uppercase tracking-[.18em] text-white/40">{status}</div>}
  </article>;
}
