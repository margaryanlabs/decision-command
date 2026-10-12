import { useEffect, useState } from "react";
import { RefreshCcw } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { parsePaperServerActivity, type PaperServerActivity } from "@/domain/server-paper-activity";
import { Tag } from "@/components/shared/primitives";

type Status = "CHECKING" | "READY" | "ERROR";
const money = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);

/** Never mixes simulated browser fills with the separately permissioned server ledger. */
export function ServerPaperActivityPanel({ portfolioId, ru }: { portfolioId: string; ru: boolean }) {
  const [state, setState] = useState<Status>("CHECKING");
  const [activity, setActivity] = useState<PaperServerActivity | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let mounted = true;
    setState("CHECKING");
    setActivity(null);
    void (async () => {
      try {
        if (!supabase) throw new Error("MISSING_ENV");
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (!mounted || authError || !user) {
          if (mounted) setState("ERROR");
          return;
        }
        const { data, error } = await supabase.rpc("veto_get_paper_activity", { p_limit: 30 });
        if (!mounted) return;
        if (error) throw error;
        const value = parsePaperServerActivity(data, portfolioId);
        setActivity(value);
        setState("READY");
      } catch {
        if (mounted) {
          setActivity(null);
          setState("ERROR");
        }
      }
    })();
    return () => { mounted = false; };
  }, [portfolioId,revision]);

  return <section className="rounded-2xl border border-white/10 bg-black/20 p-4"
    aria-label={ru ? "Серверная история Paper" : "Server paper history"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="text-sm font-semibold">{ru ? "История виртуальных исполнений" : "Server paper execution history"}</h3>
        <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
          {ru ? "Только записи серверного Paper-движка, не сделки локальной вкладки."
            : "Only persisted server paper events, never browser-local fills."}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Tag tone={state === "READY" ? "info" : "warn"}>{state === "READY" ? "OWNER READ" : state}</Tag>
        <button type="button" onClick={() => setRevision(v => v + 1)}
          aria-label={ru ? "Обновить серверную историю" : "Refresh server paper history"}
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-white/15 hover:bg-white/[.05]">
          <RefreshCcw size={15}/>
        </button>
      </div>
    </div>
    {state === "CHECKING" && <p role="status" className="mt-3 text-xs text-muted-foreground">
      {ru ? "Проверяем подлинные записи…" : "Checking persisted records…"}
    </p>}
    {state === "ERROR" && <p role="alert" className="mt-3 rounded-lg border border-white/15 p-3 text-xs text-warn">
      {ru ? "История недоступна. Это не доказательство отсутствия исполнений." : "History unavailable. This does not prove there were no fills."}
    </p>}
    {state === "READY" && activity && <>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          [activity.intents.length,ru ? "Намерений" : "Intents"],
          [activity.fills.length,ru ? "Исполнений" : "Fills"],
          [activity.positions.length,ru ? "Позиций" : "Positions"],
        ].map(([value,label]) => <div key={label} className="rounded-lg border border-white/10 px-2 py-3">
          <strong className="block text-lg">{value}</strong><span className="text-[10px] text-muted-foreground">{label}</span>
        </div>)}
      </div>
      {activity.fills.length === 0 && <p className="mt-3 rounded-lg border border-dashed border-white/10 p-4 text-xs text-muted-foreground">
        {ru ? "Серверных исполнений пока не записано. Не рисуем вымышленную кривую доходности."
          : "No persisted server fills yet. No invented return curve."}
      </p>}
      {activity.fills.length > 0 && <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
        {activity.fills.map(fill => <div key={fill.fill_id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3 text-xs">
          <div><strong>{fill.symbol} · {fill.side}</strong>
            <div className="mt-1 text-[10px] text-muted-foreground">
              {new Date(fill.filled_at).toLocaleString(ru ? "ru-RU" : "en-US")} · {fill.venue}
            </div>
          </div>
          <div className="text-right"><strong>{money(fill.filled_notional_usd)}</strong>
            <div className="mt-1 text-[10px] text-muted-foreground">
              {ru ? "Условная цена" : "Modeled price"} {fill.fill_price.toLocaleString("en-US")}
            </div>
          </div>
        </div>)}
      </div>}
      {activity.positions.length > 0 && <div className="mt-3 space-y-2">
        <h4 className="text-xs font-semibold">{ru ? "Открытые виртуальные позиции" : "Virtual open positions"}</h4>
        {activity.positions.map(position => <div key={position.paper_position_id}
          className="flex flex-wrap justify-between gap-3 rounded-lg border border-white/10 p-3 text-xs">
          <span>{position.symbol} · {position.side}</span>
          <span className="text-right">{money(position.notional_usd)}
            <br/><small className="text-muted-foreground">
              P&L: {money(position.unrealized_pnl_usd)}
            </small>
          </span>
        </div>)}
      </div>}
      <p className="mt-3 text-[10px] text-muted-foreground">
        {ru ? "Время чтения:" : "Read at:"}{" "}
        <time dateTime={activity.read_at}>{new Date(activity.read_at).toLocaleString(ru ? "ru-RU" : "en-US")}</time>
        {" · "}{ru ? "Максимум 30 записей каждого вида" : "Up to 30 recent records per type"}
      </p>
    </>}
  </section>;
}
