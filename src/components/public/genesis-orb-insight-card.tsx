import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, BookOpenText, Check, Compass, Copy, Download, Lightbulb, Share2, X } from "lucide-react";
import { beginGenesisStoryDownload, shareGenesisStoryImage } from "./genesis-story-delivery";
import { exportGenesisQuoteCard } from "./genesis-quote-art";
import type { GenesisMind } from "./genesis-orb-minds";

/**
 * Each thought is an editorial interpretation, not a verified direct quotation.
 * A cinematic quotation layout never substitutes for attribution to original sources.
 */
export function GenesisOrbInsightCard({
  mind, ru, index, total, onClose, onPrev, onNext,
}: {
  mind: GenesisMind; ru: boolean; index: number; total: number;
  onClose: () => void; onPrev: () => void; onNext: () => void;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const [view, setView] = useState<"principle" | "meaning">("principle");
  const [copied, setCopied] = useState(false);
  const [exportStatus, setExportStatus] = useState<"idle" | "saving" | "saved" | "shared" | "error">("idle");
  const [shareAvailable, setShareAvailable] = useState(false);
  const [readyArtwork, setReadyArtwork] = useState<{id:string;language:"ru"|"en";blob:Blob}|null>(null);

  useEffect(() => { setView("principle"); setCopied(false); setExportStatus("idle"); }, [mind.id]);

  useEffect(() => {
    setShareAvailable(typeof navigator!=="undefined" && typeof navigator.share==="function");
  }, []);

  useEffect(() => {
    let alive=true;
    const language=ru?"ru":"en";
    setReadyArtwork(null);
    // Pre-render before pressing Share, so Web Share is called directly in the
    // user gesture instead of after an async canvas.toBlob boundary.
    exportGenesisQuoteCard(mind,language).then(blob=>{
      if(alive)setReadyArtwork({id:mind.id,language,blob});
    }).catch(()=>{
      // Local PNG export remains available for an explicit user retry.
    });
    return ()=>{alive=false;};
  },[mind.id,ru]);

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
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = priorOverflow;
      previous?.focus();
    };
  }, [onClose]);

  const categoryNames: Record<GenesisMind["category"], [string,string]> = {
    trader: ["ТРЕЙДЕР", "TRADER"], investor: ["ИНВЕСТОР", "INVESTOR"],
    risk: ["РИСК И РЕШЕНИЯ", "RISK THINKER"], macro: ["МАКРО", "MACRO"],
  };

  async function copyThought() {
    try {
      await navigator.clipboard.writeText(
        `${mind.name} — ${mind.principle[ru ? "ru" : "en"]}\n\n${ru ? "Редакционная интерпретация VETO, не дословная цитата." : "VETO editorial interpretation, not a verbatim quotation."}`
      );
      setCopied(true);
    } catch { setCopied(false); }
  }

  const filename="veto-genesis-"+mind.id+"-"+(ru?"ru":"en")+".png";
  const freshArtwork=readyArtwork?.id===mind.id && readyArtwork.language===(ru?"ru":"en")
    ? readyArtwork.blob : null;

  async function downloadThought() {
    if(exportStatus==="saving") return;
    setExportStatus("saving");
    try {
      const blob=freshArtwork??await exportGenesisQuoteCard(mind,ru?"ru":"en");
      beginGenesisStoryDownload(blob,filename);
      setExportStatus("saved");
    }catch{
      setExportStatus("error");
    }
  }

  async function shareThought() {
    if(exportStatus==="saving" || !freshArtwork)return;
    setExportStatus("saving");
    try{
      const outcome=await shareGenesisStoryImage(freshArtwork,filename,"VETO Genesis — "+mind.name);
      setExportStatus(outcome==="shared"?"shared":outcome==="downloaded"?"saved":"idle");
    }catch{
      setExportStatus("error");
    }
  }

  if (typeof document === "undefined") return null;
  return createPortal(<>
    <button className="vg-mind-scrim vg-mind-dossier-scrim" type="button" tabIndex={-1} onClick={onClose}
      aria-label={ru ? "Закрыть карточку" : "Close card"} />
    <aside className="vg-mind-card vg-mind-dossier" ref={dialogRef} role="dialog" aria-modal="true"
      aria-label={(ru ? "Принцип: " : "Principle: ") + mind.name}>
      <div className="vg-mind-ambient" aria-hidden="true"><span/><span/><span/></div>
      <div className="vg-mind-card-top">
        <div className="vg-mind-edition"><Compass size={13}/> VETO / THE MINDS ARCHIVE</div>
        <button type="button" className="vg-mind-close" onClick={onClose}
          aria-label={ru ? "Закрыть" : "Close"}><X size={18}/></button>
      </div>
      <div className="vg-mind-index">{String(index + 1).padStart(2,"0")} / {String(total).padStart(2,"0")} <span>EDITORIAL CONSTELLATION</span></div>
      <div className="vg-mind-dossier-icon" aria-hidden="true"><span>✦</span></div>
      <h3>{mind.name}</h3>
      <div className="vg-mind-subtitle">{mind.role[ru ? "ru" : "en"]} <span>·</span> {categoryNames[mind.category][ru ? 0 : 1]}</div>

      <div className="vg-mind-tabs" role="tablist" aria-label={ru ? "Режим мысли" : "Insight view"}>
        <button type="button" role="tab" id="vg-mind-tab-principle" aria-selected={view === "principle"}
          aria-controls="vg-mind-view" onClick={() => setView("principle")}><BookOpenText size={14}/>{ru ? "Принцип" : "Principle"}</button>
        <button type="button" role="tab" id="vg-mind-tab-meaning" aria-selected={view === "meaning"}
          aria-controls="vg-mind-view" onClick={() => setView("meaning")}><Lightbulb size={14}/>{ru ? "Смысл" : "Meaning"}</button>
      </div>
      <div className="vg-mind-view" id="vg-mind-view" role="tabpanel"
        aria-labelledby={view === "principle" ? "vg-mind-tab-principle" : "vg-mind-tab-meaning"} key={mind.id + view}>
        {view === "principle" ?
          <div className="vg-mind-principle-scene">
            <span className="vg-mind-quote-glyph" aria-hidden="true">“</span>
            <blockquote className="vg-mind-principle">{mind.principle[ru ? "ru" : "en"]}</blockquote>
            <p className="vg-mind-scene-caption">{ru ? "МЫСЛЬ · РЕДАКЦИОННЫЙ ПЕРЕСКАЗ" : "A PRINCIPLE · EDITORIAL PARAPHRASE"}</p>
          </div>
          : <div className="vg-mind-meaning-scene">
            <span className="vg-label">{ru ? "КОНТЕКСТ" : "THE CONTEXT"}</span>
            <p>{mind.explanation[ru ? "ru" : "en"]}</p>
            <div className="vg-mind-veto-link">
              <span>WHY IT MATTERS TO VETO</span>
              <p>{mind.connection[ru ? "ru" : "en"]}</p>
            </div>
          </div>
        }
      </div>
      <p className="vg-mind-disclaimer">{ru
        ? "Редакционный пересказ инвестиционного подхода. Не дословная цитата и не участие этой персоны в VETO."
        : "An editorial summary of investment thinking, not a verbatim quote or a VETO endorsement."}</p>
      <div className="vg-mind-actions">
        <button type="button" className="vg-mind-copy" onClick={copyThought} aria-label={ru ? "Скопировать принцип" : "Copy principle"}>
          {copied ? <Check size={15}/> : <Copy size={15}/>}
          {copied ? (ru ? "Скопировано" : "Copied") : (ru ? "Сохранить мысль" : "Copy this thought")}
        </button>
        <button type="button" className="vg-mind-story-export" disabled={exportStatus==="saving"} onClick={downloadThought}>
          <Download size={15}/>
          {exportStatus==="saving"
            ? (ru?"Создание PNG…":"Creating PNG…")
            : (ru?"Карточка для Stories":"Story artwork 9:16")}
        </button>
        {shareAvailable&&<button type="button" className="vg-mind-native-share"
          disabled={!freshArtwork || exportStatus==="saving"} onClick={shareThought}>
          <Share2 size={15}/>
          {!freshArtwork?(ru?"Подготовка…":"Preparing…"):(ru?"Поделиться":"Share")}
        </button>}
      </div>
      <p className="vg-mind-export-feedback" role="status" aria-live="polite">
        {exportStatus==="saved" ? (ru?"Загрузка PNG началась. Файл можно отправить в Stories.":"PNG download started. You can use it in Stories.")
          : exportStatus==="shared" ? (ru?"Карточка передана через системное меню.":"Shared through your device.")
          : exportStatus==="error" ? (ru?"Не удалось сохранить или отправить изображение. Попробуй PNG.":"Sharing failed. Try downloading the PNG.")
          : ""}
      </p>
      <div className="vg-mind-controls">
        <button type="button" onClick={onPrev}><ArrowLeft size={17}/>{ru ? "Назад" : "Previous"}</button>
        <button type="button" onClick={onNext}>{ru ? "Следующий" : "Next"}<ArrowRight size={17}/></button>
      </div>
    </aside>
  </>, document.body);
}
