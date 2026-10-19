import { useEffect, useState } from "react";
import { ArrowDownRight, Check, X } from "lucide-react";
import type { GenesisPersonalStar } from "./genesis-your-star";

/**
 * Private, skippable local animation. The visual does NOT claim that anyone
 * has joined a paid collection or reserved a public identity.
 */
export function GenesisStarCeremony({
  star, sequence, ru, onClose,
}: {
  star: GenesisPersonalStar | null;
  sequence: number;
  ru: boolean;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<"birth" | "revealed">("birth");

  useEffect(() => {
    if (!star || sequence === 0) return;
    setStage("birth");
    const reveal = window.setTimeout(() => setStage("revealed"), 2500);
    const done = window.setTimeout(onClose, 6100);
    return () => { window.clearTimeout(reveal); window.clearTimeout(done); };
  }, [sequence, star, onClose]);

  if (!star || sequence === 0) return null;

  return <div className={"vg-ceremony " + (stage === "revealed" ? "vg-ceremony-revealed" : "vg-ceremony-birth")}
    role="status" aria-live="polite" aria-label={ru ? "Появилась твоя звезда — личный предпросмотр" : "Your star is born — private preview"}>
    <div className="vg-ceremony-night" aria-hidden="true"/>
    <div className="vg-ceremony-horizon" aria-hidden="true"/>
    <div className="vg-ceremony-symbol" aria-hidden="true">
      <div className="vg-ceremony-wave vg-ceremony-wave-a"/>
      <div className="vg-ceremony-wave vg-ceremony-wave-b"/>
      <div className="vg-ceremony-wave vg-ceremony-wave-c"/>
      <div className="vg-ceremony-light"/>
    </div>
    <div className="vg-ceremony-content">
      <span className="vg-ceremony-kicker">VETO GENESIS / YOUR STAR</span>
      <h2>{ru ? "И вот загорелась ещё одна мысль." : "And another thought begins to shine."}</h2>
      <p>{ru
        ? "Это твой личный предпросмотр. Поделись идеей — но не путай её с зарегистрированным местом."
        : "A private preview of your idea, not a registered place in the collection."}</p>
      <div className="vg-ceremony-receipt"><Check size={14}/>
        {ru ? "Твоя звезда теперь видна на сфере" : "Your star is now visible on the globe"}
      </div>
    </div>
    <button type="button" className="vg-ceremony-skip" onClick={onClose}
      aria-label={ru ? "Закрыть анимацию" : "Dismiss animation"}>
      <X size={15}/>{ru ? "Пропустить" : "Skip"}
    </button>
    <a href="#genesis-motion" className="vg-ceremony-next" onClick={onClose}>
      {ru ? "Создать историю" : "Make your story"} <ArrowDownRight size={15}/>
    </a>
  </div>;
}
