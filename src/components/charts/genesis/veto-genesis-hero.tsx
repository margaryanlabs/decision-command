import { ArrowDown, ArrowUpRight } from "lucide-react";
import "./veto-genesis.css";

type Props = {
  ru: boolean;
  account: string;
  accountLabel: string;
  onNavigate: (target: string) => void;
};

export function VetoGenesisHero({ ru, account, accountLabel, onNavigate }: Props) {
  return <section data-genesis-chapter="01" className="genesis-hero" aria-labelledby="vc86-main-heading">
    <div className="genesis-shell">
      <p className="genesis-kicker"><i aria-hidden="true"/>{ru
        ? "Операционная система финансового анализа"
        : "Financial Intelligence Operating System"}</p>
      <h1 id="vc86-main-heading">
        <span>{ru ? "Решения требуют" : "Every decision"}</span>
        <span>{ru ? "доказательств." : "needs evidence."}</span>
      </h1>
      <svg className="genesis-signature" viewBox="0 0 1200 31" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 7H1200" vectorEffect="non-scaling-stroke" className="genesis-signature-base"/>
        <path d="M0 7H795L813 25H1200" pathLength="1" vectorEffect="non-scaling-stroke" className="genesis-signature-trace"/>
        <path d="M795 3V11M813 21V29" vectorEffect="non-scaling-stroke" className="genesis-signature-ticks"/>
      </svg>
      <div className="genesis-hero-end">
        <p>{ru
          ? "Исследуйте рынки с VETO AI, проверяйте гипотезы на графике и оценивайте риск до сделки."
          : "Research markets with VETO AI, test your thesis on the chart, and examine the risk before you act."}</p>
        <div className="genesis-actions">
          <a className="genesis-button" href={account} onClick={() => onNavigate("genesis_start")}>
            {accountLabel}<ArrowUpRight size={17} aria-hidden="true"/>
          </a>
          <a className="genesis-link" href="#capabilities" onClick={() => onNavigate("genesis_case")}>
            {ru ? "Разобрать рыночный кейс" : "Explore a market case"}<ArrowDown size={16} aria-hidden="true"/>
          </a>
        </div>
      </div>
    </div>
  </section>;
}
