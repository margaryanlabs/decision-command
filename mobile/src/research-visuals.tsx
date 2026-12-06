import {FinancialCheckpoint} from "./financial-checkpoint.jsx";
import {projectFinancialCheckpoint} from "./financial-checkpoint.mjs";
import {HypothesisDraftReview} from "./hypothesis-draft-review.jsx";
import {readRegime,readScenario,readReasoning} from "./shared/veto-ai-research-visuals.ts";
import {type Asset,type Reply} from "./shared/veto-ai-dialogue.ts";
const trends:Record<string,[string,string]>={FLAT:["Flat","Без движения"],TREND_UP:["Uptrend","Рост"],TREND_DOWN:["Downtrend","Снижение"],RANGE_LIKE:["Range-like","Боковой"],MIXED:["Mixed","Смешанный"]};
const structures:Record<string,[string,string]>={HIGHER_HIGH_HIGHER_LOW:["Higher high / higher low","Более высокие максимум и минимум"],LOWER_HIGH_LOWER_LOW:["Lower high / lower low","Более низкие максимум и минимум"],INSIDE_OR_EQUAL:["Inside / equal","Внутри диапазона"],OUTSIDE:["Outside","Внешний диапазон"],MIXED:["Mixed","Смешанная"]};
const vols:Record<string,[string,string]>={BASELINE_ZERO:["Near-zero baseline","База близка к нулю"],EXPANDING:["Expanding","Расширяется"],CONTRACTING:["Contracting","Сужается"],COMPARABLE:["Comparable","Сопоставима"]};
export function ResearchVisuals({reply,asset,ru,archived}:{reply:Reply;asset:Asset;ru:boolean;archived:boolean}){
 const market=reply.evidence.find(e=>e.tool==="market")?.payload,challenge=reply.evidence.find(e=>e.tool==="challenge")?.payload;
 const memory=reply.evidence.find(e=>e.tool==="memory")?.payload;
 const checkpoint=projectFinancialCheckpoint(memory,market,asset);
 const r=readRegime(market,asset),s=readScenario(challenge,market,asset),reason=readReasoning(challenge,market,asset);
 const tr=(en:string,rus:string)=>ru?rus:en,loc=ru?1:0,fmt=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:7}).format(v);
 const pct=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumFractionDigits:2,minimumFractionDigits:2}).format(v);
 const direction=(d:string)=>d==="UP"?tr("Up","Рост"):d==="DOWN"?tr("Down","Снижение"):tr("Flat","Без направления");
 if(!r&&!s&&!reason&&!checkpoint&&!memory)return null;
 const scale=r?Math.max(r.current,r.previous):0;
 return <section className="vai-research-visuals">
  {(archived||market?.["state"]==="HISTORICAL_STALE"||challenge?.["state"]==="HISTORICAL_STALE")&&<small>{tr("Historical research, not refreshed","Историческое исследование, без обновления")}</small>}
  {reason&&<section className="vai-research-card vai-reasoning" aria-label={tr("Why WAIT","Почему WAIT")}>
   <div className="vai-overview-head"><h3>{tr("Why WAIT","Почему WAIT")}</h3><span className="vai-wait-label">WAIT</span></div>
   <p className="vai-reasoning-lead">{reason.conclusion==="DIRECTION_CONFLICT"?tr("Timeframes or market regime disagree.","Таймфреймы или рыночный режим противоречат друг другу."):reason.conclusion==="NO_DIRECTION"?tr("No directional observation under the checked rules.","По проверенным правилам направление не выявлено."):tr("A direction is observed, but it is not a forecast.","Направление наблюдается, но это не прогноз.")}</p>
   <div className="vai-direction-grid">{[{label:"1h",d:reason.hourly},{label:"4h",d:reason.fourHour},{label:"24h",d:reason.daily}].map(x=><div key={x.label}><small>{x.label}</small><strong data-direction={x.d}>{x.d==="UP"?"↑":x.d==="DOWN"?"↓":"—"} {direction(x.d)}</strong></div>)}</div>
   {reason.conflicts.length>0&&<div className="vai-conflict-list">{reason.conflicts.map(conflict=><p key={conflict}>{conflict==="FOUR_HOUR_VS_DAILY"?tr("4h and 24h observations disagree.","Наблюдения 4ч и 24ч расходятся."):conflict==="HOURLY_VS_DAILY"?tr("1h and 24h observations disagree.","Наблюдения 1ч и 24ч расходятся."):tr("Regime and daily direction oppose one another.","Рыночный режим противоположен дневному направлению.")}</p>)}</div>}
   <small>{archived||reason.historical?tr("Historical snapshot","Исторический снимок"):tr("Observed at","Наблюдение на")} · {new Date(reason.observedMs).toISOString()}</small>
   <p>{tr("One directional data source. Three timeframes are not independent evidence.","Один источник направления. Три таймфрейма не являются независимыми доказательствами.")}</p>
   <details className="vai-reasoning-limits"><summary>{tr("What is missing for a trading decision","Чего не хватает для торгового решения")}</summary><ul><li>{tr("Validated trading edge","Проверенное торговое преимущество")}</li><li>{tr("Calibrated probability","Калиброванная вероятность")}</li><li>{tr("Execution costs","Оценка издержек исполнения")}</li><li>{tr("Risk mandate","Риск-мандат")}</li><li>{tr("Causal evidence","Причинные доказательства")}</li></ul></details>
   <p>{tr("Reassess after new closed observations and scenario-condition checks. No trade signal.","Пересмотр после новых закрытых наблюдений и проверки условий сценария. Не торговый сигнал.")}</p>
  </section>}
  {r&&<section className="vai-research-card"><h3>{tr("Market regime","Рыночный режим")}</h3>
   <div className="vai-research-grid"><div><small>{tr("Trend","Тренд")}</small><strong>{trends[r.trend]?.[loc]}</strong></div><div><small>{tr("24h range structure","Структура диапазонов 24ч")}</small><strong>{structures[r.structure]?.[loc]}</strong></div><div><small>{tr("Directional efficiency","Эффективность направления")}</small><strong>{pct(r.efficiency*100)}%</strong></div><div><small>{tr("Volatility","Волатильность")}</small><strong>{vols[r.volatilityState]?.[loc]}</strong></div></div>
   <small>{tr("Hourly log-return standard deviation; two 24h windows","Стандартное отклонение часовой лог-доходности; два окна по 24ч")}</small>
   {[{label:tr("Previous","Предыдущее"),value:r.previous},{label:tr("Current observation","Текущее наблюдение"),value:r.current}].map(x=><div className="vai-vol-row" key={x.label}><span>{x.label}</span><div className="vai-vol-track"><span style={{width:(scale?x.value/scale*100:0)+"%"}}/></div><strong>{pct(x.value)}%</strong></div>)}
   <small>{tr("Liquidity not measured. Descriptive, not predictive.","Ликвидность не измерена. Описание, не прогноз.")}</small></section>}
  {s&&<section className="vai-research-card"><h3>{tr("Research scenarios","Исследовательские сценарии")} · WAIT</h3><p>{tr("Primary hypothesis","Основная гипотеза")}: <strong>{direction(s.direction)}</strong> · {tr("Unproven","Не доказана")}</p>
   {s.confirmation&&<div className="vai-level-row"><span>{tr("Confirmation","Подтверждение")}</span><strong>{s.confirmation.operator} {fmt(s.confirmation.price)} USDT</strong></div>}
   {s.invalidation&&<div className="vai-level-row"><span>{tr("Invalidation","Отмена")}</span><strong>{s.invalidation.operator} {fmt(s.invalidation.price)} USDT</strong></div>}
   {s.alternatives.map(a=><div className="vai-level-row" key={a.direction}><span>{tr("Alternative","Альтернатива")}: {direction(a.direction)}</span><strong>{a.level.operator} {fmt(a.level.price)} USDT</strong></div>)}
   <small>{tr("Hourly close conditions · expires","Условия закрытия часовой свечи · истекает")} {new Date(s.expiresMs).toISOString()}</small><p>{tr("No probability, expected return or risk admission established.","Вероятность, ожидаемая доходность и допуск по риску не установлены.")}</p></section>}
  {checkpoint?<FinancialCheckpoint view={checkpoint} ru={ru} archived={archived}/>:memory&&<section className="vai-research-card"><h3>Financial Memory</h3><p>{tr("Verified checkpoint view unavailable.","Проверенное отображение снимка недоступно.")}</p></section>}
  {s&&<HypothesisDraftReview key={asset+":"+String(challenge?.["evidence_id"])+":"+String(challenge?.["artifact_id"])+":"+String(archived)} market={market} challenge={challenge} scenario={s} asset={asset} ru={ru} archived={archived}/>}
 </section>;
}
