import { VetoProductArt } from "@/components/charts/veto-product-art";
/** VETO Charts Membership / standalone consumer product. Paid access is not active. */
import {useEffect,useState} from "react";
import {ArrowRight,Check,ChevronRight,CircleHelp,LockKeyhole,ShieldCheck,Sparkles} from "lucide-react";
import {chartsPriceUsd,type ChartsBillingCycle,type ChartsPlanId} from "@/domain/veto-charts-commerce";
import {availableChartsStorefrontPlans,parseChartsCheckoutAvailability,
 type EnabledChartsCheckoutPlan} from "@/domain/veto-charts-billing-availability";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {useI18n} from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import "./veto-charts-membership.css";
import "./veto-charts-membership-brand.css";
import "./veto-responsive-commerce.css";

type PlanView={id:ChartsPlanId;name:string;description:string;features:string[];status:string};
type Copy={
 heroNote:string;pricingBody:string;monthly:string;yearly:string;annualNote:string;
 perMonth:string;perYear:string;proLabel:string;includes:string;freeCta:string;paidCta:string;paidNote:string;
 plans:PlanView[];
 compareTitle:string;compareNote:string;features:{name:string;access:string[]}[];
 faqKicker:string;faqTitle:string;faq:{q:string;a:string}[];
 disclaimerTitle:string;disclaimer:string;
};
const C:Record<"ru"|"en",Copy>={
 ru:{
  heroNote:"Графики доступны бесплатно",
  pricingBody:"Выбирай от графиков и аналитики до интеллектуальных ботов и HELIX Bot.",
  monthly:"Месяц",yearly:"Год",annualNote:"2 месяца бесплатно",
  perMonth:"/ мес.",perYear:"/ год",proLabel:"ОСНОВНОЙ ПЛАН",
  includes:"ВОЗМОЖНОСТИ",freeCta:"Открыть графики",paidCta:"Открыть Billing",paidNote:"Публичная оплата ещё не открыта",
  plans:[
   {id:"FREE",name:"Free",description:"Первое знакомство с VETO",features:["Открытые графики и рыночные данные","Публичные исследования и Academy","Базовый контекст рынка","Демо-возможности по мере готовности"],status:"ДОСТУПЕН"},
   {id:"PLUS",name:"Plus",description:"Сохраняйте сценарии, обоснование и лимиты риска",features:["Всё из Free","Decision Cards и журнал","Risk Budget и сценарии","Базовые уведомления"],status:"PLUS"},
   {id:"PRO",name:"Pro",description:"Проверяйте стратегии и сравнивайте результаты Paper",features:["Всё из Plus","AI Context и Challenge Engine","Strategy Lab и глубокий анализ","VETO Bot и торговый журнал"],status:"PRO"},
    {id:"HELIX",name:"HELIX Bot",description:"Интеллектуальный торговый бот VETO",features:["HELIX Command Center","Адаптивный анализ рынка","Risk Mandate и управление капиталом","Биржевые подключения и история решений"],status:"PRIVATE"},
  ],
  compareTitle:"Понятно, за что платишь.",
  compareNote:"✓ — базовые возможности; ● — расширенные возможности тарифа. Фактический доступ определяется аккаунтом.",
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
  faqKicker:"BEFORE YOU JOIN",faqTitle:"Без скрытых условий.",
  faq:[
   {q:"Можно ли пользоваться графиками бесплатно?",a:"Да. Публичные графики и доступные открытые материалы остаются бесплатными. Личные возможности могут требовать подтверждённый аккаунт."},
   {q:"Когда откроется оплата?",a:"После проверки отдельного Charts Supabase, платежей, безопасности, почты и правил возврата. Здесь нет действующего платного checkout."},
   {q:"HELIX Bot гарантирует доход?",a:"Нет. Ни одна торговая стратегия не гарантирует прибыль. Риск потери капитала сохраняется."},
   {q:"Будут ли списывать деньги автоматически?",a:"Нет. Счёт оплачивается один раз за выбранный период. Продление можно оформить вручную из кабинета."},
   {q:"Где проверить платёж или запросить возврат?",a:"Статус и номер заказа указаны в кабинете. Правила оплаты и возврата доступны ниже."},
  ],
  disclaimerTitle:"Риски остаются реальными.",
  disclaimer:"VETO Charts — исследовательский инструмент, не инвестиционная рекомендация и не обещание прибыли. Цены и платные возможности являются предварительными и могут измениться до запуска.",
 },
 en:{
  heroNote:"Charts are free to open",
  pricingBody:"Choose from charts and analysis to intelligent bots and HELIX Bot.",
  monthly:"Monthly",yearly:"Annual",annualNote:"Two months free",
  perMonth:"/ month",perYear:"/ year",proLabel:"CORE MEMBERSHIP",
  includes:"WHAT'S INCLUDED",freeCta:"Explore charts",paidCta:"Open Billing",paidNote:"Public checkout is not open yet",
  plans:[
   {id:"FREE",name:"Free",description:"Get to know VETO",features:["Open charts and market data","Public research and Academy","Basic market context","Demo tools as available"],status:"AVAILABLE"},
   {id:"PLUS",name:"Plus",description:"Save scenarios, decision evidence and risk limits",features:["Everything in Free","Decision Cards and journal","Risk Budget and scenarios","Basic alerts"],status:"PLUS"},
   {id:"PRO",name:"Pro",description:"Test strategies and compare Paper results",features:["Everything in Plus","AI Context and Challenge Engine","Strategy Lab and deeper research","VETO Bot and trading journal"],status:"PRO"},
    {id:"HELIX",name:"HELIX Bot",description:"VETO intelligent trading bot",features:["HELIX Command Center","Adaptive market intelligence","Risk Mandate and capital controls","Exchange connections and decision history"],status:"PRIVATE"},
  ],
  compareTitle:"Know what you're paying for.",
  compareNote:"✓ — core features; ● — advanced membership features. Actual access is determined by your account.",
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
  faqKicker:"BEFORE YOU JOIN",faqTitle:"No hidden conditions.",
  faq:[
   {q:"Can I use charts for free?",a:"Yes. Open charts and available public materials stay free. Personal tools can require a verified account."},
   {q:"When can I pay?",a:"Only after independent Charts Supabase, payment, security, email and refund checks. There is no active paid checkout on this page."},
   {q:"Does HELIX Bot guarantee returns?",a:"No trading system guarantees profit. Trading carries risk of capital loss."},
   {q:"Will I be charged automatically?",a:"No. Each invoice covers one selected term. You can renew manually in your account."},
   {q:"Where can I check a payment or request a refund?",a:"Your account shows the order ID and status. See the billing and refund policies below."},
  ],
  disclaimerTitle:"Market risk is real.",
  disclaimer:"VETO Charts is a research tool, not personal investment advice or a profit guarantee. Paid capabilities and prices are provisional and may change before release.",
 }
};
export function VetoChartsMembership(){
 const {locale:preferred}=useI18n();
 const locale:"ru"|"en"=preferred==="ru"?"ru":"en";
 const [cycle,setCycle]=useState<ChartsBillingCycle>("monthly");
 const [accessToken,setAccessToken]=useState<string|null>(null);
 const signedIn=!!accessToken;
 const [availability,setAvailability]=useState<{
   token:string|null;plans:ReadonlyArray<EnabledChartsCheckoutPlan>;cycle:ChartsBillingCycle|null;
 }|null>(null);
 const currentAvailability=availability?.token===accessToken?availability:null;
 const availablePlans=currentAvailability?.plans??[];
 const controlCycle=currentAvailability?.cycle??null;
 useEffect(()=>{
  let active=true;
  void fetch("/api/vc-billing/availability",{cache:"no-store",
   ...(accessToken?{headers:{Authorization:"Bearer "+accessToken}}:{})})
   .then(async r=>r.ok?await r.json() as unknown:null)
    .then(r=>{if(active){
     const plans=parseChartsCheckoutAvailability(r);
     const cycle=plans.length&&r&&typeof r==="object"&&"controlCycle" in r&&
       (r.controlCycle==="monthly"||r.controlCycle==="annual")?r.controlCycle:null;
     setAvailability({token:accessToken,plans,cycle});
    }})
    .catch(()=>{if(active)setAvailability(null);});
  return()=>{active=false;};
 },[accessToken]);
 const existingOnly=import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_ONLY"]==="true"||
   import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_QA"]==="true";
 useEffect(()=>{
  const client=vetoChartsSupabase();if(!client)return;
  let alive=true;
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
   if(alive)setAccessToken(session?.access_token??null);
  });
  return()=>{alive=false;subscription.unsubscribe();};
 },[]);
 const ru=locale==="ru",t=C[locale],accountPath=signedIn?"/account":existingOnly?"/login":"/register";
 // HELIX can be enabled independently; do not call this Charts storefront
 // purchasable or claim PLUS/PRO checkout unless those exact SKUs are ready.
 const chartsCheckoutPlans=availableChartsStorefrontPlans(availablePlans);
 const chartsCheckoutReady=chartsCheckoutPlans.length>0;
 // Copy and purchase buttons must describe the same exact server-advertised SKUs.
 // A HELIX-only launch is not a Charts Plus/Pro storefront launch.
 const pricingDescription=chartsCheckoutReady
  ?(ru
    ?"К оформлению доступны: "+chartsCheckoutPlans.join(", ")+". Остальные уровни можно изучить в кабинете."
    :"Available to purchase: "+chartsCheckoutPlans.join(", ")+". Explore other memberships in your account.")
  :t.pricingBody;
 return <div className="vc-money" lang={locale} data-charts-commerce={chartsCheckoutReady?"live-membership":"premium-preview"}>
  <main>
   <section className="vi-pricing-intro vi-product-masthead">
    <div>
     <span className="vi-eyebrow">VETO INTELLIGENCE / {ru?"ТАРИФЫ":"MEMBERSHIP"}</span>
     <h1>{ru?"Доступ к платформе":"Platform membership"}</h1>
     <p>{ru?"Выберите уровень аналитики VETO или отдельное членство HELIX для интеллектуального торгового бота.":
       "Choose a VETO research plan or a separate HELIX membership for the private intelligent trading bot."}</p>
    </div>
    <VetoProductArt kind="layers"/>
   </section>

   <section className="vc-money-pricing" id="vc-money-plans">
    <div className="vc-money-pricing-title"><div><h2>{ru?"Планы и стоимость":"Plans & pricing"}</h2><p>{pricingDescription}</p></div>
     <div className="vc-money-cycle" role="group" aria-label={ru?"Период":"Billing period"}>
      <button aria-pressed={cycle==="monthly"} onClick={()=>setCycle("monthly")}>{t.monthly}</button>
      <button aria-pressed={cycle==="annual"} onClick={()=>setCycle("annual")}>{t.yearly}<small>{t.annualNote}</small></button>
     </div>
    </div>
    <div className="vc-money-grid">{t.plans.map(plan=>{
     const helix=plan.id==="HELIX";
     const amount=chartsPriceUsd(plan.id,helix?"monthly":cycle),free=plan.id==="FREE",pro=plan.id==="PRO";
     const canCheckout=availablePlans.includes(plan.id as "PLUS"|"PRO"|"HELIX")&&
       (!controlCycle||controlCycle===(helix?"monthly":cycle));
     const checkoutPath="/billing?plan="+plan.id+"&cycle="+(helix?"monthly":cycle);
      const next=canCheckout
       ?signedIn?checkoutPath:accountPath+"?returnTo="+encodeURIComponent(checkoutPath)
       :helix?"/helix-private":signedIn?checkoutPath:"/support?article=plan-availability";
     const monthlyEquivalent=!helix&&cycle==="annual"&&amount!==null&&amount!==0?"$"+(amount/12).toFixed(2)+" "+t.perMonth:"\u00a0";
     return <article key={plan.id} className={"vc-money-plan"+(pro?" vc-money-plan-pro":"")+(helix?" vc-money-plan-helix":"")} data-veto-helix-tier={helix?"true":undefined}>
      <div className="vc-money-plan-top">{helix?<span><Sparkles size={13}/> {ru?"ОТДЕЛЬНАЯ ПОДПИСКА":"SEPARATE MEMBERSHIP"}</span>:pro?<span><Sparkles size={13}/>{t.proLabel}</span>:<span aria-hidden="true"/>}</div>
      <header><small>{plan.id}</small><span>{canCheckout?(ru?"ДОСТУПЕН":"AVAILABLE"):free?plan.status:(ru?"ПРОДАЖИ ЗАКРЫТЫ":"SALES CLOSED")}</span></header>
      <h3 id={helix?"vc-money-helix-title":undefined}>{plan.name}</h3><p>{plan.description}</p>{helix&&<svg className="vc-helix-plan-art" viewBox="0 0 320 74" aria-hidden="true" focusable="false"><path className="vc-helix-wave vc-helix-wave-one" d="M0 37 C40 -7 80 -7 120 37 S200 81 240 37 S280 -7 320 37"/><path className="vc-helix-wave vc-helix-wave-two" d="M0 37 C40 81 80 81 120 37 S200 -7 240 37 S280 81 320 37"/><path className="vc-helix-wave-fine" d="M20 37 H300"/></svg>}
      <div className="vc-money-price"><strong>{"$"+amount}</strong><span>{helix||cycle==="monthly"?t.perMonth:t.perYear}</span></div>
      <div className="vc-money-equivalent">{monthlyEquivalent}</div>
      <div className="vc-money-rule"/><small className="vc-money-includes">{t.includes}</small>
      <ul>{plan.features.map(feature=><li key={feature}><Check size={15}/>{feature}</li>)}</ul>
      <a className="vc-money-plan-button" data-vc-plan-preview={!free&&!canCheckout} href={localizedPublicHref(free?"/veto-charts":next, locale)}>
       {free?t.freeCta:canCheckout?(signedIn?(ru?"Оформить доступ":"Get membership"):(ru?"Войти для оплаты":"Sign in to pay")):helix?(ru?"Открыть HELIX Bot":"Explore HELIX Bot"):signedIn?t.paidCta:(ru?"Узнать о доступности":"Check availability")}
       <ArrowRight size={16}/></a>
      <div className="vc-money-plan-note"><LockKeyhole size={13}/>
       {free?t.heroNote:canCheckout?(ru?"Разовый платёж · без автосписания":"One-time payment · no auto-renewal"):helix?(ru?"Отдельный план · помесячно":"Dedicated monthly plan"):t.paidNote}</div>
     </article>;
    })}</div>
   </section>

   <details className="vc-money-compare vi-pricing-compare">
    <summary>Research · ${chartsPriceUsd("RESEARCH","monthly")}{t.perMonth}<ChevronRight size={16}/></summary>
    <p>{ru?"Расширенный исследовательский тариф. Оформление пока закрыто.":"Advanced market research membership. Checkout is currently closed."}</p>
    <a href={localizedPublicHref("/academy", locale)}>{ru?"Открыть публичные исследования в Academy":"Open public research in Academy"}</a>
   </details>

   <details className="vc-money-compare vi-pricing-compare">
    <summary>{t.compareTitle}<ChevronRight size={16}/></summary>
    <div className="vc-money-table-wrap" role="region" tabIndex={0} aria-label={t.compareTitle}>
     <table><thead><tr><th scope="col">CAPABILITIES</th>{t.plans.map(p=><th scope="col" key={p.id}>{p.name}</th>)}</tr></thead>
      <tbody>{t.features.map(f=><tr key={f.name}><th scope="row">{f.name}</th>
       {f.access.map((v,i)=><td key={i} className={v==="—"?"vc-money-muted":"vc-money-yes"}>{v}</td>)}
      </tr>)}</tbody></table>
    </div><p>{t.compareNote}</p>
   </details>

   <section className="vc-money-faq"><div><span className="vc-money-kicker"><CircleHelp size={15}/>{t.faqKicker}</span><h2>{t.faqTitle}</h2></div>
    <div className="vc-money-faq-questions">{t.faq.map((f,index)=><details key={f.q}><summary>{f.q}<ChevronRight size={17}/></summary><p>{index===1&&chartsCheckoutReady
       ?(ru
         ?"Оплата доступна только для: "+chartsCheckoutPlans.join(", ")+". Платёж разовый за выбранный период, без автосписаний."
         :"Checkout is enabled only for: "+chartsCheckoutPlans.join(", ")+". Payment is one-time for the selected period, with no automatic charge.")
       :f.a}</p></details>)}</div>
   </section>
   <div className="vc-money-disclaimer"><ShieldCheck size={22}/><div><strong>{t.disclaimerTitle}</strong><p>{t.disclaimer}</p></div></div>
  </main>
  <footer className="vc-money-footer">
   <span>VETO INTELLIGENCE</span>
   <small>© MARGARYAN LABS</small>
  </footer>
 </div>;
}
