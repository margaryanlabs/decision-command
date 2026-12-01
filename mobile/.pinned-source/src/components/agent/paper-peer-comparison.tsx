import {useMemo,useState} from "react";
import {ClipboardCopy,FileCheck2,ShieldAlert,Users} from "lucide-react";
import {
  createPaperPeerReceipt,parsePaperPeerReceipt,comparePaperPeerReceipts,
  type PaperPeerReceipt,
} from "@/domain/paper-peer-receipt";
import type {ResearchCohort} from "@/domain/paper-research-lab";

const pct=(v:number|null)=>v===null?"—":(v>0?"+":"")+v.toFixed(2)+"%";
const utc=(v:string)=>new Date(v).toLocaleString("en-GB",{timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";

/**
 * Manual opt-in comparison. This component neither queries another user nor
 * persists/imports the friend's private account, run IDs, trades or balances.
 */
export function PaperPeerComparison({cohort,ru}:{cohort:ResearchCohort;ru:boolean}){
  const own=useMemo(()=>createPaperPeerReceipt(cohort),[cohort]);
  const [input,setInput]=useState("");
  const [peer,setPeer]=useState<PaperPeerReceipt|null>(null);
  const [status,setStatus]=useState("");
  const verdict=comparePaperPeerReceipts(own,peer);
  const snapshot=own?JSON.stringify(own,null,2):"";
  const columns=peer?[{label:ru?"Мой запуск":"My run",value:own},{label:ru?"Запуск друга":"Friend's run",value:peer}]:[];

  async function copy(){
    if(!own)return;
    try{
      await navigator.clipboard.writeText(snapshot);
      setStatus(ru?"Сводка скопирована. Отправьте другу вручную.":"Aggregate copied. Share it manually with your friend.");
    }catch{
      setStatus(ru?"Буфер обмена недоступен: выделите текст сводки ниже.":"Clipboard blocked: select the text below to copy.");
    }
  }
  function importReceipt(){
    const parsed=parsePaperPeerReceipt(input.trim());
    if(!parsed){setPeer(null);setStatus(ru?"Неверный формат сводки VETO.":"Invalid VETO aggregate format.");return;}
    setPeer(parsed);
    setStatus(ru?"Сводка загружена локально. Она не подтверждает подлинность данных.":"Locally imported. This does not authenticate the friend's results.");
  }

  return <section className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="flex items-center gap-2 text-xs font-bold text-[color:var(--paper-ink)]"><Users size={17} className="text-[color:var(--paper-brand)]"/>VETO / PEER PAPER RESEARCH</p>
        <h3 className="mt-2 text-lg font-semibold text-[color:var(--paper-ink)]">{ru?"Сравнить два независимых аккаунта":"Compare two separate accounts"}</h3>
        <p className="mt-2 max-w-2xl text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?
          "Каждый участник добровольно передаёт только сводные метрики своей стратегии. Никаких логинов, балансов, сделок или токенов. Доступ к чужому аккаунту не нужен.":
          "Each participant voluntarily shares aggregate statistics only. No logins, balances, raw fills, owner IDs or credentials. Never opens another account."}</p>
      </div>
      <span className="rounded-lg border border-[var(--paper-border)] px-3 py-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">LOCAL ONLY · PAPER</span>
    </div>
    <div className="mt-5 grid gap-4 lg:grid-cols-2">
      <div className="min-w-0 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs font-bold text-[color:var(--paper-ink)]">01 / {ru?"Моя сводка":"My aggregate"}</p>
          <button type="button" disabled={!own} onClick={()=>void copy()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--paper-accent-border)] px-3 text-xs font-semibold text-[color:var(--paper-ink)] disabled:opacity-40"><ClipboardCopy size={15}/>{ru?"Копировать":"Copy"}</button>
        </div>
        {own?<p className="mt-3 text-[11px] text-[color:var(--paper-secondary)]">{own.symbol} · {own.strategy} · {own.closedTrades} {ru?"закрытых виртуальных сделок":"matched paper closes"}</p>:
          <p className="mt-3 text-[11px] text-[color:var(--paper-warning)]">{ru?"Дождитесь хотя бы одной завершённой виртуальной сделки.":"At least one completed paper close is needed."}</p>}
        <textarea readOnly value={snapshot} aria-label={ru?"Моя сводка для передачи":"Own shareable aggregate"}
          className="mt-3 h-32 w-full resize-y rounded-lg border border-[var(--paper-border)] bg-[var(--paper-panel)] p-3 font-mono text-[10px] text-[color:var(--paper-secondary)]"
          placeholder={ru?"Нет данных":"No closed-trade evidence"}/>
      </div>
      <div className="min-w-0 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
        <p className="text-xs font-bold text-[color:var(--paper-ink)]">02 / {ru?"Сводка друга":"Friend's aggregate"}</p>
        <textarea value={input} onChange={e=>setInput(e.target.value.slice(0,2500))} maxLength={2500}
          aria-label={ru?"Вставить сводку друга":"Paste friend's aggregate"}
          placeholder={ru?"Вставьте JSON-сводку друга сюда":"Paste friend's VETO aggregate JSON"}
          className="mt-3 h-32 w-full resize-y rounded-lg border border-[var(--paper-border)] bg-[var(--paper-panel)] p-3 font-mono text-[10px] text-[color:var(--paper-ink)]"/>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={importReceipt} disabled={!input.trim()} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--paper-brand)] px-4 text-xs font-bold text-black disabled:opacity-40"><FileCheck2 size={15}/>{ru?"Сравнить":"Compare"}</button>
          <button type="button" onClick={()=>{setInput("");setPeer(null);setStatus("");}} className="min-h-11 rounded-lg border border-[var(--paper-border)] px-3 text-xs text-[color:var(--paper-secondary)]">{ru?"Очистить":"Clear"}</button>
        </div>
      </div>
    </div>
    {status&&<p role="status" className="mt-3 text-xs text-[color:var(--paper-secondary)]">{status}</p>}
    {peer&&<div className="mt-5">
      <p className="text-xs font-semibold text-[color:var(--paper-ink)]">{ru?"Сопоставление наблюдений":"Observation comparison"} · {verdict.reason.replaceAll("_"," ")}</p>
      <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[490px] text-left text-xs">
        <thead><tr className="border-b border-[var(--paper-border)] text-[color:var(--paper-secondary)]">
          <th className="py-3 pr-4">METRIC</th>{columns.map(c=><th key={c.label} className="py-3 pr-4">{c.label}</th>)}
        </tr></thead><tbody>{[
          ["STRATEGY",(v:PaperPeerReceipt)=>v.symbol+" / "+v.strategy],
          ["MATCHED CLOSES",(v:PaperPeerReceipt)=>String(v.closedTrades)],
          ["MEAN NET / ENTRY",(v:PaperPeerReceipt)=>pct(v.meanReturnPct)],
          ["MEDIAN NET / ENTRY",(v:PaperPeerReceipt)=>pct(v.medianReturnPct)],
          ["WIN RATE (≥5)",(v:PaperPeerReceipt)=>pct(v.winRatePct)],
          ["OBSERVED PERIOD",(v:PaperPeerReceipt)=>utc(v.firstCloseUtc)+" — "+utc(v.lastCloseUtc)],
          ["RETENTION CAP",(v:PaperPeerReceipt)=>v.capped?"100-FILL CAP":"UP TO 100 FILLS"],
        ].map(([label,format])=><tr key={label as string} className="border-b border-[var(--paper-border)]">
          <td className="py-3 pr-4 font-mono text-[color:var(--paper-secondary)]">{label as string}</td>
          {columns.map(c=><td key={c.label} className="py-3 pr-4 font-mono text-[color:var(--paper-ink)]">{c.value?(format as (x:PaperPeerReceipt)=>string)(c.value):"—"}</td>)}
        </tr>)}</tbody></table></div>
      <p className="mt-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3 text-[11px] leading-6 text-[color:var(--paper-warning)]">{verdict.comparable?
        (ru?"Один актив, одна стратегия, пересекающиеся окна и ≥5 закрытий у каждого. Это всё равно НЕ доказательство: выборка мала, сделки различаются, экспорт редактируем, независимой проверки нет.":
          "Same asset/protocol, overlapping windows and ≥5 closes each. Still NOT a verified comparison: windows and fills differ; copied data can be edited."):
        (ru?"Прямое сравнение пока некорректно: "+verdict.reason.replaceAll("_"," "):
          "Direct comparison not justified: "+verdict.reason.replaceAll("_"," "))}</p>
    </div>}
    <div className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-[color:var(--paper-secondary)]">
      <ShieldAlert size={16} className="mt-0.5 shrink-0 text-[color:var(--paper-warning)]"/>
      {ru?"Импортированная сводка не подтверждается сервером. Не передавайте скриншоты кабинета, cookies, API-ключи или доступ к учётной записи. Ни одна сумма здесь не относится к реальным деньгам.":
        "A pasted receipt is self-reported, not independently authenticated. Do not share account access, cookies or API keys. This is not a real-money trading result."}
    </div>
  </section>;
}
