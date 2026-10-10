import {useEffect,useState} from "react";
import {ArrowRight,BookOpen,Database,ExternalLink,FlaskConical,LockKeyhole,ShieldAlert} from "lucide-react";
import {Link} from "@tanstack/react-router";
import type {AcademyLanguage} from "@/lib/academy-language";

type Study={
  id:string;title_ru:string;title_en:string;status:string;observations:number|null;
  data_class:string;type:string;result_ru:string;result_en:string;source:string;
};
type FrontierLedger={schema_version:"frontier-public-v1";published_at:string;studies:Study[]};
const T={
  ru:{
    tag:"FINANCIAL FRONTIER / SCIENCE BRIDGE",title:"НАУЧНЫЙ РЕЕСТР. НЕ ТОРГОВЫЕ ОБЕЩАНИЯ.",
    intro:"Публичные исследования Margaryan Labs с их реальными выводами и отрицательными результатами. Это НЕ список прибыльных стратегий. Пока нет проверенного исполнимого торгового правила, гипотеза не может автоматически управлять Paper Exchange.",
    loading:"Читаем научный реестр...",error:"Публичный реестр исследований сейчас недоступен. Мы не подменяем его демо-результатами.",
    count:"Исследований",observed:"Наблюдений",await:"Требуются данные",status:"СТАТУС",review:"ПОДРОБНОСТИ И ВОСПРОИЗВОДИМОСТЬ",
    noProof:"ТРЕБУЕТСЯ ОТДЕЛЬНАЯ ПРОВЕРКА ИСПОЛНИМОЙ СТРАТЕГИИ",
    report:"Открыть исходный протокол",go:"На страницу Financial Frontier",
    restriction:"Только чтение. Результаты не передаются в виртуальную торговлю автоматически и не подтверждают доходность.",
    noNumber:"Пока нет проверенного теста",publication:"Обновление реестра UTC",
  },
  en:{
    tag:"FINANCIAL FRONTIER / SCIENCE BRIDGE",title:"RESEARCH REGISTRY. NO TRADING PROMISES.",
    intro:"Real Financial Frontier findings, including negative evidence. These are NOT proven profitable trading rules. Research cannot automatically control the Paper Exchange without a separately validated executable specification.",
    loading:"Loading the public research registry...",error:"Public research registry is unavailable. We do not substitute demonstration findings.",
    count:"Studies",observed:"Observations",await:"Data required",status:"STATUS",review:"EVIDENCE AND REPLICATION",
    noProof:"AN EXECUTABLE STRATEGY REQUIRES SEPARATE VALIDATION",
    report:"View underlying protocol",go:"Open Financial Frontier",
    restriction:"Read-only. No research finding is automatically promoted to virtual orders or validated profitability.",
    noNumber:"No direct verified test yet",publication:"Registry publication UTC",
  },
  hy:{
    tag:"FINANCIAL FRONTIER / SCIENCE BRIDGE",title:"ԳԻՏԱԿԱՆ ՀԵՏԱԶՈՏՈՒԹՅՈՒՆՆԵՐԻ ՌԵԵՍՏՐ։",
    intro:"Financial Frontier-ի իրական արդյունքները՝ ներառյալ բացասականները։ Սրանք հաստատված շահութաբեր ռազմավարություններ չեն և չեն գործարկում ավտոմատ գործարքներ։",
    loading:"Բեռնվում է հանրային ռեեստրը...",error:"Ռեեստրն այժմ հասանելի չէ։ Փորձնական արդյունքներով չենք փոխարինում։",
    count:"Հետազոտություններ",observed:"Դիտարկումներ",await:"Տվյալներ են պահանջվում",status:"ԿԱՐԳԱՎԻՃԱԿ",review:"ԱՊԱՑՈՒՅՑ ԵՎ ՎԵՐԱՐՏԱԴՐՈՒԹՅՈՒՆ",
    noProof:"ԱՌԵՎՏՐԱՅԻՆ ԿԱՆՈՆՆ ԱՌԱՆՁԻՆ ՍՏՈՒԳՄԱՆ ԿԱՐԻՔ ՈՒՆԻ",
    report:"Բացել հետազոտության արձանագրությունը",go:"Բացել Financial Frontier-ը",
    restriction:"Միայն ընթերցում։ Հետազոտությունները ինքնաբերաբար չեն վերածվում վիրտուալ պատվերների։",
    noNumber:"Ստուգված փորձարկում դեռ չկա",publication:"Ռեեստրի հրապարակումը UTC",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;

function isLedger(v:unknown):v is FrontierLedger{
  if(!v||typeof v!=="object")return false;
  const r=v as Partial<FrontierLedger>;
  if(r.schema_version!=="frontier-public-v1"||typeof r.published_at!=="string"||
    !Number.isFinite(Date.parse(r.published_at))||!Array.isArray(r.studies)||r.studies.length>60)return false;
  return r.studies.every(s=>s&&typeof s.id==="string"&&s.id.length<40&&
    typeof s.title_ru==="string"&&typeof s.title_en==="string"&&typeof s.status==="string"&&
    typeof s.result_ru==="string"&&typeof s.result_en==="string"&&
    (s.observations===null||(Number.isSafeInteger(s.observations)&&s.observations>=0))&&
    typeof s.data_class==="string"&&typeof s.source==="string");
}
export function FrontierBridge({language}:{language:AcademyLanguage}){
  const t=T[language];
  const [ledger,setLedger]=useState<FrontierLedger|null>(null);
  const [error,setError]=useState(false);
  const [selected,setSelected]=useState<string|null>(null);
  useEffect(()=>{
    const controller=new AbortController();let active=true;
    fetch("/research/frontier-ledger.json",{signal:controller.signal,cache:"no-store"})
      .then(response=>{if(!response.ok)throw Error("research registry unavailable");return response.json() as Promise<unknown>;})
      .then(doc=>{if(!isLedger(doc))throw Error("Research ledger schema invalid");if(active){setLedger(doc);setError(false);}})
      .catch(()=>{if(active){setError(true);setLedger(null);}});
    return ()=>{active=false;controller.abort();};
  },[]);
  const focus=ledger?.studies.find(x=>x.id===selected)??ledger?.studies[0]??null;
  const title=(s:Study)=>language==="ru"?s.title_ru:s.title_en;
  const result=(s:Study)=>language==="ru"?s.result_ru:s.result_en;
  const num=ledger?.studies.length??0;
  return <section id="scientific-registry" className="mt-8 min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(155deg,#10151c,#090d12_55%,#100e10)]">
    <div className="flex flex-wrap items-start justify-between gap-5 border-b border-white/10 p-5 sm:p-8">
      <div className="max-w-4xl"><div className="flex items-center gap-2 text-[10px] font-extrabold tracking-[.19em] text-[#ff8a7a]"><FlaskConical className="size-4"/>{t.tag}</div>
        <h2 className="mt-4 text-[clamp(1.7rem,4vw,3rem)] font-black leading-[.97] tracking-[-.058em]">{t.title}</h2>
        <p className="mt-4 text-xs leading-7 text-white/50">{t.intro}</p></div>
      <Link to="/frontier" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[.035] px-4 text-xs font-bold text-white/65 hover:border-[#ff6958]/50 hover:text-white">{t.go}<ArrowRight className="size-4"/></Link>
    </div>
    {error?<div role="status" className="flex items-start gap-3 p-6 text-sm leading-7 text-[#ff9e90]"><ShieldAlert className="mt-1 size-5 shrink-0"/>{t.error}</div>:
      !ledger?<div role="status" className="flex items-center gap-3 p-7 text-xs text-white/50"><Database className="size-5 animate-pulse text-[#ff8574]"/>{t.loading}</div>:
      <div className="grid min-w-0 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]">
        <div className="min-w-0 border-b border-white/10 p-3 sm:p-5 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-3 px-3 py-3 text-[10px] font-bold tracking-[.12em] text-white/40"><span>{t.count}: {num}</span><span>{new Date(ledger.published_at).toISOString().slice(0,10)}</span></div>
          <div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {ledger.studies.map(row=>{
              const isActive=focus?.id===row.id;
              return <button type="button" key={row.id} onClick={()=>setSelected(row.id)} aria-pressed={isActive}
                className={`flex min-w-0 flex-col items-start rounded-xl border p-4 text-left transition ${isActive?"border-[#ff6958]/55 bg-[#ff6958]/[.065]":"border-white/[.08] bg-white/[.016] hover:border-white/25 hover:bg-white/[.04]"}`}>
                <div className="flex w-full justify-between gap-3"><span className="font-mono text-xs font-extrabold text-[#ff8574]">{row.id}</span><span className="text-[9px] font-bold text-white/40">{row.status.replaceAll("_"," ")}</span></div>
                <div className="mt-3 min-h-12 text-xs font-bold leading-6 text-white/75">{title(row)}</div>
                <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-white/40">{row.observations===null?t.await:`${row.observations.toLocaleString("en-US")} ${t.observed.toLowerCase()}`}</div>
              </button>;
            })}
          </div>
        </div>
        {focus&&<div className="flex min-w-0 flex-col p-5 sm:p-7">
          <span className="text-[10px] font-black tracking-[.13em] text-[#ff8574]">{t.review} / {focus.id}</span>
          <div className="mt-5 text-xl font-black leading-tight tracking-[-.04em] sm:text-2xl">{title(focus)}</div>
          <div className="mt-5 flex flex-wrap items-center gap-2"><span className="rounded-full border border-[#ff6958]/30 bg-[#ff6958]/10 px-3 py-2 font-mono text-[10px] font-bold text-[#ff9c8e]">{focus.status}</span><span className="rounded-full border border-white/10 px-3 py-2 font-mono text-[10px] text-white/45">{focus.data_class}</span></div>
          <p className="mt-6 rounded-xl border border-white/10 bg-[#080b0f] p-5 text-sm leading-8 text-white/60">{result(focus)||t.noNumber}</p>
          <div className="mt-5 flex items-start gap-3 text-[11px] leading-6 text-white/45"><LockKeyhole className="mt-1 size-4 shrink-0 text-[#ff8574]"/>{t.noProof}</div>
          <div className="mt-auto pt-8">{focus.source.startsWith("https://github.com/margaryanlabs/decision-command/")&&<a href={focus.source} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-[#ff9b8a] hover:text-white"><BookOpen className="size-4"/>{t.report}<ExternalLink className="size-3"/></a>}</div>
        </div>}
      </div>}
    <div className="flex items-start gap-3 border-t border-white/10 p-5 text-[11px] leading-6 text-white/40"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#ff8574]"/>{t.restriction}</div>
  </section>;
}
