import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BarChart3, CircleAlert, Database,
  GitBranch, Microscope, ShieldAlert, ShieldCheck, SlidersHorizontal,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useI18n } from "@/lib/i18n";
import "../frontier-research.css";
import "../frontier-e2c.css";

export const Route = createFileRoute("/frontier_/e2c")({
  head: () => ({
    meta: [
      { title: "E2C — Out-of-Universe Experiment | Financial Frontier" },
      { name: "description", content: "A real observational study: a frozen Binance volatility-risk model tested on unseen XRP, DOGE and ADA contracts on OKX. Preliminary scientific evidence, not a trading system." },
      { property: "og:title", content: "Financial Frontier / E2C — An Unfamiliar Market" },
    ],
  }),
  component: E2CResearchNotebook,
});

type Asset = "ALL" | "XRP" | "DOGE" | "ADA";
type Row = { name: Asset; n: number; events: number; climate: number; range: number; four: number; auc: number; high: number };
const DEFAULT_RESULT: Row = { name: "ALL", n: 2685, events: 331, climate: .108107, range: .105277, four: .104235, auc: 0.6915, high: 296 };
const RESULTS: Row[] = [
  DEFAULT_RESULT,
  { name: "XRP", n: 895, events: 107, climate: .105340, range: .102411, four: .101089, auc: .6987, high: 130 },
  { name: "DOGE", n: 895, events: 113, climate: .110321, range: .107143, four: .106126, auc: .6946, high: 105 },
  { name: "ADA", n: 895, events: 111, climate: .108661, range: .106278, four: .105488, auc: .6938, high: 61 },
];
const STUDY="https://github.com/margaryanlabs/decision-command/pull/472";

function ScoreCompare({ value, ru }: { value: Row; ru: boolean }) {
  const rows=[
    { key: "climate", en: "Training climatology", ru: "Частота событий на обучении", n: value.climate, color: "muted" },
    { key: "range", en: "One factor · candle range", ru: "Один фактор · диапазон свечи", n: value.range, color: "neutral" },
    { key: "four", en: "Four-factor frozen model", ru: "Замороженная модель · 4 фактора", n: value.four, color: "primary" },
  ] as const;
  return <div className="frontier-e2c-chart" role="group" aria-label="Historical Brier score comparison">
    <div className="frontier-e2c-chart__header"><span>BRIER SCORE ↓</span><span>{ru ? "МЕНЬШЕ — ЛУЧШЕ" : "LOWER IS BETTER"}</span></div>
    {rows.map(row=><div key={row.key} className="frontier-e2c-chart__row">
      <div className="frontier-e2c-chart__rowhead"><span>{ru ? row.ru : row.en}</span><strong>{row.n.toFixed(6)}</strong></div>
      <div className="frontier-e2c-chart__rail"><div className={"frontier-e2c-chart__bar frontier-e2c-chart__bar--"+row.color} style={{width:(row.n/.12*100).toFixed(2)+"%"}}/></div>
    </div>)}
    <p>{ru ? "Столбцы отражают только исторические оценки. Даже меньшая ошибка не означает доказанного преимущества в будущей торговле." : "Bars represent historical forecast errors only. A lower error does not establish future trading performance."}</p>
  </div>;
}

function E2CResearchNotebook(){
  const {locale}=useI18n(),ru=locale==="ru";
  const [asset,setAsset]=useState<Asset>("ALL");
  const selected=RESULTS.find(row=>row.name===asset)??DEFAULT_RESULT;
  return <main className="frontier-root frontier-e2c">
    <PublicNav/>
    <div className="frontier-wrap">
      <nav className="frontier-e2c-breadcrumb" aria-label="Research breadcrumb"><Link to="/frontier"><ArrowLeft size={15}/>{ru?"Научный журнал":"Research journal"}</Link><span>/</span><span>E2C</span></nav>
      <section className="frontier-e2c-hero">
        <div className="frontier-e2c-hero__eyebrow"><span>FINANCIAL FRONTIER</span><span>EXPERIMENT 002-C / 10.10.2026</span></div>
        <div className="frontier-e2c-hero__top">
          <div><p className="frontier-micro">MARGARYAN LABS / PROJECT ZERO</p>
            <h1>{ru?"Модель в незнакомом рынке.":"A model in an unfamiliar market."}</h1>
            <p className="frontier-e2c-hero__lead">{ru?"Мы заморозили математическую модель, обученную на Binance BTC, ETH и SOL, и испытали её на другой бирже — OKX. Причём не только на знакомых монетах, но и на XRP, DOGE и ADA, которые модель никогда не видела во время обучения.":"We froze a mathematical model trained on Binance BTC, ETH and SOL and challenged it on another exchange: OKX. Crucially, we also tested XRP, DOGE and ADA—instruments it had never seen during training."}</p>
          </div>
          <div className="frontier-e2c-hero__seal"><Microscope size={34}/><strong>OBSERVATIONAL</strong><span>{ru?"НЕ ПОДТВЕРЖДЁННЫЙ ЗАКОН":"NO LAW ESTABLISHED"}</span></div>
        </div>
        <div className="frontier-e2c-hero__foot"><span>BINANCE / TRAIN</span><ArrowRight size={18}/><span>FREEZE MODEL</span><ArrowRight size={18}/><span>OKX / TEST</span><span className="frontier-e2c-hero__right">NO REFIT · NO EXECUTION</span></div>
      </section>

      <section className="frontier-e2c-warning"><ShieldAlert size={20}/><div><strong>{ru?"Статус научного доказательства: экспериментальный.":"Scientific evidence status: exploratory."}</strong><p>{ru?"Результаты рассчитаны на настоящих исторических данных, но исследование создано после предыдущих экспериментов и использует те же календарные дни. Это не независимое подтверждение нового закона рынка и не совет покупать или продавать." : "Scores come from real historical market records. This challenge was designed after earlier experiments and shares their calendar days. It is not independent confirmation of a new market law or a buy/sell recommendation."}</p></div></section>

      <section className="frontier-e2c-section" id="results">
        <div className="frontier-e2c-heading"><span>01 / MEASURED RESULTS</span><h2>{ru?"Не обещание. Не симуляция. Проверяемые числа.":"Not a promise. Not a simulation. Inspectable numbers."}</h2></div>
        <div className="frontier-e2c-controls">
          <div className="frontier-e2c-tabs" role="group" aria-label="Historical instrument subset">
            {RESULTS.map(row=><button type="button" key={row.name} aria-pressed={row.name===asset} onClick={()=>setAsset(row.name)} className={row.name===asset?"is-active":""}>{row.name==="ALL"?(ru?"ВСЕ АКТИВЫ":"ALL ASSETS"):row.name}</button>)}
          </div>
          <span><SlidersHorizontal size={16}/>{ru?"Срез по активам, а не новая модель":"Filter only—no model retraining"}</span>
        </div>
        <div className="frontier-e2c-measure">
          <div className="frontier-e2c-measure__stat"><span>OUT-OF-SAMPLE / {asset}</span><strong>{selected.n.toLocaleString("en-US")}</strong><small>{ru?"часовых наблюдений":"hourly decisions"}</small>
            <div className="frontier-e2c-measure__hr"/>
            <span>ROC AUC</span><strong>{selected.auc.toFixed(4)}</strong><small>{ru?"способность различать риск на выборке":"in-sample holdout discrimination"}</small></div>
          <ScoreCompare value={selected} ru={ru}/>
        </div>
        <div className="frontier-e2c-statstrip">
          <div><span>{ru?"РАЗНИЦА FOUR − RANGE / ВСЕ":"FOUR − RANGE / ALL"}</span><strong>−0.001043</strong><small>{ru?"Меньше ошибка, но эффект пока предварительный":"Smaller loss, provisional only"}</small></div>
          <div><span>DESCRIPTIVE 95% INTERVAL</span><strong>[−0.001780, −0.000297]</strong><small>{ru?"Постфактум, без поправки за поиск гипотез":"Post-hoc, no multiple-testing correction"}</small></div>
          <div><span>{ru?"НЕОПРЕДЕЛЁННОСТЬ":"UNCERTAINTY"}</span><strong>650 × 24H</strong><small>{ru?"Совместный блочный bootstrap трёх активов":"Joint time-block bootstrap across 3 assets"}</small></div>
        </div>
      </section>

      <section className="frontier-e2c-section">
        <div className="frontier-e2c-heading"><span>02 / THE COST OF WARNING</span><h2>{ru?"Умение предупреждать — не то же самое, что избегать потерь.":"Risk warnings are not the same as avoiding losses."}</h2></div>
        <div className="frontier-e2c-riskgrid">
          <div><span>296</span><small>{ru?"сигналов высокого риска":"high-risk flags"}</small></div>
          <div><span>77</span><small>{ru?"совпали с крупным движением":"large movements among flags"}</small></div>
          <div className="is-warning"><span>219</span><small>{ru?"ложных предупреждений":"false alarms"}</small></div>
          <div className="is-warning"><span>254</span><small>{ru?"пропущенных крупных движений":"missed large movements"}</small></div>
        </div>
        <p className="frontier-e2c-footnote">{ru?"Все четыре числа относятся к 2 685 историческим решениям по XRP/DOGE/ADA. Под «крупным движением» понимается абсолютная доходность следующего часа выше 1,5× волатильности последних 24 часов. Направление цены не прогнозируется." : "All four counts refer to 2,685 historical hourly XRP/DOGE/ADA decisions. A large move is next-hour absolute log return >1.5× trailing 24-hour RMS. Price direction is not predicted."}</p>
      </section>

      <section className="frontier-e2c-section">
        <div className="frontier-e2c-heading"><span>03 / THE SCIENTIFIC TRAP</span><h2>{ru?"Разные биржи. Почти одинаковые события.":"Different exchanges. Almost the same events."}</h2></div>
        <div className="frontier-e2c-paradox">
          <div><strong>99.78<span>%</span></strong><span>2,679 / 2,685</span></div>
          <p>{ru?"Когда мы сравнили крупные движения одних и тех же BTC, ETH и SOL на Binance и OKX за одинаковые часы, метки событий совпали в 99,78% случаев. Это значит: отдельная биржа ещё не даёт независимого испытания рыночных потрясений. Именно поэтому мы дополнительно проверили XRP, DOGE и ADA. Но и новые активы переживают общие криптовалютные шоки." : "For the same BTC, ETH and SOL hourly windows, Binance and OKX large-move labels agreed 99.78% of the time. A different exchange does not automatically create independent market shocks. That's why we added previously unseen XRP, DOGE and ADA; even they remain exposed to common crypto events."}</p>
        </div>
      </section>

      <section className="frontier-e2c-section">
        <div className="frontier-e2c-heading"><span>04 / SCIENTIFIC STANDARD</span><h2>{ru?"Что ещё должно не выдержать проверку?":"What could still falsify this finding?"}</h2></div>
        <div className="frontier-e2c-checks">
          {[{icon:Database,ru:"Проверить независимые периоды",en:"Challenge independent periods",bodyRu:"Сильный результат на другом активе в те же дни не доказывает устойчивость на новом рынке через полгода.",bodyEn:"Other assets on the same days do not prove durability in a different market regime."},
            {icon:BarChart3,ru:"Победить сильные модели волатильности",en:"Beat stronger volatility models",bodyRu:"Проверить HAR/GARCH и нелинейные модели до заявления о научной новизне.",bodyEn:"Challenge HAR/GARCH and nonlinear volatility forecasts before proposing novelty."},
            {icon:ShieldCheck,ru:"Проверить калибровку и стоимость ошибок",en:"Assess calibration and error costs",bodyRu:"На OKX граница риска отметила только 11% случаев вместо 20% — перенос калибровки несовершенен.",bodyEn:"The OKX threshold flagged only 11% of cases instead of 20%—calibration does not transfer unchanged."}
          ].map((v,i)=><div className="frontier-e2c-check" key={i}><v.icon size={21}/><span>0{i+1}</span><h3>{ru?v.ru:v.en}</h3><p>{ru?v.bodyRu:v.bodyEn}</p></div>)}
        </div>
        <a className="frontier-e2c-source" href={STUDY} target="_blank" rel="noopener noreferrer"><span><GitBranch size={24}/><span><strong>ORIGINAL SOURCE / RESEARCH PR #472</strong><small>{ru?"Код эксперимента, методология, отчёт и ограничения":"Reproduction script, methodology, results and limitations"}</small></span></span><ArrowUpRight size={20}/></a>
      </section>
      <footer className="frontier-e2c-footer"><CircleAlert size={25}/><h2>{ru?"Мы исследуем границы прогноза. Не продаём иллюзию уверенности.":"We study the limits of prediction. We do not sell the illusion of certainty."}</h2><Link to="/frontier">{ru?"Вернуться в журнал":"Return to research ledger"}<ArrowRight size={18}/></Link></footer>
    </div>
  </main>;
}
