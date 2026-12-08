import {useState,lazy,Suspense} from "react";
import {ArrowUpRight} from "lucide-react";
import {LANDING_BTC_WAIT_CASE} from "@/domain/veto-landing-btc-archive";
import {chartLinkForHistoricalCandle} from "@/domain/veto-charts-v74-market-links";
import type {GenesisPlayback,GenesisEvent} from "@/domain/veto-genesis-playback";
import {useI18n} from "@/lib/i18n";
import {localizedPublicHref} from "@/lib/veto-charts-public-seo";
import type {Dispatch} from "react";
const AtlasPreview=lazy(()=>import("./veto-genesis-atlas-preview").then(m=>({default:m.VetoGenesisAtlasPreview})));
type Props={ru:boolean;playback:GenesisPlayback;dispatch:Dispatch<GenesisEvent>};
export function VetoGenesisProof({ru,playback,dispatch}:Props){
 const [focus,setFocus]=useState(0);
 const {locale}=useI18n();
 const episode=LANDING_BTC_WAIT_CASE,bar=episode?.closes[playback.step];
 const tr=(en:string,translated:string)=>ru?translated:en;
 const number=(n:number)=>new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumFractionDigits:2}).format(n);
 const items=episode&&bar?[
  [tr("Claim","Вывод"),tr("Break remains unconfirmed; WAIT.","Пробой не подтверждён; WAIT.")],
  [tr("Source","Источник"),"Hyperliquid · BTC perpetual · 4H"],
  [tr("Time","Время"),new Date(bar.closeTime+1).toISOString()],
  [tr("Chart","График"),"OHLC · "+[bar.open,bar.high,bar.low,bar.close].map(number).join(" / ")],
  [tr("Uncertainty","Неопределённость"),tr("One close is insufficient. This case tests a rule, not future price or profitability.","Одного закрытия недостаточно. Кейс проверяет условие, не будущую цену или прибыльность.")]
 ]:null;
 return <section data-genesis-chapter="04" className="genesis-band genesis-living" aria-labelledby="genesis-proof-title">
  <div className="genesis-shell genesis-living-grid"><header><p className="genesis-kicker">04 / BEYOND THE ANSWER</p><h2 id="genesis-proof-title">{tr("Every claim has a trail.","У каждого вывода есть основания.")}</h2><p>{tr("Inspect the same historical close, source and limitation.","Проверьте то же историческое закрытие, источник и ограничение.")}</p></header>
  <div className="genesis-memory-record">{items&&bar?<><div className="genesis-proof-tabs" role="group" aria-label={tr("Evidence chain","Цепочка доказательств")}>{items.map(([label],i)=><button type="button" key={label} aria-pressed={focus===i} onClick={()=>{dispatch("PAUSE");setFocus(i);}}>{label}</button>)}</div>
    <div className="genesis-proof-focus" aria-live="polite"><small>0{focus+1} / 05</small><h3>{items[focus]?.[0]}</h3><p>{items[focus]?.[1]}</p>
    {focus===1&&<a className="genesis-link" href="https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint#candle-snapshot">{tr("Source documentation","Документация источника")}<ArrowUpRight size={15}/></a>}
    {focus===3&&<a className="genesis-link" href={localizedPublicHref(chartLinkForHistoricalCandle("BTC","4h",bar.closeTime)??"/veto-charts",locale)}>{tr("Open historical chart context","Открыть контекст свечи в Charts")}<ArrowUpRight size={15}/></a>}</div>
    <p className="genesis-research-note">{tr("Recorded case, not an independently attested source or live signal.","Архивный кейс, не независимая аттестация и не live-сигнал.")}</p></>:<p role="status">{tr("Archive unavailable.","Архив недоступен.")}</p>}</div></div>
 </section>;
}
export function VetoGenesisAtlas({ru}:{ru:boolean}){
 const [opened,setOpened]=useState(false);const {locale}=useI18n();
 return <section data-genesis-chapter="06" id="veto-atlas-showcase" className="genesis-band genesis-living" aria-labelledby="genesis-atlas-title"><div className="genesis-shell genesis-living-grid">
 <header><p className="genesis-kicker">06 / VETO ATLAS</p><h2 id="genesis-atlas-title">{ru?"Мир в контексте.":"The world in context."}</h2><p>{ru?"Публикации, источники и связи между темами. Не глобус и не предсказание цены.":"Publications, sources and topic connections. Not a globe or price forecast."}</p><a className="genesis-link" href={localizedPublicHref("/eye-lite",locale)}>{ru?"Открыть ATLAS":"Open ATLAS"}<ArrowUpRight size={15}/></a></header>
 <div className="genesis-memory-record"><div className="genesis-analysis-brand"><strong>ATLAS / GLOBAL OBSERVATION</strong></div><button type="button" className="genesis-button" onClick={()=>setOpened(x=>!x)} aria-expanded={opened}>{opened?(ru?"Закрыть поток":"Close stream"):(ru?"Загрузить публикации":"Load publications")}</button>
 {opened?<Suspense fallback={<p role="status">{ru?"Подключаем источники…":"Connecting sources…"}</p>}><AtlasPreview ru={ru}/></Suspense>:<p className="genesis-research-note">{ru?"Поток подключается только после вашего действия.":"The stream connects only on your request."}</p>}</div>
 </div></section>;
}
export function VetoGenesisToday({ru,playback,dispatch}:Props){
 const {locale}=useI18n();const episode=LANDING_BTC_WAIT_CASE;
 const bar=episode?.closes[2];
 const saved=Boolean(bar&&playback.step===2&&playback.saved&&!playback.playing);
 return <section data-genesis-chapter="07" id="veto-today-showcase" className="genesis-band genesis-living" aria-labelledby="genesis-today-title"><div className="genesis-shell genesis-living-grid">
 <header><p className="genesis-kicker">07 / VETO TODAY</p><h2 id="genesis-today-title">{ru?"Ваш финансовый мир.":"Your financial world."}</h2><p>{ru?"Вернитесь к решению, которое вы сохранили в историческом кейсе.":"Return to the decision you saved in the historical case."}</p><a className="genesis-link" href={localizedPublicHref("/account",locale)}>{ru?"Открыть личный кабинет":"Open personal workspace"}<ArrowUpRight size={15}/></a></header>
 <div className="genesis-memory-record"><div className="genesis-analysis-brand"><strong>TODAY</strong><small>{ru?"ДЕМО · НЕ АККАУНТ":"DEMO · NOT ACCOUNT"}</small></div>
 {saved&&bar?<article className="genesis-demo-today" data-genesis-today-saved><strong>BTC · 4H · WAIT</strong><time dateTime={new Date(bar.closeTime+1).toISOString()}>{new Date(bar.closeTime+1).toISOString()}</time><p>{ru?"Условие пробоя не выполнено. Сохранено в текущем сеансе демо.":"Break condition not met. Saved in the current demo session."}</p><button type="button" onClick={()=>dispatch("RESET")}>{ru?"Очистить демо и начать сначала":"Clear demo and restart"}</button></article>:<p role="status">{ru?"Сохранённого решения в демо пока нет. Завершите три закрытия и сохраните WAIT в главе 02.":"No saved demo decision yet. Complete the three closes and save WAIT in chapter 02."}</p>}
 <a className="genesis-link" href="#capabilities" onClick={()=>dispatch("PAUSE")}>{ru?"Вернуться к кейсу":"Return to case"}<ArrowUpRight size={15}/></a><p className="genesis-research-note">{ru?"Нет синхронизации аккаунта, портфеля или мониторинга.":"No account sync, portfolio or monitoring."}</p></div>
 </div></section>;
}
