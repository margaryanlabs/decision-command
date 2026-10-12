import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Activity, ArrowRight, RefreshCcw, ShieldAlert } from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { supabase } from "@/lib/supabase";
import {
  explainPaperCycle, parsePaperAutomationTrace, type PaperAutomationTrace,
} from "@/domain/paper-automation-trace";

export function ServerPaperAutomation({ portfolioId, ru }: { portfolioId: string; ru: boolean }) {
  const [status,setStatus] = useState<"CHECKING" | "READY" | "ERROR">("CHECKING");
  const [trace,setTrace] = useState<PaperAutomationTrace | null>(null);
  const [revision,setRevision] = useState(0);
  useEffect(()=>{
    let active=true;
    setTrace(null);
    setStatus("CHECKING");
    void (async()=>{
      try {
        if (!supabase) throw new Error("MISSING_ENV");
        const {data:{user},error:authError}=await supabase.auth.getUser();
        if (authError || !user) throw new Error("AUTH_REQUIRED");
        const {data,error}=await supabase.rpc("veto_get_paper_automation_trace",{p_limit:10});
        if (!active) return;
        if (error) throw error;
        setTrace(parsePaperAutomationTrace(data,portfolioId));
        setStatus("READY");
      } catch {
        if (!active) return;
        setTrace(null);
        setStatus("ERROR");
      }
    })();
    return ()=>{active=false;};
  },[portfolioId,revision]);
  const latest=trace?.cycles[0]??null;
  const allWait=Boolean(latest && trace?.cycles.every(c=>c.final_state==="WAIT"));
  return <section className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4"
    aria-label={ru?"Диагностика автоматической виртуальной торговли":"Automated paper diagnostics"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Activity size={17} aria-hidden="true"/>
        <h3 className="text-sm font-semibold">{ru?"Почему нет автоматических виртуальных сделок?":"Why no automated Paper fills?"}</h3>
      </div>
      <button type="button" onClick={()=>setRevision(n=>n+1)}
        aria-label={ru?"Обновить статус Paper-автоматизации":"Refresh Paper automation status"}
        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-white/15 hover:bg-white/[.05]">
        <RefreshCcw size={15}/>
      </button>
    </div>
    <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
      {ru?"Это реальные сохранённые решения сервера: WAIT, VETO и READY. Запись READY ещё не означает исполнение. "
        :"Real persisted server states: WAIT, VETO and READY. READY is not proof of an executed fill."}
    </p>
    {status==="CHECKING"&& <p className="mt-3 text-xs text-muted-foreground" role="status">
      {ru?"Проверяем историю…":"Checking actual server cycles…"}
    </p>}
    {status==="ERROR"&& <p className="mt-3 text-xs text-warn" role="alert">
      {ru?"Диагностика недоступна; отсутствие данных не означает остановку робота."
        :"Diagnostics unavailable; no data does not prove the bot is stopped."}
    </p>}
    {status==="READY"&&!latest&&<p className="mt-3 text-xs text-muted-foreground">
      {ru?"Для этого виртуального счёта пока нет записанных автоматических циклов."
        :"No automated cycles have been recorded for this virtual account."}
    </p>}
    {status==="READY"&&latest&&<>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Tag tone={latest.final_state==="READY"?"pos":"warn"}>{latest.final_state}</Tag>
        <span className="text-xs font-semibold">{latest.symbol} · {latest.mode}</span>
        <time dateTime={latest.created_at} className="text-[11px] text-muted-foreground">
          {new Date(latest.created_at).toLocaleString(ru?"ru-RU":"en-US")}
        </time>
      </div>
      <div className="mt-3 flex gap-3 rounded-xl border border-white/10 bg-white/[.025] p-3">
        <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true"/>
        <div>
          <p className="text-xs leading-5">{explainPaperCycle(latest,ru)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {ru?"Причины:" :"Reasons:"} {latest.reasons.length?latest.reasons.join(" · "):(ru?"Не опубликованы":"Not published")}
          </p>
        </div>
      </div>
      {allWait&&<p className="mt-2 text-[11px] leading-5 text-muted-foreground">
        {ru
          ? "Все последние 10 проверенных циклов имеют статус WAIT. Не ослабляем риск-фильтр ради искусственных сделок."
          : "Every sampled cycle is WAIT. We do not bypass risk controls to fabricate trading activity."}
      </p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Link to="/markets" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-3 text-xs">
          {ru?"Рыночные данные":"Market evidence"} <ArrowRight size={14}/>
        </Link>
        <Link to="/research-terminal" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-3 text-xs">
          {ru?"Исследования":"Research"} <ArrowRight size={14}/>
        </Link>
      </div>
    </>}
  </section>;
}
