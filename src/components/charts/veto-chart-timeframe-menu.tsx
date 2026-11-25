import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Check, Star, X } from "lucide-react";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import type { ExtendedInterval } from "@/domain/chart-extended-view";
import {
  DEFAULT_TIMEFRAME_FAVORITES, TIMEFRAME_FAVORITES_KEY, TERMINAL_TIMEFRAMES,
  normalizeTimeframeFavorites, quickTimeframes, timeframeLabel, toggleTimeframeFavorite,
} from "@/domain/chart-timeframe-preferences";
import "./veto-chart-timeframe-menu.css";

export function VetoChartTimeframeMenu({ ru, interval, disabled = false, onChange, extended = [], onExtended }: {
  ru: boolean; interval: AutoChartInterval; disabled?: boolean;
  onChange: (interval: AutoChartInterval) => void;
  extended?: readonly ExtendedInterval[]; onExtended?: (interval: ExtendedInterval) => void;
}) {
  const [favorites, setFavorites] = useState<AutoChartInterval[]>([...DEFAULT_TIMEFRAME_FAVORITES]);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useEffect(() => {
    try { setFavorites(normalizeTimeframeFavorites(JSON.parse(localStorage.getItem(TIMEFRAME_FAVORITES_KEY) ?? "null"))); }
    catch { /* Device preferences are optional. */ }
  }, []);
  const close = (restore: boolean) => {
    setOpen(false);
    if (restore) trigger.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => menu.current?.querySelector<HTMLButtonElement>('[data-tf-choice][aria-pressed="true"]')?.focus({ preventScroll: true }));
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  const choose = (tf: AutoChartInterval, restore: boolean) => {
    if (disabled) return;
    if (tf !== interval) onChange(tf);
    if (open) close(restore);
  };
  const favorite = (tf: AutoChartInterval) => {
    const next = toggleTimeframeFavorite(favorites, tf);
    setFavorites(next);
    try { localStorage.setItem(TIMEFRAME_FAVORITES_KEY, JSON.stringify(next)); } catch { /* optional */ }
  };
  const groups = [
    { label: ru ? "Минуты" : "Minutes", values: TERMINAL_TIMEFRAMES.filter(tf => tf.endsWith("m")) },
    { label: ru ? "Часы" : "Hours", values: TERMINAL_TIMEFRAMES.filter(tf => tf.endsWith("h")) },
    { label: ru ? "Дни" : "Days", values: TERMINAL_TIMEFRAMES.filter(tf => tf.endsWith("d")) },
  ];
  return <div className="v10-timeframes v18-intervals vcp-timeframes" ref={root} role="group"
    aria-label={ru ? "Таймфрейм" : "Timeframe"} data-vcp-timeframes>
    <div className="vcp-tf-quick">
      {quickTimeframes(favorites, interval).map(tf => <button key={tf} type="button"
        disabled={disabled} aria-pressed={interval === tf} onClick={() => choose(tf, false)}>
        {timeframeLabel(tf)}
      </button>)}
    </div>
    <button type="button" className="vcp-tf-trigger" ref={trigger} disabled={disabled}
      aria-label={ru ? "Выбрать таймфрейм" : "Choose timeframe"} aria-expanded={open} aria-controls={menuId}
      onClick={() => setOpen(value => !value)}>
      <span className="vcp-tf-current">{timeframeLabel(interval)}</span><ChevronDown size={14} aria-hidden="true"/>
    </button>
    {open && <div className="vcp-tf-menu" id={menuId} ref={menu} role="group"
      aria-label={ru ? "Доступные интервалы" : "Available intervals"}
      onKeyDown={event => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        const buttons = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("[data-tf-choice]") ?? []);
        if (!buttons.length || !buttons.includes(event.target as HTMLButtonElement)) return;
        event.preventDefault();
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 :
          Math.max(0, Math.min(buttons.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
        buttons[next]?.focus();
      }}>
      <header><strong>{ru ? "Таймфреймы" : "Timeframes"}</strong>
        <button type="button" aria-label={ru ? "Закрыть" : "Close"} onClick={() => close(true)}><X size={17}/></button>
      </header>
      {groups.map(group => <section key={group.label} aria-label={group.label}>
        <h3>{group.label}</h3>
        {group.values.map(tf => <div className="vcp-tf-row" key={tf}>
          <button type="button" data-tf-choice aria-pressed={interval === tf}
            onClick={() => choose(tf, true)}>
            <span>{timeframeLabel(tf)}</span>
            {interval === tf && <Check size={15} aria-hidden="true"/>}
          </button>
          <button type="button" className="vcp-tf-star" aria-pressed={favorites.includes(tf)}
            aria-label={(favorites.includes(tf) ? (ru ? "Убрать из избранного: " : "Remove favorite: ") :
              (ru ? "В избранное: " : "Add favorite: ")) + timeframeLabel(tf)}
            onClick={() => favorite(tf)}><Star size={16} fill={favorites.includes(tf) ? "currentColor" : "none"}/></button>
        </div>)}
      </section>)}
      {!!extended.length && onExtended && <section aria-label={ru?"Расширенные интервалы":"Extended intervals"}>
        <h3>{ru?"Расширенные · наблюдение":"Extended · observation"}</h3>
        {extended.map(tf=><div key={tf} className="vcp-tf-row">
          <button type="button" data-tf-choice onClick={()=>{close(false);onExtended(tf);}}>{tf}</button>
        </div>)}
      </section>}
      <footer>{ru ? "Отметьте избранное. На панели — до трёх интервалов, включая текущий." : "Star favorites. The quick bar shows up to three intervals, including the current one."}</footer>
    </div>}
  </div>;
}
