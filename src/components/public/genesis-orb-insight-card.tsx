import { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight, Compass, X } from "lucide-react";
import type { GenesisMind } from "./genesis-orb-minds";

export function GenesisOrbInsightCard({
  mind, ru, index, total, onClose, onPrev, onNext,
}: {
  mind: GenesisMind; ru: boolean; index: number; total: number;
  onClose: () => void; onPrev: () => void; onNext: () => void;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.querySelector<HTMLButtonElement>(".vg-mind-close")?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLButtonElement>("button:not([disabled])"));
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); previous?.focus(); };
  }, [onClose]);

  const categoryNames: Record<GenesisMind["category"], [string,string]> = {
    trader: ["ТРЕЙДЕР", "TRADER"], investor: ["ИНВЕСТОР", "INVESTOR"],
    risk: ["РИСК И РЕШЕНИЯ", "RISK THINKER"], macro: ["МАКРО", "MACRO"],
  };
  return <>
    <button className="vg-mind-scrim" type="button" tabIndex={-1} onClick={onClose}
      aria-label={ru ? "Закрыть карточку" : "Close card"} />
    <aside className="vg-mind-card" ref={dialogRef} role="dialog" aria-modal="true"
      aria-label={(ru ? "Принцип: " : "Principle: ") + mind.name}>
      <div className="vg-mind-card-top">
        <div className="vg-mind-edition"><Compass size={13}/> VOICES THAT SHAPED MARKETS</div>
        <button type="button" className="vg-mind-close" onClick={onClose}
          aria-label={ru ? "Закрыть" : "Close"}><X size={18}/></button>
      </div>
      <div className="vg-mind-index">{String(index + 1).padStart(2,"0")} / {String(total).padStart(2,"0")} <span>EDITORIAL CONSTELLATION</span></div>
      <h3>{mind.name}</h3>
      <div className="vg-mind-subtitle">{mind.role[ru ? "ru" : "en"]} <span>·</span> {categoryNames[mind.category][ru ? 0 : 1]}</div>
      <div className="vg-mind-principle">{mind.principle[ru ? "ru" : "en"]}</div>
      <p>{mind.explanation[ru ? "ru" : "en"]}</p>
      <div className="vg-mind-veto-link">
        <span>WHY IT MATTERS TO VETO</span>
        <p>{mind.connection[ru ? "ru" : "en"]}</p>
      </div>
      <p className="vg-mind-disclaimer">{ru
        ? "Редакционный пересказ инвестиционного подхода. Не дословная цитата и не участие этой персоны в VETO."
        : "An editorial summary of investment thinking, not a verbatim quote or a VETO endorsement."}</p>
      <div className="vg-mind-controls">
        <button type="button" onClick={onPrev}><ArrowLeft size={17}/>{ru ? "Назад" : "Previous"}</button>
        <button type="button" onClick={onNext}>{ru ? "Следующий" : "Next"}<ArrowRight size={17}/></button>
      </div>
    </aside>
  </>;
}
