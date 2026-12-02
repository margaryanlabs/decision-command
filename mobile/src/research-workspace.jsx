import {lazy as lazyMacro,Suspense as MacroSuspense} from "react";
const OfficialMacroDesk=lazyMacro(()=>import("@/components/charts/veto-eye-official-macro").then(m=>({default:m.VetoEyeOfficialMacro})));
import React,{useMemo,useState} from "react";
import {ArrowLeft,Search,ChartNoAxesCombined,Building2,Wallet,Globe2} from "lucide-react";
import {I18nProvider} from "@/lib/i18n";
import {ASSET_CATALOG} from "@/domain/asset-catalog";
import {researchInstrument,researchInstrumentLabel,matchesResearchAsset} from "@/domain/veto-global-instrument-registry";
import {VetoInvestValuation} from "@/components/markets/veto-invest-valuation";
import {ScenarioEditor} from "@/routes/mobile-portfolio-editor";
import "@/components/markets/veto-invest-filings.css";
import "@/components/markets/veto-portfolio-what-if.css";
import {MarketsWorkspace} from "./markets-workspace.jsx";
const catalog=ASSET_CATALOG.flatMap(asset=>{const instrument=researchInstrument(asset);return instrument?[{asset,instrument}]:[]});
const companyKinds=new Set(["equity","depositary_receipt"]);
const group=(kind)=>companyKinds.has(kind)?"equities":kind==="etf"||kind==="exchange_traded_product"?"funds":kind==="fx_pair"?"fx":kind==="cash_index"?"indices":"references";
const groups=["all","equities","funds","fx","indices","references"];
function PortfolioEditor({symbol,onOpen}){
 return <div className="mobile-original-scenario"><ScenarioEditor key={symbol??""} symbol={symbol??undefined} onOpenAsset={value=>onOpen("invest",value)}/></div>
}
export function ResearchWorkspace({room,ru,onBack,onOpen,onAsset,onCharts,onAi,onResearch,active}){
 const t=(en,r)=>ru?r:en;
 const [query,setQuery]=useState(""),[category,setCategory]=useState("all"),[limit,setLimit]=useState(40);
 const symbol=room.symbol??"";
 const entry=catalog.find(x=>x.instrument.symbol===symbol);
 const rows=catalog.filter(({asset,instrument})=>(category==="all"||category===group(instrument.kind))&&matchesResearchAsset(asset,query));
 const title=room.kind==="global"?t("Global Markets","Мировые рынки"):room.kind==="invest"?"VETO Invest":room.kind==="portfolio"?"VETO Portfolio":"VETO EYE";
 const names={all:t("All","Все"),equities:t("Equities","Акции"),funds:"ETF / ETP",fx:"FX",indices:t("Indices","Индексы"),references:t("Metals & energy","Металлы и энергия")};
 return <I18nProvider urlLocale={ru?"ru":"en"}><section className="workspace research-room"><div className="research-room-head"><button className="icon-button" aria-label={t("Back","Назад")} onClick={onBack}><ArrowLeft size={21}/></button><div><small>VETO INTELLIGENCE</small><h1>{title}</h1></div></div>
 {room.kind==="global"&&<><p className="privacy-note">{t("Original research instrument registry. Listing metadata, not live quotes. Perpetual contracts remain in the exchange catalogue.","Оригинальный реестр исследуемых инструментов. Метаданные листингов, не текущие котировки. Бессрочные контракты остаются в биржевом каталоге.")}</p><label className="search"><Search size={17}/><input aria-label={t("Search instruments","Поиск инструментов")} placeholder={t("Search global instruments","Поиск мировых инструментов")} value={query} onChange={e=>{setQuery(e.target.value);setLimit(40)}}/></label><div className="market-tabs">{groups.map(k=><button key={k} aria-pressed={category===k} onClick={()=>{setCategory(k);setLimit(40)}}>{names[k]}</button>)}</div><div className="source-line"><span>{t("Research registry","Реестр исследований")}</span><span>{rows.length}</span></div>{rows.slice(0,limit).map(({asset,instrument:i})=><button className="global-instrument" key={i.id} onClick={()=>onOpen("invest",i.symbol)}><span className="ticker-mark">{i.symbol.slice(0,2)}</span><span><strong>{i.symbol}</strong><small>{asset.name} · {researchInstrumentLabel(i,ru)}</small></span><span className="registry-status">{t("Research","Исследование")}</span></button>)}{!rows.length&&<p>{t("No matching registry entries","Нет совпадений в реестре")}</p>}{rows.length>limit&&<button className="eye-watch" onClick={()=>setLimit(v=>v+40)}>{t("Show more","Показать ещё")}</button>}</>}
 {room.kind==="invest"&&<><div className="research-identity"><Building2 size={22}/><div><strong>{entry?.asset.name??t("Valuation lab","Лаборатория оценки")}</strong><small>{entry?researchInstrumentLabel(entry.instrument,ru):t("Manual assumptions","Ручные допущения")}</small></div></div><button className="eye-watch" onClick={()=>onOpen("global")}>{t("Choose instrument","Выбрать инструмент")}</button>{entry&&!companyKinds.has(entry.instrument.kind)?<p className="privacy-note">{t("Company DCF is not applicable to this instrument. No unsupported company valuation is generated.","DCF компании неприменим к этому инструменту. Неподдерживаемая оценка не рассчитывается.")}</p>:<><div className="research-disclosure"><strong>{t("Assumption-based valuation","Оценка на основе допущений")}</strong><p>{t("SEC financial statement feed is not accepted for mobile yet. No reported cash flow or live price is prefilled.","Источник отчётности SEC пока не принят для мобильного приложения. Отчётный денежный поток и текущая цена не подставляются.")}</p></div><VetoInvestValuation key={symbol}/></>}</>}
 {room.kind==="portfolio"&&<><div className="research-disclosure"><strong>{t("Hypothetical portfolio","Гипотетический портфель")}</strong><p>{t("No connected balance, real P&L or execution. Enter your own USD allocations and price shocks. Calculations stay in this session.","Нет подключённого баланса, фактического P&L или исполнения. Введите свои суммы в USD и сценарии изменения цен. Расчёты остаются в текущей сессии.")}</p></div><PortfolioEditor symbol={symbol} onOpen={onOpen}/></>}
 {room.kind==="eye"&&<><MarketsWorkspace ru={ru} active={active} onAsset={onAsset} onCharts={onCharts} onAi={onAi} onResearch={onResearch}/>{active&&import.meta.env.VITE_MOBILE_EYE_ENABLED==="true"?<MacroSuspense fallback={<small role="status">{t("Loading official macro desk…","Загрузка официального макрокалендаря…")}</small>}><OfficialMacroDesk ru={ru} mobile/></MacroSuspense>:<div className="research-disclosure"><strong>{t("Official macro releases","Официальные макропубликации")}</strong><p>{t("BLS calendar and statistics integration is gated until mobile source acceptance. No consensus or surprise values substituted.","Календарь и статистика BLS ожидают допуска мобильного источника. Консенсус и сюрприз не подставляются.")}</p></div>}</>}
 </section></I18nProvider>
}
