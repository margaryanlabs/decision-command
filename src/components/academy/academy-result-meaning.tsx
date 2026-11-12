import { Lightbulb, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { AcademyLanguage } from "@/lib/academy-language";
import "./academy-result-meaning.css";

const TITLE:Record<AcademyLanguage,{title:string;subtitle:string;note:string}> = {
  ru:{title:"ЧТО ЭТО ЗНАЧИТ",subtitle:"Вывод из показанного учебного сценария",note:"Не прогноз, не реальный торговый сигнал и не доказательство доходности."},
  en:{title:"WHAT THIS MEANS",subtitle:"Interpretation of the displayed learning scenario",note:"Not a forecast, live signal, or proof of profitable trading."},
  hy:{title:"ԻՆՉ Է ՍԱ ՆՇԱՆԱԿՈՒՄ",subtitle:"Ցուցադրված ուսումնական սցենարի մեկնաբանություն",note:"Ոչ կանխատեսում, ոչ ազդանշան, ոչ եկամտաբերության ապացույց։"},
};
function Shell({language,children}:{language:AcademyLanguage;children:ReactNode}){
  const t=TITLE[language];
  return <aside className="veto-academy-result-meaning">
    <div className="veto-academy-result-meaning__header"><Lightbulb size={17}/><div><span>{t.title}</span><small>{t.subtitle}</small></div></div>
    <p>{children}</p>
    <div className="veto-academy-result-meaning__note"><ShieldAlert size={14}/>{t.note}</div>
  </aside>;
}
const money=(n:number)=>"$"+new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(Math.max(0,n));
const pct=(n:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:1}).format(n)+"%";
export function AcademyRiskMeaning({language,startingCapital,remainingCapital,requiredMonthlyReturnPct}:{
  language:AcademyLanguage;startingCapital:number;remainingCapital:number;requiredMonthlyReturnPct:number;
}){
  const initial=money(startingCapital),remaining=money(remainingCapital),target=pct(requiredMonthlyReturnPct);
  return <Shell language={language}>
    {language==="ru"
      ?<>При капитале <strong>{initial}</strong> этот условный сценарий оставляет <strong>{remaining}</strong>. Желаемый месячный доход требует <strong>{target}</strong> от депозита. Изменяй параметры и смотри, насколько чувствителен результат.</>
      :language==="hy"
        ?<>Սկզբնական <strong>{initial}</strong> գումարից այս պայմանական սցենարում մնում է <strong>{remaining}</strong>։ Ամսական ցանկալի եկամուտը պահանջում է <strong>{target}</strong>։ Փոխիր պարամետրերը և հետևիր տարբերությանը։</>
        :<>Starting with <strong>{initial}</strong>, this hypothetical scenario leaves <strong>{remaining}</strong>. The desired monthly income requires <strong>{target}</strong> on the deposit. Change the inputs to see how sensitive the outcome is.</>}
  </Shell>;
}
export function AcademyResearchMeaning({language,netReturnPct,benchmarkReturnPct,folds,source}:{
  language:AcademyLanguage;netReturnPct:number;benchmarkReturnPct:number;folds:number;source:"synthetic"|"venue"|"local";
}){
  const diff=netReturnPct-benchmarkReturnPct;
  const direction=diff>0.05?1:diff<-.05?-1:0;
  const amount=pct(Math.abs(diff));
  const sourceNote=source==="synthetic"
    ?(language==="ru"?"Данные синтетические.":language==="hy"?"Տվյալները սինթետիկ են։":"The dataset is synthetic.")
    :source==="local"
      ?(language==="ru"?"Подлинность загруженного CSV не подтверждена.":language==="hy"?"Ներմուծված CSV-ի իսկությունը հաստատված չէ։":"The uploaded CSV's market origin is unverified.")
      :(language==="ru"?"Использованы исторические публичные свечи, не сделки.":language==="hy"?"Օգտագործվել են պատմական հրապարակային մոմեր, ոչ գործարքներ։":"These are historical public candles, not executed trades.");
  return <Shell language={language}>
    {language==="ru"
      ?<>В <strong>{folds}</strong> последовательных проверках стратегия оказалась {direction>0?"выше":direction<0?"ниже":"примерно на уровне"} простого удержания{direction===0?"":<> на <strong>{amount}</strong> процентных пункта</>}. Это сравнение прошлых периодов. <strong>{sourceNote}</strong></>
      :language==="hy"
        ?<><strong>{folds}</strong> ժամանակային ստուգումներում մոդելի արդյունքը {direction>0?"ավելի բարձր":direction<0?"ավելի ցածր":"մոտավորապես նույնն"} էր, քան պարզապես պահելը{direction===0?"":<>՝ <strong>{amount}</strong> տոկոսային կետով</>}։ Սա անցյալի համեմատություն է։ <strong>{sourceNote}</strong></>
        :<>Across <strong>{folds}</strong> chronological checks, the model performed {direction>0?"better than":direction<0?"worse than":"roughly in line with"} simply holding{direction===0?"":<> by <strong>{amount}</strong> percentage points</>}. This compares past windows only. <strong>{sourceNote}</strong></>}
  </Shell>;
}
