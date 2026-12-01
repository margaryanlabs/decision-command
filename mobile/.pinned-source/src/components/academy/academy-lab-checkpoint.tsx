import { Check, ArrowRight, RotateCcw } from "lucide-react";
import type { AcademyLanguage } from "@/lib/academy-language";
import type { AcademyLabId } from "@/lib/academy-lab-milestones";
import "./academy-lab-checkpoint.css";

const WORDING:Record<AcademyLanguage,{
  title:string;description:string;done:string;undo:string;next:string;finish:string;status:string;
}> = {
  ru:{
    title:"ЭТОТ ПРАКТИКУМ",description:"Попробовал изменить данные и посмотрел результат? Сохрани отметку для себя. Это не проверка навыков.",
    done:"Отметить изученным",undo:"Снять отметку",next:"Следующая лаборатория",finish:"К началу программы",status:"Изучено в этом браузере"
  },
  en:{
    title:"THIS PRACTICE LAB",description:"Changed the inputs and reviewed the results? Save your own checkpoint. This is not proof of competence.",
    done:"Mark as explored",undo:"Undo checkpoint",next:"Next laboratory",finish:"Back to curriculum",status:"Explored on this device"
  },
  hy:{
    title:"ԱՅՍ ԳՈՐԾՆԱԿԱՆ ԱՇԽԱՏԱՆՔԸ",description:"Փոխեցի՞ր տվյալներն ու ուսումնասիրեցի՞ր արդյունքը։ Պահպանիր նշումը քեզ համար։ Սա հմտության վկայական չէ։",
    done:"Նշել ուսումնասիրած",undo:"Հանել նշումը",next:"Հաջորդ լաբորատորիա",finish:"Վերադառնալ ծրագրին",status:"Ուսումնասիրված է այս բրաուզերում"
  }
};
export function AcademyLabCheckpoint({
  language,labId,completed,nextLabId,onToggle,onNavigate
}:{
  language:AcademyLanguage;labId:AcademyLabId;completed:boolean;
  nextLabId:AcademyLabId|null;onToggle:(id:AcademyLabId)=>void;
  onNavigate:(id:AcademyLabId)=>void;
}){
  const t=WORDING[language];
  return <div className="veto-academy-checkpoint" aria-label={t.title}>
    <div className="veto-academy-checkpoint__summary">
      <div className="veto-academy-checkpoint__heading">
        <Check size={17} aria-hidden="true"/>
        <span>{t.title}</span>
        {completed&&<span className="veto-academy-checkpoint__status" role="status">{t.status}</span>}
      </div>
      <p>{t.description}</p>
    </div>
    <div className="veto-academy-checkpoint__actions">
      <button type="button" onClick={()=>onToggle(labId)} aria-pressed={completed} className="veto-academy-checkpoint__mark">
        {completed?<RotateCcw size={15}/>:<Check size={15}/>}
        {completed?t.undo:t.done}
      </button>
      {nextLabId?
        <a href={"#"+nextLabId} onClick={()=>onNavigate(nextLabId)} className="veto-academy-checkpoint__next">
          {t.next}<ArrowRight size={15}/>
        </a>
        :<a href="#curriculum" className="veto-academy-checkpoint__next">{t.finish}<ArrowRight size={15}/></a>}
    </div>
  </div>;
}
