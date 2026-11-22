/** HELIX Decision Theatre V1.2: sandboxed illustrative stages, no trading or identity effects. */
import { useEffect, useRef, useState } from "react";
import { VetoHelixOriginalMark } from "./veto-helix-original-mark";
import "./veto-helix-decision-theatre.css";

export function VetoHelixDecisionTheatre({ ru }: { ru: boolean }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(1020);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      if (!event.data || typeof event.data !== "object") return;
      if (event.data.type !== "VETO_HELIX_THEATRE_HEIGHT") return;
      const next = event.data.height;
      if (typeof next !== "number" || !Number.isFinite(next)) return;
      setHeight(Math.max(500, Math.min(2400, Math.ceil(next) + 2)));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return <section id="inside-helix" className="vhdt-section" aria-labelledby="vhdt-title">
    <div className="vhdt-intro">
      <div>
        <p className="vhdt-eyebrow">
          <VetoHelixOriginalMark />
          <span>HELIX PRIVATE</span>
          <span className="vhdt-eyebrow-divider" aria-hidden="true" />
          <span>{ru ? "АРХИТЕКТУРА РЕШЕНИЯ" : "DECISION ARCHITECTURE"}</span>
        </p>
        <h2 id="vhdt-title">{ru ? "Посмотрите, как HELIX принимает решение." : "Watch a decision earn its way through."}</h2>
      </div>
      <p className="vhdt-summary">{ru
        ? "От рыночных данных и конкурирующих гипотез — через независимый Risk Firewall к разрешённому действию или WAIT. Каждое решение оставляет след."
        : "From market evidence and competing hypotheses through an independent Risk Firewall. A decision may proceed — or be stopped at WAIT. Every outcome stays traceable."
      }</p>
    </div>
    <div className="vhdt-viewport" data-theatre-v="1.2">
      <iframe
        ref={frameRef}
        key={ru ? "ru" : "en"}
        title={ru ? "Интерактивная демонстрация решений HELIX" : "Interactive HELIX decision walkthrough"}
        src={`/helix-decision-theatre/index.html?embed=1&lang=${ru ? "ru" : "en"}`}
        sandbox="allow-scripts"
        referrerPolicy="same-origin"
        loading="lazy"
        style={{ height }}
      />
    </div>
    <p className="vhdt-disclaimer">{ru
      ? "Интерактивная иллюстрация архитектуры, не живой торговый сигнал. Нет реальных заявок, цен или подключения бирж."
      : "Interactive architecture illustration, not a live trading signal. No real orders, quotes or exchange connections."
    }</p>
  </section>;
}