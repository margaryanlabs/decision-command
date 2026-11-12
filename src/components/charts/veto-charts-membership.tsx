import {useState} from "react";
import {ArrowRight,Check,ShieldCheck,Sparkles,Users} from "lucide-react";
import {CHARTS_COMMERCE,CHARTS_PLANS,chartsPriceUsd,type ChartsPlanId,type ChartsBillingCycle}
  from "@/domain/veto-charts-commerce";
import "./veto-charts-membership.css";

const content={
 ru:{
   eyebrow:"VETO / MEMBERSHIP",headline:"Инструменты для ясных решений.",subhead:"Начинайте бесплатно. Переходите к более глубокому анализу, когда он действительно нужен.",
   month:"Месяц",annual:"Год · два месяца бесплатно",perMonth:"/ мес.",perYear:"/ год",
   free:"Начать бесплатно",soon:"В разработке",open:"Доступно сейчас",planned:"Планируемый тариф",
   foot:"Предварительная витрина. Платные тарифы пока не продаются; цена, функции и доступность могут измениться до запуска.",
   founding:"FOUNDING CIRCLE",foundingHeadline:"Первые 100 помогают формировать VETO.",
   foundingText:"Предварительная программа для первых платящих участников: ранняя обратная связь, значок основателя и Pro по специальной цене на первые 12 месяцев. Места пока не продаются.",
   foundingCap:"Планируется до 100 участников",foundingPrice:"$29 / мес. · первые 12 месяцев",
   value:"Что получает участник",safety:"Никаких обещаний прибыли. Ни одна функция не списывает средства или не открывает Pro без подтверждённого платежа.",
   goChart:"Исследовать графики",goAcademy:"Открыть Академию",
   plans:[
    {id:"FREE",title:"Free",subtitle:"Исследуйте рынок",details:["Публичные графики и рыночные данные","Открытые материалы Academy и Community","Демонстрационные возможности Paper Bot"]},
    {id:"PLUS",title:"Plus",subtitle:"Решения с контекстом",details:["Decision Cards и журнал","Risk Budget и разбор сценариев","Базовые персональные уведомления"]},
    {id:"PRO",title:"Pro",subtitle:"Глубокий анализ и практика",details:["Возможности Plus","Расширенный AI-контекст и Challenge Engine","Strategy Lab и Paper Bot с серверной проверкой"]},
    {id:"RESEARCH",title:"Research",subtitle:"Для опытных исследователей",details:["Расширенная аналитика и лимиты","Глубокие исследования и доказательства","API после отдельного релиза"]},
   ] satisfies Array<{id:ChartsPlanId;title:string;subtitle:string;details:string[]}>,
 },
 en:{
   eyebrow:"VETO / MEMBERSHIP",headline:"Better tools for clearer decisions.",subhead:"Start free. Move into deeper analysis only when you need it.",
   month:"Monthly",annual:"Annual · two months free",perMonth:"/ mo",perYear:"/ yr",
   free:"Explore for free",soon:"Coming later",open:"Available now",planned:"Planned tier",
   foot:"Pricing preview only. Paid Charts plans are not on sale. Prices, features and availability may change before launch.",
   founding:"FOUNDING CIRCLE",foundingHeadline:"The first 100 help shape VETO.",
   foundingText:"A proposed early-member program: feedback access, founding badge and an introductory Pro price for the first 12 months. Enrollment has not opened.",
   foundingCap:"Up to 100 places planned",foundingPrice:"$29 / mo · first 12 months",
   value:"Member benefits",safety:"No promised returns. No payments or Pro access are enabled without verified server-side confirmation.",
   goChart:"Explore charts",goAcademy:"Visit Academy",
   plans:[
    {id:"FREE",title:"Free",subtitle:"Explore the market",details:["Public charts and market data","Open Academy and Community content","Paper Bot demonstration features"]},
    {id:"PLUS",title:"Plus",subtitle:"Decisions in context",details:["Decision Cards and journal","Risk Budget and scenarios","Basic personal alerts"]},
    {id:"PRO",title:"Pro",subtitle:"Deep research and practice",details:["Everything in Plus","Deeper AI context and Challenge Engine","Strategy Lab and server-verified Paper Bot"]},
    {id:"RESEARCH",title:"Research",subtitle:"For advanced researchers",details:["Extended research and limits","Deeper research evidence","API in a separate future release"]},
   ] satisfies Array<{id:ChartsPlanId;title:string;subtitle:string;details:string[]}>,
 }
} as const;

export function VetoChartsMembership(){
  const [ru,setRu]=useState(()=>typeof navigator==="undefined" || navigator.language.toLowerCase().startsWith("ru"));
  const [cycle,setCycle]=useState<ChartsBillingCycle>("monthly");
  const t=ru?content.ru:content.en;
  return <main className="vc-money" data-charts-commerce="preview">
    <header className="vc-money-nav">
      <a href="/" className="vc-money-logo"><img src="/veto-mark.svg" width="34" height="34" alt=""/><strong>VETO <span>CHARTS</span></strong></a>
      <div><button type="button" onClick={()=>setRu(v=>!v)} aria-label={ru?"Switch to English":"Переключить на русский"}>{ru?"RU / EN":"EN / RU"}</button><a href="/veto-charts">{t.goChart}<ArrowRight size={15}/></a></div>
    </header>
    <section className="vc-money-hero">
      <span className="vc-money-eyebrow"><span className="vc-money-pulse"/> {t.eyebrow}</span>
      <h1>{t.headline}</h1>
      <p>{t.subhead}</p>
      <div className="vc-money-period" role="group" aria-label={ru?"Срок оплаты":"Billing period"}>
        <button type="button" aria-pressed={cycle==="monthly"} onClick={()=>setCycle("monthly")}>{t.month}</button>
        <button type="button" aria-pressed={cycle==="annual"} onClick={()=>setCycle("annual")}>{t.annual}</button>
      </div>
    </section>
    <section className="vc-money-grid" aria-label={t.eyebrow}>
      {t.plans.map(plan=>{
        const live=CHARTS_PLANS[plan.id].available;
        const price=chartsPriceUsd(plan.id,cycle);
        return <article key={plan.id} className={"vc-money-plan "+(plan.id==="PRO"?"vc-money-plan-pro":"")}>
          <div className="vc-money-plan-heading"><span>{plan.title.toUpperCase()}</span>{plan.id==="PRO"?<Sparkles size={18} aria-hidden="true"/>:null}</div>
          <p className="vc-money-plan-subtitle">{plan.subtitle}</p>
          <div className="vc-money-price">{price===null?"—":`$${price}`} <small>{cycle==="monthly"?t.perMonth:t.perYear}</small></div>
          <span className={"vc-money-status "+(live?"vc-money-status-open":"")}>{live?t.open:t.planned}</span>
          <div className="vc-money-plan-line"/>
          <span className="vc-money-benefits">{t.value}</span>
          <ul>{plan.details.map(item=><li key={item}><Check size={15} aria-hidden="true"/><span>{item}</span></li>)}</ul>
          {plan.id==="FREE"?<a className="vc-money-action" href="/veto-charts">{t.free}<ArrowRight size={15}/></a>:
            <button className="vc-money-action" type="button" disabled aria-disabled="true">{t.soon}</button>}
        </article>;
      })}
    </section>
    <section className="vc-money-founding" aria-labelledby="vc-money-founding-head">
      <div className="vc-money-founding-copy">
        <span className="vc-money-eyebrow"><Users size={15}/> {t.founding}</span>
        <h2 id="vc-money-founding-head">{t.foundingHeadline}</h2>
        <p>{t.foundingText}</p>
        <div><span>{t.foundingCap}</span><strong>{t.foundingPrice}</strong></div>
      </div>
      <div className="vc-money-mark" aria-hidden="true">V<span>Λ</span></div>
    </section>
    <section className="vc-money-footer">
      <div><ShieldCheck size={19}/><p>{t.safety}</p></div>
      <p>{t.foot}</p>
      <a href="/academy">{t.goAcademy}<ArrowRight size={15}/></a>
      <small>© VETO CHARTS · MARGARYAN LABS</small>
    </section>
  </main>;
}
