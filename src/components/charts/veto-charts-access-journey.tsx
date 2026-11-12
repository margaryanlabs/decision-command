/**
 * Owner-scoped commercial journey, read-only. No entitlement mutation and no
 * claim that Founding slots or paid plans are currently purchasable.
 */
import {ArrowRight,Check,LockKeyhole,ShieldCheck,Sparkles,Users} from "lucide-react";
import {CHARTS_COMMERCE} from "@/domain/veto-charts-commerce";
import "./veto-charts-access-journey.css";
type Props={plan:string;locale:"ru"|"en"};
export function VetoChartsAccessJourney({plan,locale}:Props){
 const ru=locale==="ru",paid=plan==="PRO";
 return <section className="vc-access-journey" data-charts-membership-panel="preview"
  aria-label={ru?"Уровень доступа VETO Charts":"VETO Charts membership"}>
  <div className="vc-access-current">
   <span className="vc-access-kicker"><i aria-hidden="true"/> VETO / YOUR MEMBERSHIP</span>
   <div className="vc-access-current-level">
    <div><small>{ru?"ТЕКУЩИЙ ДОСТУП":"CURRENT ACCESS"}</small>
     <strong>{paid?"PRO":"FREE"}</strong>
    </div>
    <span className="vc-access-verified"><ShieldCheck size={15}/>
     {paid?(ru?"Расширенный доступ активен":"Extended access active"):
      (ru?"Бесплатная версия":"Free explorer")}
    </span>
   </div>
   <p>{paid
    ?(ru?"В вашем аккаунте активен расширенный уровень Charts. Проверяйте условия доступа в кабинете.":"Your Charts account has extended access. Review your membership status in the account.")
    :(ru?"Изучайте рынок, сохраняйте наблюдения и знакомьтесь с возможностями системы без оплаты.":"Explore markets, keep observations and get to know VETO without paying.")}</p>
   <a href="/pricing">{ru?"Сравнить тарифы":"Compare membership"}<ArrowRight size={15}/></a>
  </div>
  <div className="vc-access-founders">
   <span className="vc-access-kicker"><Users size={15}/> FOUNDING CIRCLE / PREVIEW</span>
   <div><strong>{"$"+CHARTS_COMMERCE.foundingProMonthlyUsd}</strong>
    <small>{ru?"в месяц · первые 12 месяцев":"per month · first 12 months"}</small>
   </div>
   <p>{ru?"Готовим программу для первых 100 участников: статус Founding Member, обратная связь и ранний доступ к проверенным возможностям.":"We are designing a program for the first 100 members: a founding badge, feedback access and early validated capabilities."}</p>
   <span className="vc-access-await"><LockKeyhole size={13}/>
    {ru?"Набор ещё не открыт — места не заняты и не продаются":"Enrollment not yet open — no seats sold or reserved"}
   </span>
  </div>
 </section>;
}
