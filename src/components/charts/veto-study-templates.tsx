import { useState } from "react";
import { readChartStudies, type ChartStudy } from "@/domain/chart-studies";

type Template = { name: string; studies: ChartStudy[] };
function readTemplates(raw: string | null): Template[] {
  if (!raw || raw.length > 64000) return [];
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries)) return [];
  return entries
    .slice(0, 20)
    .flatMap((v) =>
      typeof v?.name === "string" && v.name.length <= 40 && Array.isArray(v.studies)
        ? [{ name: v.name, studies: readChartStudies(v.studies) }]
        : [],
    );
}

// Chart preferences only. Never copy an asset, account, drawing or research into a template.
export function StudyTemplates({
  ru,
  studies,
  onChange,
  owner,
}: {
  ru: boolean;
  studies: ChartStudy[];
  owner: string | null;
  onChange: (studies: ChartStudy[]) => void;
}) {
  const key = "veto:studies:v1:" + owner;
  const [error, fail] = useState(false);
  const [templates, write] = useState<Template[]>(() => {
    try {
      return owner ? readTemplates(localStorage.getItem(key)) : [];
    } catch {
      return [];
    }
  });
  const [title, setTitle] = useState("");
  const name = title.trim();
  const ok = name && !templates.some((t) => t.name === name);
  function update(next: Template[]) {
    try {
      if (owner) localStorage.setItem(key, JSON.stringify(next));
      write(next);
      setTitle("");
      fail(false);
    } catch {
      fail(true);
    }
  }
  return (
    <details className="vi-templates">
      <summary>
        {ru ? "Шаблоны" : "Templates"} ·{" "}
        {owner
          ? ru
            ? "На устройстве"
            : "On device"
          : ru
            ? "В этом окне настроек"
            : "This settings session"}
      </summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ok && templates.length < 20)
            update([...templates, { name, studies: readChartStudies(studies) }]);
        }}
      >
        <input
          aria-label={ru ? "Название шаблона" : "Template name"}
          value={title}
          maxLength={40}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button type="submit" disabled={!ok || templates.length >= 20}>
          {ru ? "Сохранить" : "Save"}
        </button>
        <button type="button" onClick={() => onChange([])}>
          {ru ? "Без индикаторов" : "Clean chart"}
        </button>
      </form>
      {templates.map((t, i) => (
        <div key={t.name}>
          <button type="button" onClick={() => onChange(readChartStudies(t.studies))}>
            {t.name} · {t.studies.length}
          </button>
          <button
            type="button"
            disabled={!ok}
            onClick={() => update(templates.map((p, j) => (i === j ? { ...p, name } : p)))}
          >
            {ru ? "Переименовать" : "Rename"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm((ru ? "Удалить шаблон " : "Delete template ") + t.name + "?"))
                update(templates.filter((item) => item !== t));
            }}
          >
            {ru ? "Удалить" : "Delete"}
          </button>
        </div>
      ))}
      {error && <p role="alert">{ru ? "Сохранение недоступно" : "Storage unavailable"}</p>}
    </details>
  );
}
