import {Link, useNavigate, useRouterState} from "@tanstack/react-router";
import {ArrowRight, ChartNoAxesCombined, FlaskConical, LockKeyhole, ShieldCheck, SlidersHorizontal} from "lucide-react";
import {useActiveAsset} from "@/lib/active-asset-context";
import {useMarketState} from "@/data/intelligence/use-market-state";
import {useI18n} from "@/lib/i18n";
import "./unified-asset-scope.css";

/** Shared selection; never grants trading authority. URLs with explicit asset
 * parameters stay consistent with the URL when the user changes instruments.
 */
export function AssetScopeSelect({compact=false}:{compact?:boolean}){
  const {locale}=useI18n(),ru=locale==="ru";
  const {symbol,symbols,setSymbol}=useActiveAsset();
  const navigate=useNavigate();
  const pathname=useRouterState({select:s=>s.location.pathname});
  function change(next:string){
    if(!symbols.includes(next))return;
    setSymbol(next);
    if(pathname.startsWith("/asset/"))void navigate({to:"/asset/$symbol",params:{symbol:next}});
    else if(pathname.startsWith("/terminal/"))void navigate({to:"/terminal/$symbol",params:{symbol:next}});
  }
  return <label className={"uas-select"+(compact?" uas-select--compact":"")}>
    <span><SlidersHorizontal size={13}/>{ru?"Актив":"Asset"}</span>
    <select value={symbol} onChange={event=>change(event.target.value)}
      aria-label={ru?"Общий выбранный актив VETO":"VETO global selected asset"}>
      {symbols.map(item=><option value={item} key={item}>{item}</option>)}
    </select>
  </label>;
}

/** One shared active-asset lens for public LIVE, private command and science;
 * market-state trust is shown separately from selected currency and entitlement.
 */
export function UnifiedAssetScope({research=false,compact=false}:{research?:boolean;compact?:boolean}){
  const {locale}=useI18n(),ru=locale==="ru";
  const {symbol}=useActiveAsset();
  const state=useMarketState();
  const actual=state.rawRows.find(row=>row.symbol.toUpperCase()===symbol);
  const trusted=state.trustedBySymbol[symbol]===true;
  const ts=actual?.event_ts;
  const observed=ts&&Number.isFinite(Date.parse(ts))?new Date(ts).toLocaleString(ru?"ru-RU":"en-US",{timeZone:"UTC",hour:"2-digit",minute:"2-digit",day:"2-digit",month:"short"})+" UTC":"—";
  const coveredByMr02=["BTC","ETH","SOL"].includes(symbol);
  return <section className={"uas"+(compact?" uas--compact":"")} aria-label={ru?"Единый контекст выбранного актива":"Unified asset context"} data-source-state={trusted?"OBSERVED":"RESTRICTED"}>
    <div className="uas-heading">
      <span className="uas-overline">VETO / ONE ACTIVE ASSET</span>
      <h2>{ru?"Один актив. Общий контекст.":"One asset. One context."}</h2>
      <p>{ru?"Выбор сохраняется при переходах между рынками, личным кабинетом и исследованиями. Источник и торговые разрешения проверяются независимо.":"Your selection follows you between markets, your workspace and research. Source validity and trade authorization remain independent."}</p>
    </div>
    <div className="uas-tools">
      <AssetScopeSelect/>
      <div className="uas-freshness" role="status"><span>{trusted?<ShieldCheck size={14}/>:<LockKeyhole size={14}/>}
        {trusted?(ru?"Состояние подтверждено":"State evidence current"):(ru?"Состояние не подтверждено":"State evidence not current")}</span><small>{ru?"Запись состояния":"State record"}: {observed}</small></div>
    </div>
    <div className="uas-links">
      <Link to="/live"><ChartNoAxesCombined size={15}/>{ru?"Рынок и решение":"Market & decision"}<ArrowRight size={14}/></Link>
      <Link to="/research-terminal"><FlaskConical size={15}/>{ru?"Исследования":"Research"}<ArrowRight size={14}/></Link>
      <Link to="/app"><LockKeyhole size={15}/>{ru?"Мой VETO":"My VETO"}<ArrowRight size={14}/></Link>
    </div>
    <div className="uas-boundary" role="note"><LockKeyhole size={15}/><span>{research?
      (coveredByMr02?(ru?"Научные наблюдения не включают торговлю и не подтверждают прибыльность.":"Research observations do not enable trades or validate returns."):
      (ru?`Исследования MR-02–MR-05 охватывают BTC, ETH и SOL. Для ${symbol} здесь нет отдельного подтверждённого исследования.`:`MR-02–MR-05 cover BTC, ETH and SOL only; no separate study for ${symbol} is implied.`)):
      (ru?"Публичное решение не даёт права открывать сделки: портфель, доступ и ограничения капитала проверяются отдельно.":"Public decisions cannot authorize orders; account access and capital rules are checked separately.")}</span></div>
  </section>;
}
