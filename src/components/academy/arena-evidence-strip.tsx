import {ArrowRight,BookOpenCheck,Database,FlaskConical,LockKeyhole,PlayCircle,ShieldAlert} from "lucide-react";
import type {ArenaState} from "@/domain/education/paper-arena";
import type {AcademyLanguage} from "@/lib/academy-language";

const TXT={
  ru:{
    tag:"RESEARCH PROVENANCE / EXPERIMENT PASSPORT",title:"ОТ ГИПОТЕЗЫ — К ДОКАЗАТЕЛЬСТВАМ.",
    intro:"Каждый этап имеет честный статус. Положительная виртуальная доходность не переводит стратегию автоматически в научно подтверждённые.",
    data:"ИСТОЧНИК",dataDemo:"Синтетический пример",dataPublic:"Рыночные свечи / неподтверждено",dataDesc:"Исторический ценовой ряд без биржевой подписи и подтверждения исполнения.",
    rule:"МОДЕЛЬ",ruleBadge:"5 учебных правил",ruleDesc:"Фиксированные демонстрационные логики; не выдаются за научные открытия.",
    replay:"СИМУЛЯЦИЯ",replayReady:"Готово к запуску",replayActive:"История воспроизводится",replayDesc:"Модельные сделки с расходами; цены раскрываются последовательно.",
    forward:"FORWARD PAPER",forwardBadge:"Ещё не запущен",forwardDesc:"Постоянный серверный журнал фактических новых котировок отсутствует.",
    review:"НАУЧНАЯ ПРОВЕРКА",reviewBadge:"Не подтверждено",reviewDesc:"Нужны новые независимые данные, контроль множественных тестов и экспертиза.",
    caution:"НЕ ТОРГОВЫЙ СИГНАЛ",row:"СВЯЗЬ ИССЛЕДОВАНИЙ",
  },
  en:{
    tag:"RESEARCH PROVENANCE / EXPERIMENT PASSPORT",title:"FROM HYPOTHESIS TO EVIDENCE.",
    intro:"Every stage gets an honest status. Positive virtual returns never automatically become scientifically validated trading models.",
    data:"DATA SOURCE",dataDemo:"Synthetic demonstration",dataPublic:"Exchange candles / unverified",dataDesc:"Retrospective price observations, without independent source attestation or fills.",
    rule:"MODEL RULES",ruleBadge:"5 educational rules",ruleDesc:"Frozen demonstration templates, not claimed scientific discoveries.",
    replay:"SIMULATION",replayReady:"Ready to start",replayActive:"Historical replay active",replayDesc:"Cost-accounted virtual fills with chronological candle reveal.",
    forward:"FORWARD PAPER",forwardBadge:"Not operating",forwardDesc:"No continuously recording server-side paper exchange exists for this experiment.",
    review:"SCIENTIFIC REVIEW",reviewBadge:"Not validated",reviewDesc:"Fresh independent observations, multiple-test controls and expert review are required.",
    caution:"NOT A TRADE SIGNAL",row:"RESEARCH LINEAGE",
  },
  hy:{
    tag:"RESEARCH PROVENANCE / EXPERIMENT PASSPORT",title:"ՎԱՐԿԱԾԻՑ՝ ԱՊԱՑՈՒՅՑ։",
    intro:"Յուրաքանչյուր փուլ ունի հստակ կարգավիճակ։ Վիրտուալ դրական արդյունքը դեռ գիտական հաստատում չէ։",
    data:"ՏՎՅԱԼՆԵՐ",dataDemo:"Սինթետիկ օրինակ",dataPublic:"Բորսայական պատմություն / չստուգված",dataDesc:"Պատմական գներ՝ առանց անկախ հաստատված կատարման։",
    rule:"ՄՈԴԵԼՆԵՐ",ruleBadge:"5 ուսումնական կանոն",ruleDesc:"Նախապես սահմանված ուսումնական կանոններ, ոչ հաստատված հայտնագործություններ։",
    replay:"ՍԻՄՈՒԼՅԱՑԻԱ",replayReady:"Պատրաստ է",replayActive:"Պատմական replay",replayDesc:"Պայմանական գործարքներ և ժամանակագրական բացվող մոմեր։",
    forward:"FORWARD PAPER",forwardBadge:"Դեռ չի աշխատում",forwardDesc:"Սերվերային շարունակական paper exchange դեռ չկա։",
    review:"ԳԻՏԱԿԱՆ ՍՏՈՒԳՈՒՄ",reviewBadge:"Չի հաստատվել",reviewDesc:"Պահանջվում են անկախ նոր դիտարկումներ և մասնագիտական ստուգում։",
    caution:"ՈՉ ԱՌԵՎՏՐԱՅԻՆ ԱԶԴԱՆՇԱՆ",row:"ՀԵՏԱԶՈՏՈՒԹՅԱՆ ՇՂԹԱ",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;

const icons=[Database,FlaskConical,PlayCircle,LockKeyhole,BookOpenCheck] as const;
export function ArenaEvidenceStrip({state,language}:{state:ArenaState;language:AcademyLanguage}){
  const t=TXT[language],started=state.sessions.sma.pointer>state.sessions.sma.startIndex;
  const cells=[
    {title:t.data,status:state.dataStatus==="SYNTHETIC_DEMONSTRATION"?t.dataDemo:t.dataPublic,description:t.dataDesc,mode:"observed"},
    {title:t.rule,status:t.ruleBadge,description:t.ruleDesc,mode:"observed"},
    {title:t.replay,status:started?t.replayActive:t.replayReady,description:t.replayDesc,mode:"observed"},
    {title:t.forward,status:t.forwardBadge,description:t.forwardDesc,mode:"blocked"},
    {title:t.review,status:t.reviewBadge,description:t.reviewDesc,mode:"blocked"},
  ];
  return <section aria-label={t.row} className="mt-7 overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(145deg,#10151b,#090c11)]">
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-4 border-b border-white/10 px-5 py-5 sm:px-7">
      <div className="max-w-4xl">
        <div className="text-[10px] font-black tracking-[.16em] text-[#ff8072]">{t.tag}</div>
        <h2 className="mt-3 text-xl font-black tracking-[-.05em] sm:text-2xl">{t.title}</h2>
        <p className="mt-2 text-xs leading-6 text-white/45">{t.intro}</p>
      </div>
      <div className="inline-flex items-center gap-2 rounded-full border border-[#ff6958]/35 bg-[#ff6958]/10 px-3 py-2 text-[9px] font-black tracking-widest text-[#ff978b]"><ShieldAlert className="size-4"/>{t.caution}</div>
    </div>
    <div className="grid min-w-0 md:grid-cols-2 xl:grid-cols-5">
      {cells.map((cell,index)=>{
        const Icon=icons[index]!;
        return <div key={cell.title} className={`relative min-w-0 border-b border-white/[.07] px-5 py-5 last:border-b-0 md:border-r xl:border-b-0 ${cell.mode==="blocked"?"bg-black/[.16]":""}`}>
          <div className="mb-4 flex items-center justify-between gap-3"><span className={`flex size-9 items-center justify-center rounded-xl border ${cell.mode==="blocked"?"border-white/10 bg-white/[.025] text-white/35":"border-[#ff6958]/25 bg-[#ff6958]/[.08] text-[#ff8979]"}`}><Icon className="size-4"/></span>{index!==4&&<ArrowRight className="size-3.5 text-white/20"/>}<span className="ml-auto font-mono text-[10px] text-white/30">{String(index+1).padStart(2,"0")}/05</span></div>
          <div className="text-[9px] font-extrabold uppercase tracking-[.16em] text-white/35">{cell.title}</div>
          <div className={`mt-2 break-words text-xs font-bold leading-5 ${cell.mode==="blocked"?"text-white/45":"text-white/90"}`}>{cell.status}</div>
          <p className="mt-3 text-[11px] leading-6 text-white/40">{cell.description}</p>
        </div>;
      })}
    </div>
  </section>;
}
