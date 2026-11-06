import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Check, Command, Search, X } from "lucide-react";
import {
  searchChartCommands,
  type ChartSearchableCommand,
} from "@/domain/chart-command-search";

export type VetoPaletteAction = ChartSearchableCommand & {
  execute: () => void;
  active?: boolean;
};
export function VetoChartsCommandPalette({
  open, ru, actions, onClose,
}: {
  open: boolean;
  ru: boolean;
  actions: VetoPaletteAction[];
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const matches = useMemo(
    () => searchChartCommands(actions, query, ru), [actions, query, ru],
  );
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement
      ? document.activeElement : null;
    setQuery("");
    setCursor(0);
    inputRef.current?.focus();
    // Focus must return to the actual origin, not always the desktop trigger.
    return () => { if (previous?.isConnected) previous.focus(); };
  }, [open]);
  useEffect(() => {setCursor(0);}, [query]);
  const activate = (action: VetoPaletteAction) => {
    onClose();
    action.execute();
  };
  const groups: Record<ChartSearchableCommand["group"], string> = ru
    ? {market:"РЫНОК",timeframe:"ИНТЕРВАЛ",workspace:"РАБОЧАЯ ОБЛАСТЬ",
        research:"ИССЛЕДОВАНИЕ",appearance:"ОФОРМЛЕНИЕ"}
    : {market:"MARKET",timeframe:"TIMEFRAME",workspace:"WORKSPACE",
        research:"RESEARCH",appearance:"APPEARANCE"};
  const onKeys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault(); event.stopPropagation(); onClose(); return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((value) => Math.max(0, Math.min(matches.length-1, value+1)));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault(); setCursor((value) => Math.max(0,value-1)); return;
    }
    if (event.key === "Enter" && event.target === inputRef.current) {
      // Native Enter on the Close button or a focused option must keep
      // its own semantics, rather than launching whichever option is hovered.
      event.preventDefault();
      const command = matches[cursor];
      if (command) activate(command);
      return;
    }
    if (event.key === "Tab") {
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])',
      ) ?? []).filter((node) => node.getClientRects().length > 0);
      if (!focusable.length) return;
      const first=focusable[0], last=focusable[focusable.length-1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    }
  };
  if (!open) return null;
  return (
    <div className="v26-palette-backdrop" data-v26-palette-overlay
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}>
      <section ref={dialogRef} className="v26-palette" role="dialog"
        aria-modal="true" aria-labelledby="v26-palette-title"
        aria-describedby="v26-palette-hint" onKeyDown={onKeys}>
        <header className="v26-palette-head">
          <span className="v26-palette-kicker"><Command size={14} aria-hidden="true"/>
            VETO / COMMAND</span>
          <button type="button" className="v26-palette-close"
            onClick={onClose} aria-label={ru ? "Закрыть быстрый поиск" : "Close quick search"}>
            <X size={17}/>
          </button>
        </header>
        <h2 id="v26-palette-title">{ru ? "Быстрый переход" : "Quick navigation"}</h2>
        <div className="v26-palette-search">
          <Search size={18} aria-hidden="true"/>
          <input ref={inputRef} type="search" autoComplete="off"
            role="combobox" aria-autocomplete="list" aria-expanded={true}
            value={query} onChange={(event) => setQuery(event.target.value)}
            aria-label={ru ? "Найти команду" : "Find a command"}
            aria-controls="v26-palette-results"
            aria-activedescendant={matches[cursor]
              ? "v26-action-" + matches[cursor].id : undefined}
            placeholder={ru ? "BTC, 4h, сценарии, Ask VETO…" : "BTC, 4h, scenarios, Ask VETO…"}
          />
          <kbd>ESC</kbd>
        </div>
        <div className="v26-palette-results" id="v26-palette-results"
          role="listbox" aria-label={ru ? "Доступные команды" : "Available commands"}>
          {matches.length === 0 && <p className="v26-palette-empty">
            {ru ? "Команда не найдена. Попробуйте название рынка или раздела." :
              "No matching command. Try a market or section name."}</p>}
          {matches.map((action,index) => (
            <button type="button" key={action.id}
              role="option" id={"v26-action-"+action.id}
              className="v26-palette-option" aria-selected={cursor===index}
              data-v26-action={action.id}
              onMouseEnter={() => setCursor(index)}
              onClick={() => activate(action)}>
              <span className="v26-palette-option-label">
                <small>{groups[action.group]}</small>
                <strong>{ru ? action.labelRu : action.labelEn}</strong>
              </span>
              {action.active
                ? <span className="v26-palette-active"><Check size={13}/>{ru?"Текущий":"Current"}</span>
                : <ArrowRight size={15} aria-hidden="true"/>}
            </button>
          ))}
        </div>
        <footer className="v26-palette-foot" id="v26-palette-hint">
          <span>{ru ? "↑ ↓ выбор · Enter открыть · Esc закрыть" :
            "↑ ↓ navigate · Enter select · Esc close"}</span>
          <span>{ru ? "Только локальная навигация" : "Navigation only"}</span>
        </footer>
      </section>
    </div>
  );
}
