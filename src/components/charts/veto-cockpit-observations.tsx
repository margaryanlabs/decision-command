import { useEffect, useRef, useState } from "react";
import { restoreCockpitObservation, serializeCockpitObservation } from "@/domain/chart-cockpit-observations";
import type { TrackedChartSetup } from "@/domain/chart-decision-cockpit";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";

type SavedObservation = { id: string; track: TrackedChartSetup };
const receiptDate = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";

export function VetoCockpitObservations(props:Parameters<typeof ScopedCockpitObservations>[0]){
 const journalKey=JSON.stringify([props.owner,props.market,props.timeframe]);
 return <ScopedCockpitObservations key={journalKey} {...props}/>;
}
function ScopedCockpitObservations({ owner, market, timeframe, track, ru, onRestore }: {
  owner: string;
  market: string;
  timeframe: string;
  track: TrackedChartSetup | null;
  ru: boolean;
  onRestore: (track: TrackedChartSetup) => void;
}) {
  const [saved, setSaved] = useState<SavedObservation[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"unavailable" | "exists" | "saved" | "removed" | null>(null);
  const pending = useRef<AbortController | null>(null);
  const client = vetoChartsSupabase();
  useEffect(() => {
    const auth = client?.auth.onAuthStateChange((_event, session) => {
      if (session?.user.id === owner) return;
      pending.current?.abort();
      pending.current=null;
      setSaved(null);
      setBusy(false);
      setNotice(null);
    });
    return () => {
      auth?.data.subscription.unsubscribe();
      pending.current?.abort();
      pending.current = null;
    };
  }, [client, owner]);

  async function run(operation: "load" | "save" | "remove" | "restore", id?: string) {
    if (!client || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
    setBusy(true);
    setNotice(null);
    try {
      const before = await client.auth.getUser();
      if (signal.aborted || pending.current!==controller) return;
      if (before.error || before.data.user?.id !== owner) {setSaved(null);setNotice("unavailable");return;}
      if(operation==="restore"){
        const item=saved?.find(row=>row.id===id);
        if(!item||item.track.symbol!==market||item.track.interval!==timeframe)throw Error("INVALID_OBSERVATION");
        onRestore(item.track);return;
      }
      let result: typeof notice = null;
      if (operation === "save") {
        const snapshot = track && serializeCockpitObservation(track);
        if (!snapshot||snapshot.symbol!==market||snapshot.interval!==timeframe) throw Error("INVALID_OBSERVATION");
        const write = await client.from("vc_cockpit_observations").insert({
          owner_user_id: owner, market, timeframe, origin_ms: snapshot.origin, direction: snapshot.scenario.direction, snapshot,
        }).abortSignal(signal);
        if (write.error && write.error.code !== "23505") throw write.error;
        result = write.error ? "exists" : "saved";
      }
      if (operation === "remove" && id) {
        const write = await client.from("vc_cockpit_observations").delete()
          .eq("id", id).eq("owner_user_id", owner).eq("market", market).eq("timeframe", timeframe)
          .select("id").abortSignal(signal);
        if (write.error || write.data?.length !== 1) throw Error("OBSERVATION_UNAVAILABLE");
        result = "removed";
      }
      const read = await client.from("vc_cockpit_observations").select("id,snapshot")
        .eq("owner_user_id", owner).eq("market", market).eq("timeframe", timeframe)
        .order("origin_ms", { ascending: false }).order("id").limit(20).abortSignal(signal);
      if (read.error) throw read.error;
      const after = await client.auth.getUser();
      if(signal.aborted||pending.current!==controller)return;
      if(after.error||after.data.user?.id!==owner){setSaved(null);setNotice("unavailable");return;}
      setSaved(read.data.flatMap(row => {
        const value = restoreCockpitObservation(row.snapshot, market, timeframe);
        return value && typeof row.id === "string" ? [{ id: row.id, track: value }] : [];
      }));
      setNotice(result);
    } catch {
      if (!controller.signal.aborted && pending.current===controller) setNotice("unavailable");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  const text = {
    unavailable: ru ? "Журнал недоступен. Обновите его перед повтором." : "Journal unavailable. Refresh it before retrying.",
    exists: ru ? "Наблюдение с этой свечи уже сохранено." : "An observation from this candle is already saved.",
    saved: ru ? "Наблюдение сохранено в аккаунте." : "Observation saved to your account.",
    removed: ru ? "Наблюдение удалено." : "Observation removed.",
  };
  return <div className="vdc-track vdc-journal" data-cockpit-journal aria-busy={busy}>
    <div className="vdc-row">
      <b>{ru ? "Личный журнал сценариев" : "My scenario journal"}</b>
      <div className="vdc-actions">
        <button type="button" disabled={busy} onClick={() => void run("load")}>
          {saved ? (ru ? "Обновить" : "Refresh") : (ru ? "Открыть сохранённые" : "Open saved observations")}
        </button>
        {track && <button type="button" disabled={busy} onClick={() => void run("save")}>
          {ru ? "Сохранить наблюдение" : "Save observation"}
        </button>}
      </div>
    </div>
    <small>{ru ? "Личные снимки графика для восстановления наблюдения." : "Personal chart snapshots for restoring observations."}</small>
    {notice && <p role="status">{text[notice]}</p>}
    {saved?.length === 0 && <p>{ru ? "Для этого рынка и интервала записей пока нет." : "No observations for this market and interval yet."}</p>}
    {saved && saved.length > 0 && <ul>{saved.map(({id, track: item}) => <li key={id} className="vdc-row">
      <span><time dateTime={new Date(item.origin + 1).toISOString()}>{receiptDate(item.origin + 1)}</time>
        {item.scenario.direction === "ABOVE" ? "↑" : "↓"} {formatVetoPrice(item.scenario.trigger)}</span>
      <div className="vdc-actions">
        <button type="button" disabled={busy} onClick={() => void run("restore",id)}>{ru ? "Восстановить" : "Restore"}</button>
        <button type="button" disabled={busy} onClick={() => void run("remove", id)}
          aria-label={(ru ? "Удалить наблюдение " : "Remove observation ") + receiptDate(item.origin + 1)}>
          {ru ? "Удалить" : "Remove"}
        </button>
      </div>
    </li>)}</ul>}
  </div>;
}
