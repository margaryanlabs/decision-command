import {useState} from "react";
import {HELIX_Q002,archivedHelixComparison,type ArchiveSymbol} from "@/domain/veto-helix-backtest-archive";
import "./veto-helix-foundry.css";

export function VetoHelixBacktestArchive({ru}:{ru:boolean}){
 const [symbol,setSymbol]=useState<ArchiveSymbol>("BTCUSDT");
 const [cost,setCost]=useState<20|50>(20);
 const results=archivedHelixComparison(symbol,cost)!;
 const hashes=HELIX_Q002.hashes[symbol];
 const fmt=(n:number)=>n.toFixed(2);
 return <section className="vh-foundry vi-panel" data-helix-backtest-archive aria-label="HELIX Backtest Studio">
  <header><span className="vhx-eyebrow">HELIX / BACKTEST STUDIO</span>
   <h2>{ru?"Архивный эксперимент Q-002":"Q-002 archived experiment"}</h2>
   <p>{ru?"Ранее опубликованные результаты отдельного эксперимента, не бэктест выбранного черновика HELIX_RESEARCH_V1. Данные не загружены и не перепроверены сейчас.":"Previously reported results of a separate study, not a backtest of the selected HELIX_RESEARCH_V1 draft. Data have not been retrieved or reverified now."}</p>
  </header>
  <div className="vh-foundry-grid">
   <label>{ru?"Рынок":"Market"}<select value={symbol} onChange={e=>setSymbol(e.target.value==="ETHUSDT"?"ETHUSDT":"BTCUSDT")}><option>BTCUSDT</option><option>ETHUSDT</option></select></label>
   <label>{ru?"Издержки финального окна, bps":"Final-window costs, bps"}<select value={cost} onChange={e=>setCost(e.target.value==="50"?50:20)}><option value={20}>20</option><option value={50}>50</option></select></label>
  </div>
  <p>{ru?"Средние bps на наблюдение, НЕ доходность капитала. Суммарные модельные комиссии, спред и проскальзывание плюс исторический funding.":"Mean bps per observation, NOT equity return. Modeled combined fees, spread and slippage plus historical funding."}</p>
  <div style={{overflowX:"auto"}}><table><caption>{ru?"Исследование / валидация / финальная диагностика":"Research / validation / final diagnostic"}</caption><thead><tr><th scope="col">{ru?"Правило":"Rule"}</th><th scope="col">Jan–Jun · 20</th><th scope="col">Jul–Sep · 20</th><th scope="col">Oct–Dec · {cost}</th><th scope="col">Δ baseline</th></tr></thead><tbody>{results.map(row=><tr key={row.id}><th scope="row">{row.label}</th><td>{fmt(row.research20)}</td><td>{fmt(row.validation20)}</td><td>{fmt(row.finalBps)}</td><td>{fmt(row.deltaToBaselineBps)}</td></tr>)}</tbody></table></div>
  <details><summary>{ru?"Происхождение и воспроизведение":"Provenance & reproduction"}</summary>
   <p>Binance USD-M · {symbol} · 2025 · {HELIX_Q002.candlesPerSymbol} closed 4h candles · {HELIX_Q002.fundingPerSymbol} funding records.</p>
   <label>Reported candle SHA-256<input readOnly value={hashes.candles}/></label>
   <label>Reported funding SHA-256<input readOnly value={hashes.funding}/></label>
   <p>docs/veto-mainnet-release/HELIX_PROJECT_QUANTUM.md · node scripts/veto-helix-quantum-binance-study.mjs input.json</p>
  </details>
  <section className="vh-foundry-passport" data-helix-validation-lab>
   <h3>Validation Lab</h3>
   <p>{ru?"Финальное окно — известная историческая диагностика, не новый скрытый OOS. Два сценария затрат — не полная проверка устойчивости. Ни один кандидат не допущен.":"The final window is a known historical diagnostic, not a new blind OOS. Two cost scenarios are not full robustness testing. No candidate is admitted."}</p>
   <dl className="vh-foundry-grid">{["Equity curve","Drawdown","Sharpe","Walk-forward","Sensitivity","Independent reproduction"].map(label=><div key={label}><dt>{label}</dt><dd>{ru?"Не подтверждено":"Unavailable / unverified"}</dd></div>)}</dl>
   <p>Research only · Paper: not authorized · Live: not authorized</p>
  </section>
 </section>;
}
