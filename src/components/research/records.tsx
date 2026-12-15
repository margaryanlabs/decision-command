import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { utc } from "@/domain/veto-research-context";
import { useResearchSession, type StudyRecord } from "./session";
export function downloadStudy(record: StudyRecord) {
  const blob = new Blob(
    [JSON.stringify({ schema: "veto.research-export/1", ...record }, null, 2)],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "VETO-" + record.created + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export function StudySave({ ru, decision = false }: { ru: boolean; decision?: boolean }) {
  const [state, set] = useResearchSession(),
    [open, show] = useState(false),
    [saved, done] = useState(false);
  const router = useRouter();
  const t = (en: string, rus: string) => (ru ? rus : en);
  const { snapshot: s } = state;
  if (!s) return null;
  const title = decision
    ? t("Save hypothesis", "Сохранить гипотезу")
    : t("Save research", "Сохранить исследование");
  return (
    <section className="vi-record">
      {!open && (
        <button
          type="button"
          data-new-study={decision ? "hypothesis" : "research"}
          onClick={() => {
            show(true);
            done(false);
          }}
        >
          {title}
        </button>
      )}
      {open && (
        <form
          data-study-entry
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const field = (name: string) =>
              String(fd.get(name) ?? "")
                .trim()
                .slice(0, 320);
            const hypothesis = {
              condition: field("condition"),
              confirm: field("confirm"),
              invalidate: field("invalidate"),
              horizon: field("horizon"),
            };
            if (!field("title") || (decision && Object.values(hypothesis).some((v) => !v))) return;
            const record: StudyRecord = {
              id: crypto.randomUUID(),
              title: field("title"),
              snapshot: s,
              created: Date.now(),
              notes: [...state.notes],
              ...(decision ? { hypothesis } : {}),
            };
            set((old) =>
              old.snapshot !== s || old.library.length >= 30
                ? old
                : { ...old, library: [record, ...old.library] },
            );
            show(false);
            done(true);
          }}
        >
          <label>
            {t("Title", "Название")}
            <input
              required
              pattern={".*\\S.*"}
              name="title"
              maxLength={80}
              defaultValue={s.market.base + " · " + s.interval + " · " + utc(s.cutoff - 1)}
            />
          </label>
          {decision &&
            [
              ["condition", t("Condition", "Условие")],
              ["confirm", t("Confirmation", "Подтверждение")],
              ["invalidate", t("Invalidation", "Опровержение")],
              ["horizon", t("Horizon", "Горизонт")],
            ].map(([name, label]) => (
              <label key={name}>
                {label}
                <input required pattern={".*\\S.*"} name={name} maxLength={320} />
              </label>
            ))}
          <small>
            {t(
              "This tab only. No monitoring. Export before reloading.",
              "Только в этой вкладке. Без мониторинга. Экспортируйте перед перезагрузкой.",
            )}
          </small>
          {state.library.length >= 30 && (
            <p role="alert">
              {t(
                "30 files. Export and remove a record first.",
                "30 записей. Экспортируйте и удалите запись.",
              )}
            </p>
          )}
          <button type="submit" disabled={state.library.length >= 30}>
            {t("Save to Library", "Сохранить в библиотеку")}
          </button>
          <button type="button" onClick={() => show(false)}>
            {t("Cancel", "Отмена")}
          </button>
        </form>
      )}
      {saved && (
        <button
          data-open-library
          type="button"
          onClick={() => router.history.push("/veto-ai?library=1" + (ru ? "&lang=ru" : ""))}
        >
          {t("Saved · open Library", "Сохранено · открыть библиотеку")} ↗
        </button>
      )}
    </section>
  );
}
export function StudyLibrary({ ru, onOpen }: { ru: boolean; onOpen: () => void }) {
  const [state, set] = useResearchSession(),
    [search, type] = useState("");
  const t = (en: string, rus: string) => (ru ? rus : en);
  const matches = state.library.filter((item) =>
    (item.title + " " + item.snapshot.market.coin)
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  );
  return (
    <section data-library className="vi-library">
      <strong>
        {t("Library", "Библиотека")} · {state.library.length}
      </strong>
      <small>
        {t(
          "Local to this tab. Export before reloading.",
          "В этой вкладке. Экспортируйте до перезагрузки.",
        )}
      </small>
      <input
        type="search"
        aria-label={t("Search library", "Поиск в библиотеке")}
        placeholder={t("Search", "Поиск")}
        value={search}
        onChange={(e) => type(e.target.value)}
      />
      {!matches.length && <small>{t("No matching studies", "Исследований нет")}</small>}
      {matches.map((r) => (
        <details key={r.id}>
          <summary>
            {r.title} · {r.hypothesis ? t("Hypothesis", "Гипотеза") : t("Research", "Исследование")}
          </summary>
          <small>
            {r.snapshot.market.venue} · {r.snapshot.market.coin} · {r.snapshot.interval} ·{" "}
            {utc(r.snapshot.cutoff - 1)}
          </small>
          {r.hypothesis && (
            <dl>
              {Object.values(r.hypothesis).map((v, i) => (
                <div key={i}>
                  <dt>
                    {
                      (ru
                        ? ["Условие", "Подтверждение", "Опровержение", "Горизонт"]
                        : ["Condition", "Confirmation", "Invalidation", "Horizon"])[i]
                    }
                  </dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <button
            onClick={() => {
              set({ ...state, snapshot: r.snapshot, notes: r.notes, resume: false, draft: "" });
              onOpen();
            }}
          >
            {t("Open research", "Открыть исследование")}
          </button>
          <button onClick={() => downloadStudy(r)}>JSON ↓</button>
          <button
            onClick={() => {
              const name = window
                .prompt(t("Rename", "Переименовать"), r.title)
                ?.trim()
                .slice(0, 80);
              if (name)
                set({
                  ...state,
                  library: state.library.map((item) => (item === r ? { ...r, title: name } : item)),
                });
            }}
          >
            {t("Rename", "Переименовать")}
          </button>
          <button
            onClick={() => {
              if (window.confirm(t("Delete this record?", "Удалить эту запись?")))
                set({ ...state, library: state.library.filter((item) => item !== r) });
            }}
          >
            {t("Delete", "Удалить")}
          </button>
        </details>
      ))}
    </section>
  );
}
