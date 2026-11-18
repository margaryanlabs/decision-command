/** VETO Charts Membership / standalone consumer product. Paid access is not active. */
import {useEffect,useState} from "react";
import {ArrowRight,ArrowUpRight,BookOpen,Check,ChevronRight,CircleHelp,
 Globe2,LockKeyhole,ShieldCheck,Sparkles,Users,ChartCandlestick,Bot,CreditCard,Wallet} from "lucide-react";
import {chartsPriceUsd,type ChartsBillingCycle,type ChartsPlanId} from "@/domain/veto-charts-commerce";
import {availableChartsStorefrontPlans,parseChartsCheckoutAvailability,
 type EnabledChartsCheckoutPlan} from "@/domain/veto-charts-billing-availability";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {useI18n} from "@/lib/i18n";
import "./veto-charts-membership.css";
import "./veto-charts-membership-brand.css";

type PlanView={id:ChartsPlanId;name:string;description:string;features:string[];status:string};
type Copy={
 nav:string;enter:string;home:string;academy:string;
 kicker:string;heroA:string;heroB:string;heroC:string;heroBody:string;seePlans:string;heroNote:string;
 preview:string;diagramTitle:string;diagramSub:string;diagramNote:string;
 steps:string[];values:{name:string;body:string}[];
 pricingKicker:string;pricingTitle:string;pricingBody:string;monthly:string;yearly:string;annualNote:string;
 perMonth:string;perYear:string;proLabel:string;includes:string;freeCta:string;paidCta:string;paidNote:string;
 plans:PlanView[];
 foundingKicker:string;foundingTitle:string;foundingBody:string;foundingPeriod:string;foundingStatus:string;
 foundingBenefits:string[];foundingCta:string;
 compareKicker:string;compareTitle:string;compareNote:string;features:{name:string;access:string[]}[];
 founderKicker:string;founderQuote:string;founderBody:string;founderName:string;
 faqKicker:string;faqTitle:string;faq:{q:string;a:string}[];
 disclaimerTitle:string;disclaimer:string;
};
const C:Record<"ru"|"en",Copy>={
 ru:{
  nav:"Тарифы",enter:"Войти",home:"Графики",academy:"Академия",
  kicker:"VETO / MEMBERSHIP",
  heroA:"Наблюдай рынок.",heroB:"Принимай решения",heroC:"с доказательствами.",
  heroBody:"Больше, чем терминал с графиками: рыночный контекст, проверка гипотез, риск и управление стратегиями. Начинай бесплатно. Исследуй глубже, когда это действительно необходимо.",
  seePlans:"Сравнить тарифы",heroNote:"Без обещаний доходности · Без обязательной подписки",
  preview:"КОНЦЕПЦИЯ ПРОДУКТА",diagramTitle:"DECISION WORKFLOW",diagramSub:"Сначала факты. Затем решение.",diagramNote:"Схема интерфейса · не живые котировки",
  steps:["Наблюдай","Проверяй","Решай","Действуй","Измеряй"],
  values:[
   {name:"Доказательства вместо шума",body:"Источники, закрытые свечи и данные, известные на момент анализа."},
   {name:"Риск до прогноза",body:"Инвалидация гипотезы и бюджет риска — часть решения."},
   {name:"Результат под проверкой",body:"Журнал решений и аналитика помогают учиться на реальных наблюдениях."},
  ],
  pricingKicker:"MEMBERSHIP / FOUR LEVELS",pricingTitle:"Четыре уровня. Одна система VETO.",
  pricingBody:"Выбирай от графиков и аналитики до интеллектуальных ботов и HELIX Bot.",
  monthly:"Месяц",yearly:"Год",annualNote:"2 месяца бесплатно",
  perMonth:"/ мес.",perYear:"/ год",proLabel:"ОСНОВНОЙ ПЛАН",
  includes:"ВОЗМОЖНОСТИ",freeCta:"Открыть графики",paidCta:"Смотреть возможности",paidNote:"Смотреть возможности",
  plans:[
   {id:"FREE",name:"Free",description:"Первое знакомство с VETO",features:["Открытые графики и рыночные данные","Публичные исследования и Academy","Базовый контекст рынка","Демо-возможности по мере готовности"],status:"ДОСТУПЕН"},
   {id:"PLUS",name:"Plus",description:"Исследования с системой",features:["Всё из Free","Decision Cards и журнал","Risk Budget и сценарии","Базовые уведомления"],status:"ПЛАНИРУЕТСЯ"},
   {id:"PRO",name:"Pro",description:"Полный цикл проверки решений",features:["Всё из Plus","AI Context и Challenge Engine","Strategy Lab и глубокий анализ","VETO Bot и торговый журнал"],status:"ПЛАНИРУЕТСЯ"},
    {id:"HELIX",name:"HELIX Bot",description:"Интеллектуальный торговый бот VETO",features:["HELIX Command Center","Адаптивный анализ рынка","Risk Mandate и управление капиталом","Биржевые подключения и история решений"],status:"PRIVATE"},
  ],
  foundingKicker:"FOUNDING CIRCLE / EARLY MEMBERS",foundingTitle:"Первые 100. Не зрители — соавторы.",
  foundingBody:"Мы готовим специальную программу для первых 100 платящих участников. Предложение Pro по особой цене на первые 12 месяцев, доступ к обратной связи и статус Founding Member. Без вымышленных очередей и пожизненных скидок.",
  foundingPeriod:"/ мес. · первые 12 месяцев",foundingStatus:"Набор ещё не открыт. Места не зарезервированы.",
  foundingBenefits:["Pro по стартовой цене первые 12 месяцев","Значок Founding Member после оплаты","Ранний доступ к проверенным функциям","Обратная связь напрямую команде"],
  foundingCta:"Начать бесплатно",
  compareKicker:"FEATURE TRANSPARENCY",compareTitle:"Понятно, за что платишь.",
  compareNote:"✓ — базовый уровень тарифа; ● — планируемое расширение. Это схема будущего доступа, а не подтверждение запуска каждой функции.",
  features:[
   {name:"Графики и базовые рыночные данные",access:["✓","✓","✓","✓"]},
   {name:"Публичная Academy",access:["✓","✓","✓","✓"]},
   {name:"Источник / свежесть / причины WAIT",access:["✓","✓","✓","✓"]},
   {name:"Базовый риск / стоп / инвалидация",access:["✓","✓","✓","✓"]},
   {name:"Полная Decision Card / сохраняемый Risk Budget",access:["—","●","●","●"]},
   {name:"AI Context / Challenge Engine",access:["—","—","●","●"]},
   {name:"VETO Bots / Strategy Lab",access:["—","—","●","●"]},
   {name:"HELIX Bot / Risk Mandate",access:["—","—","—","●"]},
  ],
  founderKicker:"ЛИЧНО ОТ ОСНОВАТЕЛЯ",
  founderQuote:"Мы не продаём уверенность. Мы создаём инструменты, чтобы её проверять.",
  founderBody:"Я создаю VETO для трейдеров, которым важнее разобраться в рынке, чем получить красивый сигнал. Нам нужны проверяемые решения, честный риск и возможность учиться на результатах. Начни с графиков и скажи нам, чего не хватает.",
  founderName:"Арман Маргарян · Основатель VETO",
  faqKicker:"BEFORE YOU JOIN",faqTitle:"Без скрытых условий.",
  faq:[
   {q:"Можно ли пользоваться графиками бесплатно?",a:"Да. Публичные графики и доступные открытые материалы остаются бесплатными. Личные возможности могут требовать подтверждённый аккаунт."},
   {q:"Когда откроется оплата?",a:"После проверки отдельного Charts Supabase, платежей, безопасности, почты и правил возврата. Здесь нет действующего платного checkout."},
   {q:"Founding Access — это пожизненная скидка?",a:"Нет. Предполагается специальная цена Pro на первые 12 месяцев. Будущие условия продления должны быть показаны до первой оплаты."},
   {q:"HELIX Bot гарантирует доход?",a:"Нет. Ни одна торговая стратегия не гарантирует прибыль. Риск потери капитала сохраняется."},
  ],
  disclaimerTitle:"Риски остаются реальными.",
  disclaimer:"VETO Charts — исследовательский инструмент, не инвестиционная рекомендация и не обещание прибыли. Цены и платные возможности являются предварительными и могут измениться до запуска.",
 },
 en:{
  nav:"Membership",enter:"Sign in",home:"Charts",academy:"Academy",
  kicker:"VETO / MEMBERSHIP",
  heroA:"Observe the market.",heroB:"Make decisions",heroC:"with evidence.",
  heroBody:"More than a charting terminal: market context, hypothesis challenges, risk and trading workflows. Start free. Go deeper when your research demands it.",
  seePlans:"Compare memberships",heroNote:"No promised returns · Free to start",
  preview:"PRODUCT CONCEPT",diagramTitle:"DECISION WORKFLOW",diagramSub:"Facts first. Decisions second.",diagramNote:"Interface illustration · not live market quotes",
  steps:["Observe","Challenge","Decide","Act","Measure"],
  values:[
   {name:"Evidence, not noise",body:"Sources, closed candles and data known at the time of analysis."},
   {name:"Risk before forecasts",body:"Invalidation and a risk budget belong to every decision."},
   {name:"Outcomes under review",body:"Decision history and journals let you learn from observed results."},
  ],
  pricingKicker:"MEMBERSHIP / FOUR LEVELS",pricingTitle:"Four levels. One VETO system.",
  pricingBody:"Choose from charts and analysis to intelligent bots and HELIX Bot.",
  monthly:"Monthly",yearly:"Annual",annualNote:"Two months free",
  perMonth:"/ month",perYear:"/ year",proLabel:"CORE MEMBERSHIP",
  includes:"WHAT'S INCLUDED",freeCta:"Explore charts",paidCta:"Explore features",paidNote:"Explore features",
  plans:[
   {id:"FREE",name:"Free",description:"Get to know VETO",features:["Open charts and market data","Public research and Academy","Basic market context","Demo tools as available"],status:"AVAILABLE"},
   {id:"PLUS",name:"Plus",description:"Research with structure",features:["Everything in Free","Decision Cards and journal","Risk Budget and scenarios","Basic alerts"],status:"PLANNED"},
   {id:"PRO",name:"Pro",description:"The full decision workflow",features:["Everything in Plus","AI Context and Challenge Engine","Strategy Lab and deeper research","VETO Bot and trading journal"],status:"PLANNED"},
    {id:"HELIX",name:"HELIX Bot",description:"VETO intelligent trading bot",features:["HELIX Command Center","Adaptive market intelligence","Risk Mandate and capital controls","Exchange connections and decision history"],status:"PRIVATE"},
  ],
  foundingKicker:"FOUNDING CIRCLE / EARLY MEMBERS",foundingTitle:"The first 100. Not spectators — co-builders.",
  foundingBody:"We are designing an early member program for the first 100 paying members: a special Pro price for the first 12 months, a feedback channel and Founding Member status. No fake waitlists or lifetime discount claims.",
  foundingPeriod:"/ month · first 12 months",foundingStatus:"Enrollment isn't open. No seats are reserved.",
  foundingBenefits:["Introductory Pro pricing for year one","Founding badge after confirmed payment","Early access to verified capabilities","Direct feedback to the product team"],
  foundingCta:"Start free",
  compareKicker:"FEATURE TRANSPARENCY",compareTitle:"Know what you're paying for.",
  compareNote:"✓ — baseline tier scope; ● — proposed expansion. This is a plan design, not proof that every feature has launched.",
  features:[
   {name:"Charts and basic market data",access:["✓","✓","✓","✓"]},
   {name:"Public Academy",access:["✓","✓","✓","✓"]},
   {name:"Source / freshness / WAIT reasons",access:["✓","✓","✓","✓"]},
   {name:"Basic risk / stop / invalidation",access:["✓","✓","✓","✓"]},
   {name:"Full Decision Card / saved Risk Budget",access:["—","●","●","●"]},
   {name:"AI Context / Challenge Engine",access:["—","—","●","●"]},
   {name:"VETO Bots / Strategy Lab",access:["—","—","●","●"]},
   {name:"HELIX Bot / Risk Mandate",access:["—","—","—","●"]},
  ],
  founderKicker:"A NOTE FROM THE FOUNDER",
  founderQuote:"We're not here to sell certainty. We're here to help you test it.",
  founderBody:"I'm building VETO for traders who'd rather understand the market than receive a polished signal. We need explainable decisions, honest risk and a way to learn from outcomes. Start with the charts and tell us what's missing.",
  founderName:"Arman Margaryan · Founder, VETO",
  faqKicker:"BEFORE YOU JOIN",faqTitle:"No hidden conditions.",
  faq:[
   {q:"Can I use charts for free?",a:"Yes. Open charts and available public materials stay free. Personal tools can require a verified account."},
   {q:"When can I pay?",a:"Only after independent Charts Supabase, payment, security, email and refund checks. There is no active paid checkout on this page."},
   {q:"Is Founding Access a lifetime price?",a:"No. The concept offers a Pro launch price for the first 12 months. Renewal terms must be disclosed before payment."},
   {q:"Does HELIX Bot guarantee returns?",a:"No trading system guarantees profit. Trading carries risk of capital loss."},
  ],
  disclaimerTitle:"Market risk is real.",
  disclaimer:"VETO Charts is a research tool, not personal investment advice or a profit guarantee. Paid capabilities and prices are provisional and may change before release.",
 }
};
const STAGES=["OBSERVE","CHALLENGE","DECIDE","EXECUTE","MEASURE"] as const;
export function VetoChartsMembership(){
 const {locale:preferred,setLocale}=useI18n();
 const locale:"ru"|"en"=preferred==="ru"?"ru":"en";
 const [cycle,setCycle]=useState<ChartsBillingCycle>("monthly");
 const [signedIn,setSignedIn]=useState(false);
 const [paymentsReady,setPaymentsReady]=useState(false);
 const [availablePlans,setAvailablePlans]=useState<ReadonlyArray<EnabledChartsCheckoutPlan>>([]);
 useEffect(()=>{
  let active=true;
  void fetch("/api/vc-billing/availability",{cache:"no-store"})
   .then(async r=>r.ok?await r.json() as unknown:null)
    .then(r=>{if(active){
     const allowed=parseChartsCheckoutAvailability(r);
     setAvailablePlans(allowed);
     setPaymentsReady(allowed.length>0);
    }})
    .catch(()=>{if(active){setPaymentsReady(false);setAvailablePlans([]);}});
  return()=>{active=false;};
 },[]);
 const existingOnly=import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_ONLY"]==="true"||
   import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_QA"]==="true";
 useEffect(()=>{
  const client=vetoChartsSupabase();if(!client)return;
  let alive=true;
  void client.auth.getUser().then(({data,error})=>{if(alive)setSignedIn(!!data.user&&!error);})
   .catch(()=>{if(alive)setSignedIn(false);});
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
   if(alive)setSignedIn(!!session?.user);
  });
  return()=>{alive=false;subscription.unsubscribe();};
 },[]);
 const ru=locale==="ru",t=C[locale],accountPath=signedIn?"/account":existingOnly?"/login":"/register";
 // HELIX can be enabled independently; do not call this Charts storefront
 // purchasable or claim PLUS/PRO checkout unless those exact SKUs are ready.
 const chartsCheckoutPlans=availableChartsStorefrontPlans(availablePlans);
 const chartsCheckoutReady=paymentsReady&&chartsCheckoutPlans.length>0;
 // Copy and purchase buttons must describe the same exact server-advertised SKUs.
 // A HELIX-only launch is not a Charts Plus/Pro storefront launch.
 const pricingDescription=chartsCheckoutReady
  ?(ru
    ?"Сейчас к оформлению доступны только: "+chartsCheckoutPlans.join(", ")+". Все остальные планы остаются предварительными. Продление оплачивается вручную."
    :"Available for purchase now: "+chartsCheckoutPlans.join(", ")+". All other tiers remain proposals. Renewals require a new manual payment.")
  :t.pricingBody;
 function switchLocale(){
  const next=ru?"en":"ru";setLocale(next);
  try{window.localStorage.setItem("veto.charts.locale",next);}catch{}
 }
 return <div className="vc-money" lang={locale} data-charts-commerce={chartsCheckoutReady?"live-membership":"premium-preview"}>
  <div className="vc-money-ticker"><span><i aria-hidden="true"/> VETO CHARTS / MARGARYAN LABS</span><span>EXPLAIN <b>·</b> CHALLENGE <b>·</b> DECIDE</span></div>
  <header className="vc-money-nav">
   <a className="vc-money-logo" href="/" aria-label="VETO Charts"><img src="/veto-mark.svg" width={36} height={36} alt=""/><span><strong>VETO</strong><small>CHARTS</small></span></a>
   <nav aria-label={ru?"Навигация VETO Charts":"VETO Charts navigation"}><a href="/veto-charts">{t.home}</a><a href="/eye-lite">Eye Lite</a><a href="/account?view=bots">VETO Bots</a><a href="/account?view=exchange">{ru?"Биржи":"Exchanges"}</a><a href="/academy">{t.academy}</a><a href="/community">{ru?"Сообщество":"Community"}</a><a href="#vc-money-plans">{t.nav}</a></nav>
   <div className="vc-money-nav-actions">
    <button type="button" onClick={switchLocale} className="vc-money-lang" aria-label={ru?"Switch to English":"Переключить на русский"}><Globe2 size={16}/>{locale.toUpperCase()}</button>
    <a className="vc-money-account" href={accountPath}>{signedIn?(ru?"Кабинет":"Account"):t.enter}<ArrowUpRight size={15}/></a>
   </div>
  </header>
  <nav className="vc156-pricing-mobile-nav vc-final-pricing-nav" aria-label={ru?"Основные разделы VETO Charts":"Primary VETO Charts sections"}>
    <a href="/veto-charts"><ChartCandlestick size={17} aria-hidden="true"/>{ru?"Терминал":"Terminal"}</a>
    <a href="/account?view=bots"><Bot size={17} aria-hidden="true"/>Paper Bot</a>
    <a href="/eye-lite"><Globe2 size={17} aria-hidden="true"/>Eye Lite</a><a href="/account?view=exchange"><Wallet size={17} aria-hidden="true"/>{ru?"Биржи":"Exchanges"}</a>
    <a href="#vc-money-plans" aria-current="location"><CreditCard size={17} aria-hidden="true"/>{t.nav}</a>
  </nav>
  <main>
   <section className="vc-money-hero">
    <div className="vc-money-hero-copy">
     <div className="vc-money-kicker"><i aria-hidden="true"/>{t.kicker}</div>
     <div className="vc-money-index">01 / VETO CHARTS</div>
     <h1><span>{t.heroA}</span><em>{t.heroB}</em><span>{t.heroC}</span></h1>
     <p>{t.heroBody}</p>
     <div className="vc-money-hero-actions">
      <a href="/veto-charts" className="vc-money-cta vc-money-cta-primary">{t.freeCta}<ArrowUpRight size={17}/></a>
      <a href="#vc-money-plans" className="vc-money-cta vc-money-cta-ghost">{t.seePlans}<ArrowRight size={17}/></a>
     </div>
     <small className="vc-money-note"><ShieldCheck size={15}/>{t.heroNote}</small>
    </div>
    <div className="vc-money-terminal">
     <div className="vc-money-terminal-top"><span><i aria-hidden="true"/> VETO / RESEARCH SYSTEM</span><small>VIEW 01 / 05</small></div>
     <div className="vc-money-terminal-inside">
      <div className="vc-money-terminal-eyebrow">{t.preview}<span>V / 01</span></div>
      <h2>{t.diagramTitle}</h2><p>{t.diagramSub}</p>
      <svg className="vc-money-chart" viewBox="0 0 520 182" role="img" aria-label={t.diagramNote}>
       <defs><linearGradient id="vc-money-chart-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#976177" stopOpacity=".23"/><stop offset="1" stopColor="#976177" stopOpacity="0"/>
       </linearGradient></defs>
       {[34,75,116,156].map(y=><line key={y} x1="7" x2="513" y1={y} y2={y} stroke="#8b8490" strokeOpacity=".16" strokeDasharray="3 7"/>)}
       <path d="M6 147 C55 143 93 94 131 110 S213 150 264 107 S356 116 405 75 S468 85 515 32 L515 177 L6 177 Z" fill="url(#vc-money-chart-fill)"/>
       <path d="M6 147 C55 143 93 94 131 110 S213 150 264 107 S356 116 405 75 S468 85 515 32" fill="none" stroke="#bd849d" strokeWidth="2.4" strokeLinecap="round"/>
       <circle cx="405" cy="75" r="6" stroke="#dbb0c3" strokeWidth="2" fill="#34202b"/>
       <circle cx="515" cy="32" r="5" fill="#c99bb0"/>
       <text x="8" y="16" fill="#8c8791" fontSize="10" letterSpacing="2">ILLUSTRATION / NOT LIVE QUOTES</text>
      </svg>
      <div className="vc-money-flow">{STAGES.map((stage,i)=><div key={stage}><small>0{i+1}</small><strong>{t.steps[i]}</strong><span>{stage}</span></div>)}</div>
     </div>
     <div className="vc-money-terminal-bottom"><LockKeyhole size={14}/>{t.diagramNote}</div>
    </div>
   </section>

   <section className="vc-money-values" aria-label={ru?"Принципы продукта":"Product principles"}>
    {t.values.map((item,i)=><article key={item.name}><small>0{i+1} / PRINCIPLE</small><h2>{item.name}</h2><p>{item.body}</p></article>)}
   </section>

   <section className="vc-money-pricing" id="vc-money-plans">
    <div className="vc-money-pricing-title"><div><span className="vc-money-kicker">{t.pricingKicker}</span><h2>{t.pricingTitle}</h2><p>{pricingDescription}</p></div>
     <div className="vc-money-cycle" role="group" aria-label={ru?"Период":"Billing period"}>
      <button aria-pressed={cycle==="monthly"} onClick={()=>setCycle("monthly")}>{t.monthly}</button>
      <button aria-pressed={cycle==="annual"} onClick={()=>setCycle("annual")}>{t.yearly}<small>{t.annualNote}</small></button>
     </div>
    </div>
    <div className="vc-money-grid">{t.plans.map((plan,i)=>{
     const helix=plan.id==="HELIX";
     const amount=chartsPriceUsd(plan.id,helix?"monthly":cycle),free=plan.id==="FREE",pro=plan.id==="PRO";
     const canCheckout=paymentsReady&&availablePlans.includes(plan.id as "PLUS"|"PRO"|"HELIX");
     const checkoutPath="/billing?plan="+plan.id+"&cycle="+(helix?"monthly":cycle);
      const next=canCheckout
       ?signedIn?checkoutPath:accountPath+"?returnTo="+encodeURIComponent(checkoutPath)
       :helix?"/account?view=bots":accountPath;
     const monthlyEquivalent=!helix&&cycle==="annual"&&amount!==null&&amount!==0?"$"+(amount/12).toFixed(2)+" "+t.perMonth:"\u00a0";
     return <article key={plan.id} className={"vc-money-plan"+(pro?" vc-money-plan-pro":"")+(helix?" vc-money-plan-helix":"")} data-veto-helix-tier={helix?"true":undefined}>
      <div className="vc-money-plan-top">{helix?<span><Sparkles size={13}/> VETO / PRIVATE</span>:pro?<span><Sparkles size={13}/>{t.proLabel}</span>:<span aria-hidden="true"/>}</div>
      <header><small>/ 0{i+1}</small><span>{canCheckout?(ru?"ДОСТУПЕН":"AVAILABLE"):plan.status}</span></header>
      <h3 id={helix?"vc-money-helix-title":undefined}>{plan.name}</h3><p>{plan.description}</p>{helix&&<svg className="vc-helix-plan-art" viewBox="0 0 320 74" aria-hidden="true" focusable="false"><path className="vc-helix-wave vc-helix-wave-one" d="M0 37 C40 -7 80 -7 120 37 S200 81 240 37 S280 -7 320 37"/><path className="vc-helix-wave vc-helix-wave-two" d="M0 37 C40 81 80 81 120 37 S200 -7 240 37 S280 81 320 37"/><path className="vc-helix-wave-fine" d="M20 37 H300"/></svg>}
      <div className="vc-money-price"><strong>{"$"+amount}</strong><span>{helix||cycle==="monthly"?t.perMonth:t.perYear}</span></div>
      <div className="vc-money-equivalent">{monthlyEquivalent}</div>
      <div className="vc-money-rule"/><small className="vc-money-includes">{t.includes}</small>
      <ul>{plan.features.map(feature=><li key={feature}><Check size={15}/>{feature}</li>)}</ul>
      <a className="vc-money-plan-button" href={free?"/veto-charts":next}>
       {free?t.freeCta:canCheckout?(signedIn?(ru?"Оформить доступ":"Get membership"):(ru?"Войти для оплаты":"Sign in to pay")):helix?(ru?"Открыть HELIX Bot":"Explore HELIX Bot"):t.paidCta}
       <ArrowRight size={16}/></a>
      <div className="vc-money-plan-note"><LockKeyhole size={13}/>
       {free?t.heroNote:canCheckout?(ru?"Разовый платёж · без автосписания":"One-time payment · no auto-renewal"):helix?(ru?"Отдельный план · помесячно":"Dedicated monthly plan"):t.paidNote}</div>
     </article>;
    })}</div>
   </section>

   <section className="vc-money-founding" aria-labelledby="vc-money-founding-title">
    <div className="vc-money-founding-art" aria-hidden="true"><span>F O U N D I N G</span><strong>100</strong><small>VETO / CIRCLE</small></div>
    <div className="vc-money-founding-copy"><span className="vc-money-kicker"><Users size={15}/>{t.foundingKicker}</span>
     <h2 id="vc-money-founding-title">{t.foundingTitle}</h2><p>{t.foundingBody}</p>
     <div className="vc-money-founding-price"><strong>$29</strong><span>{t.foundingPeriod}</span></div>
     <ul>{t.foundingBenefits.map(x=><li key={x}><Check size={14}/>{x}</li>)}</ul>
     <div className="vc-money-founding-action"><a href={accountPath} className="vc-money-cta vc-money-cta-primary">{t.foundingCta}<ArrowUpRight size={16}/></a><small><LockKeyhole size={13}/>{t.foundingStatus}</small></div>
    </div>
   </section>

   <section className="vc-money-compare">
    <span className="vc-money-kicker">{t.compareKicker}</span><h2>{t.compareTitle}</h2>
    <div className="vc-money-table-wrap" role="region" tabIndex={0} aria-label={t.compareTitle}>
     <table><thead><tr><th scope="col">CAPABILITIES</th>{t.plans.map(p=><th scope="col" key={p.id}>{p.name}</th>)}</tr></thead>
      <tbody>{t.features.map(f=><tr key={f.name}><th scope="row">{f.name}</th>
       {f.access.map((v,i)=><td key={i} className={v==="—"?"vc-money-muted":"vc-money-yes"}>{v}</td>)}
      </tr>)}</tbody></table>
    </div><p>{t.compareNote}</p>
   </section>

   <section className="vc-money-founder">
    <div className="vc-money-founder-mark" aria-hidden="true"><strong>AM</strong><span>VETO / FOUNDER</span></div>
    <div><span className="vc-money-kicker">{t.founderKicker}</span><h2>“{t.founderQuote}”</h2>
     <p>{t.founderBody}</p><strong className="vc-money-founder-name">{t.founderName}</strong>
    </div>
   </section>
   <section className="vc-money-faq"><div><span className="vc-money-kicker"><CircleHelp size={15}/>{t.faqKicker}</span><h2>{t.faqTitle}</h2></div>
    <div className="vc-money-faq-questions">{t.faq.map((f,index)=><details key={f.q}><summary>{f.q}<ChevronRight size={17}/></summary><p>{index===1&&chartsCheckoutReady
       ?(ru
         ?"Оплата доступна только для: "+chartsCheckoutPlans.join(", ")+". Платёж разовый за выбранный период, без автосписаний."
         :"Checkout is enabled only for: "+chartsCheckoutPlans.join(", ")+". Payment is one-time for the selected period, with no automatic charge.")
       :f.a}</p></details>)}</div>
   </section>
   <div className="vc-money-disclaimer"><ShieldCheck size={22}/><div><strong>{t.disclaimerTitle}</strong><p>{t.disclaimer}</p></div></div>
  </main>
  <footer className="vc-money-footer"><a className="vc-money-logo" href="/"><img src="/veto-mark.svg" width={33} height={33} alt=""/><span><strong>VETO</strong><small>CHARTS</small></span></a>
   <div><a href="/veto-charts">{t.home}<ArrowUpRight size={13}/></a><a href="/academy">{t.academy}<BookOpen size={13}/></a><a href={accountPath}>{t.enter}<ArrowRight size={13}/></a></div>
   <small>MARGARYAN LABS · EXPLAIN / CHALLENGE / DECIDE / PAPER / MEASURE</small>
  </footer>
 </div>;
}
