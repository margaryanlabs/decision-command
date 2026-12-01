import {useState,type FormEvent} from "react";
import type {PerpetualBase,PerpetualMarket,PerpetualVenue} from "@/domain/veto-charts-perpetual-risk";

type Preview = {
  instrument:string; settlement:"USDT"|"USDC"; quantity:string; quantityUnit:"BASE"|"CONTRACTS";
  baseQuantity:string; notional:string; initialMargin:string; estimatedTradingFees:string;
  estimatedFundingReserve:string; estimatedStopLoss:string; markPrice:string;
  accountSettings?:{positionMode:string;marginMode:string;leverage:string|null;autoAddMargin:boolean|null}|null;
  feeSource:"estimate"|"connected"|"wallet"; takerFeeBps:string; leverage:string;
};
type Response = {ok:boolean; tradingAuthorized?:false; code?:string; market?:PerpetualMarket} & Partial<Preview>;
type Connection = {id:string; venue:Exclude<PerpetualVenue,"hyperliquid">; mode:"live"|"testnet"; status:string};
type Form = {
  venue:PerpetualVenue; base:PerpetualBase; side:"LONG"|"SHORT"; leverage:string;
  availableMargin:string; lossBudget:string; stopPrice:string; exitSlippageBps:string;
  fundingSettlements:string; takerFeeBps:string; feeSource:"estimate"|"account"; wallet:string;
};

const initial:Form={
  venue:"binance",base:"BTC",side:"LONG",leverage:"1",availableMargin:"",lossBudget:"",
  stopPrice:"",exitSlippageBps:"",fundingSettlements:"0",takerFeeBps:"",feeSource:"estimate",wallet:"",
};
const venues=[["binance","Binance"],["bybit","Bybit"],["okx","OKX"],["hyperliquid","Hyperliquid"]] as const;

export function VetoChartsPerpetualPreview({ru,connections,request}:{
  ru:boolean; connections:Connection[]; request:(body:Record<string,unknown>)=>Promise<Response>;
}){
  const t=(r:string,en:string)=>ru?r:en;
  const [form,setForm]=useState(initial);
  const [market,setMarket]=useState<PerpetualMarket|null>(null);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const settlement=form.venue==="hyperliquid"?"USDC":"USDT";
  const connection=connections.find(c=>c.venue===form.venue&&c.mode==="live"&&
    (c.status==="LIVE_PENDING"||c.status==="LIVE_APPROVED"));
  const change=<K extends keyof Form>(name:K,value:Form[K])=>{
    setForm(current=>({...current,[name]:value}));
    setPreview(null);
    setMessage("");
    if (name==="venue"||name==="base") setMarket(null);
  };
  const labels={
    INVALID_PLAN:t("Проверьте числовые параметры расчёта.","Check the numeric inputs."),
    INVALID_WALLET:t("Проверьте адрес Hyperliquid.","Check the Hyperliquid address."),
    INVALID_STOP:t("Стоп должен быть с нужной стороны от mark price и соответствовать шагу цены.",
      "Place the stop on the appropriate side of the mark and match the venue's price increment."),
    STOP_BEYOND_ISOLATED_MARGIN:t("Движение до стопа с издержками исчерпывает расчётную маржу. Уменьшите плечо.",
      "The move to the stop plus costs exhausts the estimated margin. Lower the leverage."),
    VENUE_LEVERAGE_LIMIT:t("Плечо не соответствует спецификации этого контракта.",
      "Leverage does not match this contract's specification."),
    SIZE_BELOW_VENUE_MINIMUM:t("При этих лимитах размер ниже минимума биржи.",
      "These limits produce a size below the venue minimum."),
    PERPETUAL_ACCOUNT_UNAVAILABLE:t("Подключение Mainnet для этой биржи недоступно.",
      "This venue's Mainnet connection is unavailable."),
    PERPETUAL_FEE_UNAVAILABLE:t("Биржа не подтвердила тариф фьючерсов для счёта. Можно ввести оценку вручную.",
      "The venue did not confirm a futures fee for this account. You can enter an estimate."),
    PERPETUAL_VENUE_DISABLED:t("Фьючерсные данные этой биржи пока закрыты на сервере.",
      "This venue's futures data is not enabled on the server."),
    STALE_MARKET:t("Рыночный снимок устарел. Запросите его снова.","The market snapshot expired. Refresh it."),
    RATE_LIMITED:t("Слишком много запросов. Повторите позже.","Too many requests. Try again shortly."),
  };
  const run=async (marketOnly:boolean)=>{
    if (busy) return;
    setBusy(true);
    setMessage("");
    setPreview(null);
    if (marketOnly) setMarket(null);
    try{
      const {venue,base,feeSource,wallet,fundingSettlements,...terms}=form;
      const response=await request(marketOnly
        ?{action:"preview-perpetual",view:"market",venue,base}
        :{action:"preview-perpetual",venue,base,...terms,fundingSettlements:Number(fundingSettlements),
          feeSource:feeSource==="estimate"?"estimate":venue==="hyperliquid"?"wallet":"connected",
          ...(feeSource==="account"&&venue==="hyperliquid"?{wallet}:{}),
          ...(feeSource==="account"&&connection?{accountId:connection.id}:{})});
      if (!response.ok||response.tradingAuthorized!==false)
        throw Error(response.code??"PERPETUAL_MARKET_UNAVAILABLE");
      if (marketOnly&&response.market){setMarket(response.market);return;}
      if (!marketOnly&&response.quantity&&response.notional&&response.instrument){
        setPreview(response as Preview);return;
      }
      throw Error("PERPETUAL_MARKET_UNAVAILABLE");
    }catch(error){
      const code=error instanceof Error?error.message:"";
      setMessage(labels[code as keyof typeof labels]??t("Фьючерсные данные сейчас недоступны.",
        "Futures data is currently unavailable."));
    }finally{setBusy(false);}
  };
  const onSubmit=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();void run(false);};
  const numeric=(name:keyof Pick<Form,"availableMargin"|"lossBudget"|"stopPrice"|"takerFeeBps"|"exitSlippageBps"|"leverage"|"fundingSettlements">,label:string,help?:string)=>
    <label>{label}<input inputMode={name==="leverage"||name==="fundingSettlements"?"numeric":"decimal"}
      required maxLength={24} value={form[name]} onChange={e=>change(name,e.target.value.replace(",", "."))}/>
      {help&&<small>{help}</small>}</label>;

  return <section className="vc-ex-field-card vc-ex-perpetual" aria-labelledby="vc-ex-perpetual-title">
    <header><strong id="vc-ex-perpetual-title">{t("Фьючерсы · расчёт позиции","Futures · position preview")}</strong></header>
    <p>{t("Бессрочные контракты · изолированная маржа · односторонний режим",
      "Perpetuals · isolated margin · one-way mode")}</p>
    <form onSubmit={onSubmit}>
      <fieldset disabled={busy}>
        <div className="vc-ex-perpetual-grid">
          <label>{t("Биржа","Exchange")}<select value={form.venue}
            onChange={e=>change("venue",e.target.value as Form["venue"])}>
            {venues.map(([value,name])=><option key={value} value={value}>{name}</option>)}
          </select></label>
          <label>{t("Актив","Asset")}<select value={form.base}
            onChange={e=>change("base",e.target.value as Form["base"])}>
            {["BTC","ETH","SOL"].map(base=><option key={base}>{base}</option>)}
          </select></label>
        </div>
        <button type="button" className="vc-ex-refresh" onClick={()=>void run(true)}>
          {t("Обновить цену и funding","Refresh mark price and funding")}
        </button>
        {market&&<div className="vc-ex-existing" role="status">
          {market.instrument} · Mark {market.markPrice} {market.quoteCurrency} · Funding {market.fundingRate} {t("(доля)","(fraction)")}
          {market.fundingIntervalMinutes&&<> · {t("интервал","interval")} {market.fundingIntervalMinutes} {t("мин","min")}</>}
          {market.nextFundingAt&&<> · {t("следующий расчёт","next settlement")} {new Date(market.nextFundingAt)
            .toLocaleTimeString(ru?"ru-RU":"en-GB",{timeZone:"UTC",hour:"2-digit",minute:"2-digit"})} UTC</>}
          {market.maximumLeverage&&<> · {t("До","Up to")} {market.maximumLeverage}× {t("по спецификации","per specification")}</>}
        </div>}
        <div className="vc-ex-perpetual-grid">
          <label>{t("Направление","Direction")}<select value={form.side}
            onChange={e=>change("side",e.target.value as Form["side"])}>
            <option value="LONG">Long</option><option value="SHORT">Short</option>
          </select></label>
          {numeric("leverage",t("Плечо, ×","Leverage, ×"))}
          {numeric("availableMargin",t("Бюджет маржи","Margin budget")+", "+settlement)}
          {numeric("lossBudget",t("Лимит потерь для расчёта","Loss budget for sizing")+", "+settlement)}
          {numeric("stopPrice",t("Цена стопа","Stop price")+", "+settlement)}
          {numeric("exitSlippageBps",t("Проскальзывание выхода, б.п.","Exit slippage, bps"))}
          {numeric("fundingSettlements",t("Ожидаемые расчёты funding","Expected funding settlements"),
            t("Количество начислений за время позиции.","Number of settled payments while holding."))}
          <label>{t("Источник комиссии","Fee source")}<select value={form.feeSource}
            onChange={e=>change("feeSource",e.target.value as Form["feeSource"])}>
            <option value="estimate">{t("Ввести оценку","Enter estimate")}</option>
            <option value="account" disabled={form.venue!=="hyperliquid"&&!connection}>
              {form.venue==="hyperliquid"?t("По публичному адресу","From public address"):
                t("Подключённый счёт Mainnet","Connected Mainnet account")}
            </option>
          </select></label>
          {form.feeSource==="estimate"&&numeric("takerFeeBps",t("Taker на одну сторону, б.п.","Taker per side, bps"),
            t("1 б.п. = 0,01%.","1 bp = 0.01%."))}
          {form.feeSource==="account"&&form.venue==="hyperliquid"&&<label>
            {t("Публичный адрес","Public address")}<input required maxLength={42} value={form.wallet}
              placeholder="0x…" onChange={e=>change("wallet",e.target.value.trim())}/>
          </label>}
        </div>
        <button className="vc-ex-primary" type="submit"
          disabled={form.feeSource==="account"&&form.venue!=="hyperliquid"&&!connection}>
          {busy?t("Проверяем…","Checking…"):t("Рассчитать позицию","Preview position")}
        </button>
      </fieldset>
    </form>
    {message&&<p role="alert">{message}</p>}
    {preview&&<dl className="vc-ex-perpetual-grid" aria-live="polite">
      <div><dt>{t("Размер","Size")}</dt><dd>{preview.quantity} {preview.quantityUnit==="CONTRACTS"
        ?t("контр.","contracts"):form.base}</dd></div>
      <div><dt>{t("Номинал","Notional")}</dt><dd>{preview.notional} {preview.settlement}</dd></div>
      <div><dt>{t("Начальная маржа","Initial margin")}</dt><dd>{preview.initialMargin} {preview.settlement}</dd></div>
      <div><dt>{t("Комиссия входа и выхода","Entry and exit fees")}</dt><dd>{preview.estimatedTradingFees} {preview.settlement}</dd></div>
      <div><dt>{t("Резерв на funding","Funding reserve")}</dt><dd>{preview.estimatedFundingReserve} {preview.settlement}</dd></div>
      <div><dt>{t("Расчётная потеря до стопа","Estimated loss to stop")}</dt><dd>{preview.estimatedStopLoss} {preview.settlement}</dd></div>
    </dl>}
    {preview&&<small>{t("Расчёт по mark price","Based on mark price")} {preview.markPrice} ·
      {t(" комиссия"," fee")} {preview.takerFeeBps} {t("б.п.","bps")} · {preview.feeSource==="estimate"
        ?t("введённая оценка","entered estimate"):t("тариф биржи","venue fee schedule")}</small>}
    {preview&&preview.feeSource!=="estimate"&&<small>
      {t("Параметры счёта","Account settings")} · {preview.accountSettings?
        [preview.accountSettings.positionMode,preview.accountSettings.marginMode,
          preview.accountSettings.leverage?preview.accountSettings.leverage+"×":null,
          preview.accountSettings.autoAddMargin===true?t("автопополнение маржи","auto-add margin"):null
        ].filter(value=>value&&value!=="UNVERIFIED").join(" · ")||t("нет подтверждения","unverified"):
        t("нет подтверждения","unverified")}
    </small>}
    <small>{t("Оценка по mark price. Цена ликвидации, баланс и допуск к исполнению проверяются отдельно.",
      "Mark-based estimate. Liquidation price, account balance and execution approval are separate checks.")}</small>
  </section>;
}
