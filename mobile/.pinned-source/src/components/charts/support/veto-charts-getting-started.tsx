import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, ChartCandlestick, FlaskConical } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import "./veto-support-center.css";

const storageKey = "veto-charts-getting-started-v1";
const steps = [
  {
    id: "chart", href: "/veto-charts", icon: ChartCandlestick,
    en: ["Open a market", "Pick a venue and timeframe. Check the source and timestamp of the latest closed candle.", "Open Charts"],
    ru: ["Откройте рынок", "Выберите площадку и таймфрейм. Проверьте источник и время последней закрытой свечи.", "Открыть график"],
  },
  {
    id: "evidence", href: "/support?article=wait-evidence", icon: BookOpen,
    en: ["Read a decision", "Open Evidence to find the observations behind WAIT and the condition that would change it.", "Read the guide"],
    ru: ["Разберите решение", "В разделе «Доказательства» найдите причину WAIT и условие, при котором статус изменится.", "Читать инструкцию"],
  },
  {
    id: "paper", href: "/charts-bots", icon: FlaskConical,
    en: ["Explore Paper Trading", "Review strategies, virtual capital and the simulation ledger before preparing a run.", "Open VETO Bots"],
    ru: ["Изучите Paper Trading", "Посмотрите стратегии, виртуальный капитал и журнал симуляции перед подготовкой запуска.", "Открыть VETO Bots"],
  },
] as const;

export function VetoChartsGettingStarted() {
  const { locale } = useI18n();
  const lang = locale === "ru" ? "ru" : "en";
  const ru = lang === "ru";
  const [visited, setVisited] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved)) setVisited(steps.filter(step => saved.includes(step.id)).map(step => step.id));
    } catch { /* The guide is available without browser storage. */ }
  }, []);

  function update(next: string[]) {
    setVisited(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Retain progress for this session. */ }
  }
  return <main className="vc-help vc-help-guide" lang={lang}>
    <div className="vc-help-wrap">
      <header className="vc-help-intro">
        <h1>{ru ? "Первые шаги в Charts" : "Getting started in Charts"}</h1>
        <p>{ru ? "От первого графика до проверки гипотезы на виртуальном капитале." : "Go from your first chart to exploring a hypothesis on virtual capital."}</p>
      </header>
      <div className="vc-help-desk-heading">
        <p role="status">{ru ? "Открыто шагов" : "Steps opened"} · {visited.length} / {steps.length}</p>
        {!!visited.length && <button className="vc-help-action" type="button" onClick={() => update([])}>{ru ? "Сбросить прогресс" : "Reset progress"}</button>}
      </div>
      <ol className="vc-help-guide-grid">{steps.map(({ id, href, icon: Icon, [lang]: [title, body, action] }) => <li key={id} className="vc-help-contact">
        <Icon size={21} aria-hidden="true"/><h2>{title}</h2><p>{body}</p>
        <a className="vc-help-action" onClick={() => update([...new Set([...visited, id])])} href={localizedPublicHref(href, lang)}>{action}<ArrowRight size={15}/></a>
      </li>)}</ol>
      <footer className="vc-help-footer"><a href={localizedPublicHref("/support", lang)}>{ru ? "Открыть VETO Assist" : "Open VETO Assist"}</a></footer>
    </div>
  </main>;
}
