import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { ArrowRight, BookOpen, FlaskConical, GraduationCap, ShieldAlert, ArrowUpRight } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { AcademyRiskLab } from "@/components/academy/risk-lab";
import { AcademyKnowledgeCheck } from "@/components/academy/knowledge-check";
import { AcademyMoneyLab } from "@/components/academy/money-lab";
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
    read:"Читать девять глав", study:"Как устроена программа", upcoming:"В разработке", book:"КНИГА",
    course:"КУРС", lab:"ЛАБОРАТОРИИ",
    bookDesc:"Девять глав: финансовые иллюзии, устройство денег, банковские депозиты, инфляция и ставки. Три языка, редакционные черновики.",
    courseDesc:"Первая проверка знаний Foundation уже доступна. Полный курс Professional и Quantitative ещё создаётся.",
    labDesc:"Две работающие лаборатории: расчёт рисков и изменения банковских балансов. Учебные симуляции без торговых операций.",
    status:"Публичный предпросмотр · девять глав (черновики)", principle:"Не обещаем прибыль. Учим проверять утверждения.",
    disclaimer:"Образовательный проект. Не инвестиционная рекомендация. Прохождение курса не гарантирует доходность.",
  },
  en: {
    kicker:"VETO / EDUCATION", headline:"FINANCE WITHOUT ILLUSIONS",
    subtitle:"THE MARKET OWES YOU NOTHING.",
    intro:"Understanding money, crypto markets and risk does not begin with a BUY signal. It begins by asking: what is your evidence?",
    read:"Read nine chapters", study:"Explore the learning path", upcoming:"In development", book:"THE BOOK",
    course:"THE COURSE", lab:"THE LABS",
    bookDesc:"Nine free draft chapters: financial illusions, money, bank deposits, inflation and rates. Three languages, editorial review ongoing.",
    courseDesc:"The first Foundation knowledge check is live. Full Professional and Quantitative courses are still in development.",
    labDesc:"Two working labs: trade-risk arithmetic and bank balance sheets. Education only, without real trading.",
    status:"Public preview · nine chapter drafts", principle:"No profit promises. Learn to test the claims.",
    disclaimer:"For education, not personalised investment advice. Completing a course cannot guarantee returns.",
  },
  hy: {
    kicker:"VETO / ԿՐԹՈՒԹՅՈՒՆ", headline:"ՖԻՆԱՆՍՆԵՐ՝ ԱՌԱՆՑ ՊԱՏՐԱՆՔՆԵՐԻ",
    subtitle:"ՇՈՒԿԱՆ ՔԵԶ ՈՉԻՆՉ ՊԱՐՏՔ ՉԷ։",
    intro:"Փողի, կրիպտոշուկաների և ռիսկի ըմբռնումը չի սկսվում BUY ազդանշանից։ Այն սկսվում է հարցից՝ ի՞նչ ապացույցներ ունես։",
    read:"Կարդալ ինը գլուխները", study:"Ծանոթանալ ծրագրին", upcoming:"Մշակման փուլում", book:"ԳԻՐՔ",
    course:"ԴԱՍԸՆԹԱՑ", lab:"ԼԱԲՈՐԱՏՈՐԻԱՆԵՐ",
    bookDesc:"Ինը գլուխ՝ ֆինանսական պատրանքների, փողի, բանկային ավանդների և գնաճի մասին։ Երեք լեզվով, խմբագրական սևագրեր։",
    courseDesc:"Foundation-ի առաջին գիտելիքի ստուգումն արդեն հասանելի է։ Մնացած դասընթացները դեռ պատրաստվում են։",
    labDesc:"Երկու ուսումնական գործիք՝ առևտրի ռիսկի հաշվիչ և բանկային հաշվեկշռի փոփոխությունների մոդել։",
    status:"Հանրային նախնական տարբերակ · ինը գլուխ (սևագիր)", principle:"Չենք խոստանում շահույթ։ Սովորեցնում ենք ստուգել պնդումները։",
    disclaimer:"Միայն կրթական նպատակներով։ Անհատական ներդրումային խորհուրդ չէ և եկամուտ չի երաշխավորում։",
  },
};

function Academy() {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const { language, changeLanguage } = useAcademyLanguage();
  const t = COPY[language];
  if (pathname.startsWith("/academy/book")) return <Outlet />;

  return (
    <main className="min-h-screen bg-[#050607] text-[#f3f3f1]">
      <PublicNav />
      <div className="mx-auto max-w-[1450px] px-5 pb-24 pt-9 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="text-[10px] font-semibold tracking-[.28em] text-[#ff553d]">{t.kicker} <span className="mx-3 text-white/20">/</span> REAL TRADING</div>
          <div className="flex gap-1 rounded-lg border border-white/10 bg-white/[.025] p-1" role="group" aria-label="Book language">
            {ACADEMY_LANGUAGES.map(item => <button key={item.code} onClick={() => changeLanguage(item.code)} aria-pressed={language===item.code}
              className={`rounded-md px-3 py-2 text-[11px] font-semibold transition ${language===item.code?"bg-[#ff553d] text-[#170604]":"text-white/65 hover:bg-white/10"}`}>{item.code.toUpperCase()}</button>)}
          </div>
        </div>

        <section className="grid items-center gap-14 py-14 lg:grid-cols-[1.1fr_.9fr] lg:py-24">
          <div>
            <div className="mb-7 flex items-center gap-3 text-xs text-white/55"><span className="h-px w-10 bg-[#ff553d]"/>VETO · REAL TRADING <span className="text-[#ff553d]">/ 001</span></div>
            <h1 className="max-w-[820px] text-[clamp(3.15rem,7.6vw,8rem)] font-black leading-[.89] tracking-[-.065em]">{t.headline}</h1>
            <p className="mt-8 border-l-2 border-[#ff553d] pl-5 text-xl font-bold tracking-[-.015em] sm:text-3xl">{t.subtitle}</p>
            <p className="mt-7 max-w-[640px] text-sm leading-8 text-white/60 sm:text-base">{t.intro}</p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to="/academy/book" className="inline-flex items-center gap-2 rounded-xl bg-[#ff553d] px-6 py-4 text-sm font-bold text-[#1b0704] hover:bg-[#ff7764]">{t.read}<ArrowRight className="size-4"/></Link>
              <a href="#curriculum" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-6 py-4 text-sm font-semibold text-white hover:bg-white/5">{t.study}<ArrowUpRight className="size-4"/></a>
            </div>
            <div className="mt-7 text-xs text-white/45">{t.status}</div>
          </div>
          <div className="relative mx-auto w-full max-w-[470px] px-7 py-5">
            <div className="absolute inset-x-0 bottom-0 h-36 rounded-full bg-[#ff553d]/[.075] blur-[75px]" />
            <div className="relative aspect-[.73] overflow-hidden rounded-r-lg border border-white/[.16] bg-[radial-gradient(circle_at_78%_75%,rgba(255,85,61,.21),transparent_45%),linear-gradient(135deg,#191c21,#07080a_55%,#100b0c)] shadow-[-13px_15px_0_#131519,0_45px_120px_rgba(0,0,0,.6)]">
              <div className="absolute inset-y-0 left-0 w-3 border-r border-white/10 bg-gradient-to-r from-black/80 to-white/[.045]" />
              <div className="flex h-full flex-col justify-between px-10 py-12 sm:px-12">
                <div><div className="text-3xl font-black tracking-[.16em]">VETO<span className="text-[#ff553d]">.</span></div><div className="mt-3 text-[9px] font-semibold tracking-[.28em] text-white/40">EDUCATION / VOLUME 01</div></div>
                <div><div className="text-[clamp(2.8rem,6vw,5.3rem)] font-black leading-[.93] tracking-[-.065em]">REAL<br/>TRADING<span className="text-[#ff553d]">.</span></div><div className="mt-6 h-[3px] w-20 bg-[#ff553d]"/><div className="mt-6 text-[11px] uppercase tracking-[.15em] text-white/65">{t.subtitle}</div></div>
                <div className="flex items-end justify-between border-t border-white/15 pt-5 text-[9px] tracking-[.2em] text-white/40"><span>FINANCE / RISK / REALITY</span><span>VETO PRESS</span></div>
              </div>
            </div>
          </div>
        </section>

        <section id="curriculum" className="border-t border-white/10 pt-10">
          <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><h2 className="text-3xl font-semibold tracking-[-.04em]">VETO ACADEMY <span className="text-[#ff553d]">/ 03</span></h2><span className="text-xs text-white/55">{t.principle}</span></div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Entry number="01" icon={BookOpen} title={t.book} description={t.bookDesc} status={t.status} link={t.read} />
            <Entry number="02" icon={GraduationCap} title={t.course} description={t.courseDesc} status={language==="ru"?"FOUNDATION · ДОСТУПЕН":language==="hy"?"FOUNDATION · ՀԱՍԱՆԵԼԻ Է":"FOUNDATION · AVAILABLE"}/>
            <Entry number="03" icon={FlaskConical} title={t.lab} description={t.labDesc} status={language==="ru"?"REALITY CHECK · ДОСТУПЕН":language==="hy"?"REALITY CHECK · ՀԱՍԱՆԵԼԻ Է":"REALITY CHECK · AVAILABLE"}/>
          </div>
        </section>

        <AcademyRiskLab language={language} />
        <AcademyMoneyLab language={language} />
        <AcademyKnowledgeCheck language={language} />
        <div className="mt-14 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.02] p-5 text-xs leading-6 text-white/55"><ShieldAlert className="mt-0.5 size-5 shrink-0 text-[#ff553d]"/>{t.disclaimer}</div>
      </div>
    </main>
  );
}

function Entry({number,icon:Icon,title,description,status,link}:{number:string;icon:typeof BookOpen;title:string;description:string;status:string;link?:string}) {
  return <article className="flex min-h-[280px] flex-col rounded-2xl border border-white/[.09] bg-gradient-to-b from-white/[.045] to-white/[.015] p-7">
    <div className="flex items-center justify-between text-[#ff553d]"><Icon className="size-6"/><span className="font-mono text-xs">{number}</span></div>
    <h3 className="mt-7 text-2xl font-bold tracking-[-.04em]">{title}</h3>
    <p className="mt-3 flex-1 text-sm leading-7 text-white/55">{description}</p>
    {link?<Link to="/academy/book" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-[#ff553d]">{link}<ArrowRight className="size-4"/></Link>:<div className="mt-7 text-[10px] uppercase tracking-[.18em] text-white/40">{status}</div>}
  </article>;
}
