import { useEffect, useRef, useState } from "react";
import { CloudDownload, CloudUpload, Trash2 } from "lucide-react";
import {
  DEVICE_DRAWING_KEY,
  isSupportedManualDrawingStore,
  mergeDrawingBackup,
  type ManualChartDrawing,
} from "@/domain/chart-drawings";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";

const client = vetoChartsSupabase();
type Backup = { drawings: ManualChartDrawing[]; revision: string };

function deviceDrawings(): ManualChartDrawing[] {
  const raw: unknown = JSON.parse(
    window.localStorage.getItem(DEVICE_DRAWING_KEY) ?? "[]",
  );
  if (!isSupportedManualDrawingStore(raw))
    throw Error("Invalid device drawings");
  return raw;
}

export function VetoChartDrawingBackup({
  userId,
  ru,
}: {
  userId: string;
  ru: boolean;
}) {
  const [backup, setBackup] = useState<Backup | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const inFlight = useRef(false);
  const errorMessage = ru
    ? "Резервная копия недоступна. Попробуйте обновить."
    : "Backup unavailable. Try refreshing.";
  const conflictMessage = ru
    ? "Копия изменилась на другом устройстве. Обновите её перед сохранением."
    : "The backup changed on another device. Refresh before saving.";
  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    setLoaded(false);
    setMessage("");
    void (async () => {
      try {
        const { data, error } = await client
          .from("vc_chart_drawing_backups")
          .select("drawings,revision")
          .eq("user_id", userId)
          .abortSignal(controller.signal)
          .maybeSingle();
        if (controller.signal.aborted) return;
        if (
          error ||
          (data &&
            (!isSupportedManualDrawingStore(data.drawings) ||
              typeof data.revision !== "string"))
        )
          throw Error("Backup read failed");
        setBackup(data);
        setLoaded(true);
      } catch {
        if (!controller.signal.aborted) setMessage(errorMessage);
      }
    })();
    return () => controller.abort();
  }, [userId, retry, errorMessage]);

  async function write(kind: "SAVE" | "DELETE") {
    if (!client || inFlight.current || !loaded) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    setDeleteArmed(false);
    try {
      if (kind === "DELETE") {
        if (!backup) return;
        const { data, error } = await client
          .from("vc_chart_drawing_backups")
          .delete()
          .eq("user_id", userId)
          .eq("revision", backup.revision)
          .select("revision")
          .maybeSingle();
        if (error || !data) {
          setMessage(conflictMessage);
          return;
        }
        setBackup(null);
        setMessage(ru ? "Облачная копия удалена." : "Cloud backup removed.");
        return;
      }
      const drawings = deviceDrawings();
      if (!drawings.length) {
        setMessage(
          ru
            ? "На устройстве пока нет рисунков."
            : "This device has no drawings to back up.",
        );
        return;
      }
      const revision = crypto.randomUUID();
      const table = client.from("vc_chart_drawing_backups");
      const request = backup
        ? table
            .update({ drawings, revision })
            .eq("user_id", userId)
            .eq("revision", backup.revision)
        : table.insert({ user_id: userId, drawings, revision });
      const { data, error } = await request.select("revision").maybeSingle();
      if (error || !data) {
        setMessage(conflictMessage);
        return;
      }
      setBackup({ drawings, revision });
      setMessage(ru ? "Рисунки сохранены." : "Drawings backed up.");
    } catch {
      setMessage(errorMessage);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function restore() {
    if (!backup || !loaded) return;
    setDeleteArmed(false);
    try {
      const merged = mergeDrawingBackup(deviceDrawings(), backup.drawings);
      if (!merged) {
        setMessage(
          ru
            ? "Версии рисунков конфликтуют или превышен лимит."
            : "Drawing versions conflict or the storage limit would be exceeded.",
        );
        return;
      }
      window.localStorage.setItem(DEVICE_DRAWING_KEY, JSON.stringify(merged));
      setMessage(
        ru
          ? "Рисунки добавлены на это устройство."
          : "Drawings added to this device.",
      );
    } catch {
      setMessage(errorMessage);
    }
  }

  return (
    <section
      className="vc76-sync"
      aria-label={ru ? "Резервная копия рисунков" : "Drawing backup"}
    >
      <h3>{ru ? "Резервная копия рисунков" : "Drawing backup"}</h3>
      <p>
        {ru
          ? "Сохранение заменяет облачную копию рисунками этого устройства."
          : "Saving replaces your cloud backup with the drawings on this device."}
        {backup && loaded ? " · " + backup.drawings.length : ""}
      </p>
      <div className="vc76-sync-actions">
        <button
          type="button"
          disabled={busy || !loaded}
          onClick={() => void write("SAVE")}
        >
          <CloudUpload size={16} />
          {ru ? "Сохранить рисунки" : "Back up drawings"}
        </button>
        <button
          type="button"
          disabled={busy || !loaded || !backup}
          onClick={restore}
        >
          <CloudDownload size={16} />
          {ru ? "Объединить с копией" : "Restore and merge"}
        </button>
        <button
          type="button"
          disabled={busy || !client}
          onClick={() => setRetry((value) => value + 1)}
        >
          {ru ? "Обновить статус" : "Refresh status"}
        </button>
        {backup && loaded && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (deleteArmed) void write("DELETE");
              else setDeleteArmed(true);
            }}
          >
            <Trash2 size={14} />
            {deleteArmed
              ? ru
                ? "Подтвердить удаление"
                : "Confirm removal"
              : ru
                ? "Удалить копию"
                : "Remove backup"}
          </button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
