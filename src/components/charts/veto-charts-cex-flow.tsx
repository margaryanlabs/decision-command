import {useEffect,useMemo,useState} from "react";
import type {VetoMarket} from "@/domain/veto-market-catalog";
import {chartBookDepthReadout} from "@/domain/chart-order-flow";
import {liveMarketStampCurrent} from "@/domain/veto-live-market";
import {deriveObservedSessionCvd} from "@/domain/veto-observed-cvd";
import {VetoChartFlowDetail} from "./veto-chart-flow-detail";
import {connectVetoMultiVenueMarket,emptyVetoMultiVenueMarket,vetoVenueFeed} from "@/data/market/veto-multivenue-market-stream";
import "./veto-charts-cex-flow.css";

/**
 * CEX tape and real top-20 book anchored to the selected verified Binance market.
 * This is independent of the chart's closed-bar feed and cannot authorize orders.
 */
export function VetoChartsCexFlow({market,ru}:{market:VetoMarket;ru:boolean}){
  const venue=market.binanceMarket==="usdm"?"binance-usdm" as const:"binance-spot" as const;
  const feed=useMemo(()=>{
    const candidate=vetoVenueFeed(venue,market.base);
    const expected=venue==="binance-usdm"?"BINANCE:USDM:":"BINANCE:SPOT:";
    return market.venue==="Binance"&&candidate&&market.quote===candidate.quote&&market.binanceSymbol===candidate.exchangeSymbol&&market.coin===expected+candidate.exchangeSymbol?candidate:null;
  },[venue,market.base,market.venue,market.quote,market.binanceSymbol,market.coin]);
  const [state,setState]=useState(()=>feed?emptyVetoMultiVenueMarket(feed):null);
  useEffect(()=>{
    if(!feed){setState(null);return;}
    setState(emptyVetoMultiVenueMarket(feed));
    return connectVetoMultiVenueMarket(feed,setState);
  },[feed]);
  // Re-evaluate freshness even if the transport stops emitting snapshots.
  const [,setSourceClock]=useState(()=>Date.now());
  useEffect(()=>{
    if(!feed)return;
    const tick=()=>setSourceClock(Date.now());
    const timer=window.setInterval(()=>{if(!document.hidden)tick();},1_000);
    document.addEventListener("visibilitychange",tick);
    window.addEventListener("offline",tick);
    window.addEventListener("online",tick);
    return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",tick);
      window.removeEventListener("offline",tick);window.removeEventListener("online",tick);};
  },[feed]);
  const tr=(en:string,translated:string)=>ru?translated:en;
  if(!feed||!state)return <section className="veto-cex-flow" data-cex-flow-unavailable role="status">{tr("Live order flow is not verified for this exact instrument.","Поток сделок и стакан для этого инструмента не подтверждены.")}</section>;
  const now=Date.now();
  const active=state.venue===feed.venue&&state.quote===feed.quote&&state.status!=="PAUSED"&&(typeof document==="undefined"||!document.hidden)&&(typeof navigator==="undefined"||navigator.onLine);
  const tradesCurrent=active&&state.status!=="CONNECTING"&&state.tradesCurrent&&liveMarketStampCurrent(state.tradesAt,now)&&state.trades[0]?.symbol===feed.symbol&&state.trades.some(t=>t.symbol===feed.symbol&&t.time===state.tradesAt);
  const bookCurrent=active&&state.status!=="CONNECTING"&&state.bookCurrent&&liveMarketStampCurrent(state.bookAt,now)&&state.book?.symbol===feed.symbol&&state.book.observedAt===state.bookAt;
  const feedState=!active?"PAUSED":tradesCurrent&&bookCurrent?"LIVE":state.status==="LIVE"?"DEGRADED":state.status;
  const depth=bookCurrent&&state.book?chartBookDepthReadout(state.book):null;
  const num=(n:number)=>new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumSignificantDigits:7}).format(n);
  const prints=tradesCurrent?state.trades.filter(t=>t.symbol===feed.symbol&&liveMarketStampCurrent(t.time,now)).sort((a,b)=>b.time-a.time).slice(0,6):[];
  // Reuse only the session arithmetic and freshness validation; the helper's Hyperliquid provenance is not a Binance receipt.
  const {status:cvdStatus,deltaQuote:cvdDelta}=deriveObservedSessionCvd({startedAt:state.session.startedAt,latestTradeAt:state.tradesAt,buyQuote:state.session.buyQuote,sellQuote:state.session.sellQuote,tradeCount:state.session.tradeCount,now,feedCurrent:tradesCurrent,connected:active});
  const age=(stamp:number|null)=>stamp===null||!Number.isFinite(stamp)?"—":Math.max(0,Math.floor((now-stamp)/1000))+(ru?" с":"s");
  const freshness=(verified:boolean,stamp:number|null)=>verified?tr("Current","Актуально")+" · "+age(stamp):
    !active?tr("Paused","Пауза"):state.status==="CONNECTING"?tr("Connecting","Подключение"):
    stamp===null?tr("No sample","Нет данных"):tr("Not current","Неактуально");
  const depthSource = !depth ? tr("Waiting for market depth", "Ожидаем стакан")
    : state.quality === "BINANCE_SEQUENCED_20" ? tr("Sequence-verified top 20", "20 уровней, последовательность проверена")
    : tr("Top 20 · WebSocket snapshots", "20 уровней · снимки WebSocket");
  const status = {
    LIVE: tr("Live data", "Данные в реальном времени"),
    CONNECTING: tr("Connecting to Binance", "Подключение к Binance"),
    DEGRADED: tr("Partial or delayed feed", "Частичный поток или задержка"),
    PAUSED: tr("Feed paused", "Поток приостановлен"),
  }[feedState];
  return <section className="veto-cex-flow" data-cex-flow data-source={venue} data-trade-authorized="false">
    <header className="veto-cex-flow__head">
      <div>
        <strong>{tr("VETO ORDER FLOW","VETO · ПОТОК СДЕЛОК")}</strong>
        <p>Binance {venue==="binance-spot"?"Spot":"USDⓈ-M Futures"} · {feed.exchangeSymbol} · {depthSource}</p>
      </div>
      <a href={"/scalp?symbol="+feed.base+"&venue="+venue}>{tr("Full Scalp","Открыть Scalp")}</a>
    </header>
    <div className="veto-cex-flow__meta">
      <span role="status" data-state={feedState}>{status}</span>
    </div>
    <div className="vcd-live-overview" data-vcd-live-overview data-trade-authorized="false">
      <div data-current={prints.length>0}><small>{tr("Last trade","Последняя сделка")}</small><strong>{prints.length?num(prints[0]!.price):"—"}</strong><span>{prints.length?feed.quote+" · "+new Date(prints[0]!.time).toISOString().slice(11,19)+" UTC":tr("No fresh executions","Нет свежих сделок")}</span></div>
      <div data-current={!!depth}><small>{tr("Spread","Спред")}</small><strong>{depth?num(depth.spreadBps)+" bps":"—"}</strong><span>{tr("Observed top of book","Лучшие заявки")}</span></div>
      <div data-current={!!depth}><small>{tr("Bid depth imbalance · 10 levels","Дисбаланс Bid/Ask · 10 уровней")}</small><strong>{depth?num(depth.imbalance*100)+"%":"—"}</strong><span>{tr("(Bid − Ask) / total · displayed orders","(Bid − Ask) / сумма · заявки")}</span></div>
      <div data-current={cvdStatus==="OBSERVED"&&cvdDelta!==null}><small>{tr("Session CVD","CVD сессии")}</small><strong>{cvdStatus==="OBSERVED"&&cvdDelta!==null?num(cvdDelta)+" "+feed.quote:"—"}</strong><span>{tr("This connection only","Только это подключение")}</span></div>
    </div>
    <div className="veto-cex-flow__meta vcd-live-receipt" role="group" aria-label={tr("Independent source freshness","Свежесть независимых источников")}>
      <span data-cex-trades-current={tradesCurrent} data-current={tradesCurrent}>{tr("Trades","Сделки")} · {freshness(tradesCurrent,state.tradesAt)}</span>
      <span data-cex-book-current={bookCurrent} data-current={bookCurrent}>L2 · {freshness(bookCurrent,state.bookAt)}</span>
      <span>{tr("CVD: this connection only","CVD: только за текущую сессию")}</span>
    </div>
    <div className="veto-cex-flow__panes">
      <section><h3>{tr("Bid / Ask depth","Стакан Bid / Ask")}</h3>
        {bookCurrent&&state.book?<div className="veto-cex-flow__depth">
          {([["bid",state.book.bids],["ask",state.book.asks]] as const).map(([side,levels])=>
            <table key={side} data-side={side}><thead><tr><th>{side==="bid"?"Bid":"Ask"}</th><th>{tr("Size","Объём")}</th></tr></thead>
              <tbody>{levels.slice(0,8).map(level=><tr key={level.price}><td>{num(level.price)}</td><td>{num(level.size)}</td></tr>)}</tbody>
            </table>)}
        </div>:<p>{tr("Awaiting verified Binance depth","Ожидаем подтверждённый стакан Binance")}</p>}
      </section>
      <section><h3>{tr("Time & Sales","Лента сделок")}</h3>
        {venue==="binance-usdm"&&<p>{tr("Venue-aggregated prints","Сделки сгруппированы биржей")}</p>}
        {prints.length?<table><thead><tr><th>{tr("UTC","UTC")}</th><th>{tr("Side","Сторона")}</th><th>{tr("Price","Цена")}</th><th>{tr("Size","Объём")}</th></tr></thead>
          <tbody>{prints.map(print=><tr key={print.id}>
            <td>{new Date(print.time).toISOString().slice(11,19)}</td>
            <td data-side={print.side==="B"?"bid":"ask"}>{print.side==="B"?"BUY":"SELL"}</td>
            <td>{num(print.price)}</td><td>{num(print.size)}</td>
          </tr>)}</tbody></table>:<p>{tr("Awaiting live executions","Ожидаем реальные исполнения")}</p>}
      </section>
    </div>
    <details>
      <summary>{tr("Footprint, Volume Profile and L2 session heatmap","След сделок, профиль объёма и тепловая карта L2")}</summary>
      <VetoChartFlowDetail symbol={feed.symbol} venueLabel={"Binance "+(venue==="binance-spot"?"Spot":"Futures")}
        trades={state.flowPrints} books={state.depthFrames}
        tradesCurrent={tradesCurrent} bookCurrent={bookCurrent}
        now={now} ru={ru}/>
    </details>
    <small>{tr("Exchange-specific public observations, not trading account data. No order execution. Snapshots show only top 20 levels.",
      "Публичные данные выбранной биржи, не данные торгового счёта. Ордера не отправляются. Только 20 уровней стакана.")}</small>
  </section>;
}
