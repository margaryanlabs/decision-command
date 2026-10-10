import { Link } from "@tanstack/react-router";
import { ArrowRight, FlaskConical, Scale, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import "@/public-proof.css";

export function PublicProofTeaser(){
  const {locale}=useI18n();const ru=locale==="ru";
  return <section className="veto-proof-teaser" aria-labelledby="public-proof-teaser-title">
    <div className="veto-proof-kicker"><ShieldCheck size={15}/> VETO / PROOF OF INTELLIGENCE</div>
    <div className="veto-proof-teaser-grid">
      <div><h2 id="public-proof-teaser-title">{ru?"Не верьте нам на слово. Проверяйте решения.":"Don't trust the story. Inspect the evidence."}</h2>
        <p>{ru?"Что записала модель? Чем всё закончилось? Лучше ли она простого Always Long, Short или Wait? Показываем сравнения и ограничения — даже когда они не в нашу пользу.":"What did the model record? How does it compare with fixed Always Long, Short and Wait baselines? We publish the limits and negative evidence, not just flattering charts."}</p>
        <div className="flex flex-wrap items-center gap-4"><Link to="/proof" className="veto-proof-primary">{ru?"Открыть доказательства":"Explore Proof of Intelligence"} <ArrowRight size={18}/></Link><Link to="/history-lab" className="veto-proof-secondary">H016–017 · {ru?"Исследовать причины решений":"Investigate Decision Causes"} <ArrowRight size={16}/></Link></div>
      </div>
      <div className="veto-proof-teaser-art" aria-hidden="true">
        <div><span>01</span><Scale size={24}/><b>BASELINES</b><small>LONG / SHORT / WAIT</small></div>
        <div><span>02</span><FlaskConical size={24}/><b>REPLICATION</b><small>FROZEN PROTOCOLS</small></div>
        <div><span>03</span><ShieldCheck size={24}/><b>UNCERTAINTY</b><small>NO FALSE PRECISION</small></div>
      </div>
    </div>
  </section>;
}
