import { useState } from "react";
import { ArrowRight, Brain, RotateCcw } from "lucide-react";
import type { AcademyLanguage } from "@/lib/academy-language";

type Question={q:string;options:[string,string,string];correct:0|1|2;why:string};
const QUESTIONS:Record<AcademyLanguage,Question[]>={
  ru:[
    {q:"На депозите $100 хотят получить $1 000 прибыли за месяц. Какая нужна доходность без пополнений?",options:["10%","100%","1 000%"],correct:2,why:"1 000 / 100 × 100% = 1 000%. Это расчёт требуемой доходности, а не правдоподобный план её получения."},
    {q:"Из 100 сделок 60 заработали по $1, а 40 потеряли по $2. Какой итог без комиссий?",options:["+$20","−$20","+$60"],correct:1,why:"60×$1 − 40×$2 = −$20. Win rate 60% не делает систему прибыльной."},
    {q:"Обеспечение $100, плечо x20. Какова условная экспозиция в простой линейной модели?",options:["$120","$2 000","$20 000"],correct:1,why:"100×20 = $2 000 условного объёма. Это не сумма свободного капитала."},
    {q:"Модель угадала 7 из 10 направлений. Что это доказывает?",options:["Есть гарантированный edge","Следующие сделки будут прибыльными","Нужна независимая проверка на большей выборке"],correct:2,why:"Маленькая выборка подвержена случайности. Её недостаточно для вывода об устойчивом преимуществе."},
    {q:"Что означала оценка 73–81% в исследовании BIS 2022 года?",options:["Все трейдеры всегда теряют деньги","В заданной модели многие розничные пользователи вероятно потеряли на первоначальном вложении в Bitcoin","Любая криптостратегия убыточна"],correct:1,why:"Показатель ограничен изученными данными, периодом и предпосылками модели; он не описывает всех трейдеров."},
    {q:"Деньги нужны на аренду жилья. Какой следующий шаг наиболее обоснован?",options:["Плечо x50 ради быстрого заработка","Торговать без стопов","Сохранить обязательные расходы и изучать рынок в симуляции"],correct:2,why:"Необязательный торговый риск не должен угрожать жизненно важным расходам."},
  ],
  en:[
    {q:"An account has $100. Its owner wants $1,000 profit in one month. What return is needed without deposits?",options:["10%","100%","1,000%"],correct:2,why:"$1,000 / $100 × 100% = 1,000%. This is arithmetic, not a credible plan to earn it."},
    {q:"Of 100 trades, 60 gain $1 and 40 lose $2. What is the result before fees?",options:["+$20","−$20","+$60"],correct:1,why:"60×$1 − 40×$2 = −$20. A 60% win rate does not guarantee profitability."},
    {q:"You post $100 margin at 20× leverage. What is the simplified linear notional exposure?",options:["$120","$2,000","$20,000"],correct:1,why:"$100×20 = $2,000 notional exposure, not free cash capital."},
    {q:"A model gets seven out of ten directions right. What can you conclude?",options:["An edge is proven","The next trade must win","Independent testing on a larger sample is needed"],correct:2,why:"A short series can be luck and cannot establish a durable statistical advantage."},
    {q:"What did the BIS 2022 estimate of 73–81% refer to?",options:["All traders always losing","Likely losses on initial Bitcoin investment under a specific retail model","Every crypto strategy being unprofitable"],correct:1,why:"The estimate is conditional on a historical sample and model, not a universal loss rate."},
    {q:"Money is needed to pay rent. Which response best protects financial resilience?",options:["Use 50× leverage","Trade without a risk limit","Preserve essential funds and practise in a simulator"],correct:2,why:"Speculative learning does not require risking essential expenses."},
  ],
  hy:[
    {q:"100 դոլարով մեկ ամսում ցանկանում են 1000 դոլար շահույթ ստանալ։ Ի՞նչ եկամտաբերություն է պահանջվում առանց լրացուցիչ գումարի։",options:["10%","100%","1000%"],correct:2,why:"1000 / 100 × 100% = 1000%։ Սա պահանջվող եկամտաբերության հաշվարկ է, ոչ իրականացման երաշխիք։"},
    {q:"100 գործարքից 60-ը բերել են մեկական դոլար շահույթ, 40-ը՝ երկուական դոլար կորուստ։ Ի՞նչ արդյունք է ստացվում մինչև ծախսերը։",options:["+20 դոլար","−20 դոլար","+60 դոլար"],correct:1,why:"60×1 − 40×2 = −20 դոլար։ Շահող գործարքների 60%-ը բավարար չէ։"},
    {q:"100 դոլար ապահովում և x20 լծակ։ Որքա՞ն է պայմանական դիրքի ծավալը։",options:["120 դոլար","2000 դոլար","20 000 դոլար"],correct:1,why:"100×20 = 2000 դոլար պայմանական ծավալ, ոչ ազատ կապիտալ։"},
    {q:"Մոդելը 10 փորձից 7 անգամ ճիշտ է կանխատեսել ուղղությունը։ Ի՞նչ կարելի է եզրակացնել։",options:["Առավելությունն ապացուցված է","Հաջորդ գործարքը անպայման շահելու է","Պետք է ավելի մեծ և անկախ ստուգում"],correct:2,why:"Կարճ շարքը կարող է լինել պատահականության արդյունք և կայուն առավելություն չի ապացուցում։"},
    {q:"Ի՞նչ էր նշանակում BIS-ի 2022 թվականի 73–81% գնահատականը։",options:["Բոլոր թրեյդերները միշտ կորցնում են","Որոշակի մոդելում Bitcoin-ի սկզբնական ներդրման հավանական կորուստներ","Բոլոր կրիպտոռազմավարությունները վնասաբեր են"],correct:1,why:"Գնահատականը սահմանափակված է տվյալներով, ժամանակահատվածով և մոդելային ենթադրություններով։"},
    {q:"Գումարը նախատեսված է տան վարձի համար։ Ո՞ր քայլն է առավել հիմնավորված։",options:["Օգտագործել x50 լծակ","Առևտուր անել առանց սահմանափակման","Պահպանել անհրաժեշտ գումարը և սովորել սիմուլյատորում"],correct:2,why:"Ուսուցման համար պարտադիր չէ վտանգել հիմնական ծախսերի գումարը։"},
  ],
};
const COPY={
  ru:{eyebrow:"FOUNDATION / ПРОВЕРКА ПОНИМАНИЯ",title:"Проверь себя без риска денег",intro:"Шесть вопросов по первой части книги. Это проверка понимания, а не лицензия на торговлю.",next:"Следующий вопрос",again:"Пройти заново",right:"Верно",wrong:"Разберём ответ",complete:"Результат проверки"},
  en:{eyebrow:"FOUNDATION / KNOWLEDGE CHECK",title:"Test your understanding, not your capital",intro:"Six questions based on Part I. A knowledge check, not a trading qualification.",next:"Next question",again:"Start again",right:"Correct",wrong:"Review the reasoning",complete:"Knowledge check result"},
  hy:{eyebrow:"FOUNDATION / ԳԻՏԵԼԻՔԻ ՍՏՈՒԳՈՒՄ",title:"Ստուգի՛ր գիտելիքդ՝ առանց գումար վտանգելու",intro:"Վեց հարց առաջին մասից։ Գիտելիքի ստուգում է, ոչ առևտրի որակավորում։",next:"Հաջորդ հարցը",again:"Կրկնել",right:"Ճիշտ է",wrong:"Քննարկենք պատասխանը",complete:"Արդյունք"},
};
export function AcademyKnowledgeCheck({language}:{language:AcademyLanguage}) {
  const t=COPY[language];
  const [index,setIndex]=useState(0);
  const [selected,setSelected]=useState<number|null>(null);
  const [score,setScore]=useState(0);
  const questions=QUESTIONS[language];
  const finished=index>=questions.length;
  const q=questions[index];
  const choose=(option:number)=>{
    if(selected!==null || !q)return;
    setSelected(option);
    if(option===q.correct)setScore(x=>x+1);
  };
  const advance=()=>{setSelected(null);setIndex(x=>x+1);};
  const restart=()=>{setSelected(null);setIndex(0);setScore(0);};
  return <section id="knowledge-check" className="mt-16 scroll-mt-32 border-t border-white/10 pt-14">
    <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.18em] text-[#ff553d]"><Brain className="size-4"/>{t.eyebrow}</div>
    <h2 className="mt-4 text-3xl font-bold tracking-[-.045em] sm:text-5xl">{t.title}</h2>
    <p className="mt-4 max-w-2xl text-sm leading-7 text-white/55">{t.intro}</p>
    <div className="mt-8 max-w-[890px] min-w-0 rounded-2xl border border-white/10 bg-white/[.02] p-3 min-[380px]:p-5 sm:p-8">
      {finished?<div className="py-8">
        <div className="text-xs uppercase tracking-wider text-[#ff553d]">{t.complete}</div>
        <div className="mt-4 font-mono text-6xl font-bold">{score}<span className="text-white/35"> / {questions.length}</span></div>
        <button onClick={restart} className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#ff553d] px-5 py-3 text-sm font-bold text-black"><RotateCcw className="size-4"/>{t.again}</button>
      </div>:q?<div>
        <div className="flex items-center justify-between text-[11px] font-bold tracking-widest text-white/40"><span>REALITY CHECK</span><span>{index+1} / {questions.length}</span></div>
        <div className="mt-5 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-[#ff553d] transition-[width]" style={{width:`${(index+(selected!==null?1:0))/questions.length*100}%`}}/></div>
        <h3 className="mt-9 text-xl font-semibold leading-snug sm:text-2xl">{q.q}</h3>
        <div className="mt-7 grid min-w-0 gap-3">{q.options.map((option,i)=>{
          const chosen=selected===i;
          const truth=selected!==null && i===q.correct;
          return <button key={i} type="button" disabled={selected!==null} onClick={()=>choose(i)} aria-pressed={chosen} className={`min-h-[46px] min-w-0 break-words rounded-xl border p-4 text-left text-sm transition ${truth?"border-emerald-500/50 bg-emerald-400/[.08]":chosen?"border-[#ff553d] bg-[#ff553d]/[.09]":"border-white/10 bg-white/[.025] hover:border-white/25"}`}>{String.fromCharCode(65+i)}. {option}</button>;
        })}</div>
        {selected!==null?<div className="mt-7 border-l-2 border-[#ff553d] bg-white/[.03] px-5 py-4">
          <div className="text-sm font-semibold text-[#ff553d]">{selected===q.correct?t.right:t.wrong}</div>
          <p className="mt-2 text-sm leading-7 text-white/70">{q.why}</p>
          <button onClick={advance} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#ff553d] px-5 py-3 text-sm font-semibold text-black">{t.next}<ArrowRight className="size-4"/></button>
        </div>:null}
      </div>:null}
    </div>
  </section>;
}
