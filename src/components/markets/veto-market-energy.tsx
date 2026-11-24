import { useEffect, useState } from "react";
import type { EnergySymbol } from "@/domain/veto-council-energy";
import { parseEnergyMarketReadout, type EnergyMarketReadout } from "@/domain/veto-energy-market-readout";
import "./veto-market-energy.css";

const MARKETS = [
  {symbol:"WTI",en:"WTI crude oil",ru:"Нефть WTI"},
  {symbol:"BRENT",en:"Brent crude oil",ru:"Нефть Brent"},
  {symbol:"NATGAS",en:"Henry Hub natural gas",ru:"Газ Henry Hub"},
] as const;
type Result = { state:"loading"|"unavailable" } | {state:"observed"; data:EnergyMarketReadout};
function EnergyCard({symbol,ru,name,attempt}:{symbol:EnergySymbol;ru:boolean;name:string;attempt:number}) {
  const [result,setResult] = useState<Result>({state:"loading"});
  useEffect(()=>{
    const controller = new AbortController();
    const timeout = window.setTimeout(()=>{
      controller.abort();
      setResult({state:"unavailable"});
    },15000);
    setResult({state:"loading"});
    void fetch("/api/eye-energy?" + new URLSearchParams({symbol}), {
      signal:controller.signal, headers:{Accept:"application/json"},
    }).then(async response => {
      if(!response.ok) throw Error("Unavailable");
      const parsed = parseEnergyMarketReadout(await response.json(),symbol,Date.now());
      if(!controller.signal.aborted) setResult(parsed ? {state:"observed",data:parsed} : {state:"unavailable"});
    }).catch(()=>{if(!controller.signal.aborted)setResult({state:"unavailable"});})
      .finally(()=>window.clearTimeout(timeout));
    return ()=>{window.clearTimeout(timeout);controller.abort();};
  },[symbol,attempt]);
  const fmt=(value:number)=>new Intl.NumberFormat(ru?"ru-RU":"en-US",{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
  const unit=ru?(symbol==="NATGAS"?"USD / млн БТЕ":"USD / барр."):symbol==="NATGAS"?"USD / MMBtu":"USD / bbl";
  return <article className="veto-energy-card">
    <header><span>{symbol}</span><h3>{name}</h3></header>
    {result.state==="observed"?<>
      <strong className="veto-energy-price">{fmt(result.data.spot)}</strong><small>{unit}</small>
      <dl>
        <div><dt>{ru?"Изменение за 20 наблюдений":"20-observation return"}</dt><dd>{result.data.return20===null?"—":fmt(result.data.return20)+"%"}</dd></div>
        <div><dt>{ru?"Диапазон за 21 наблюдение":"21-observation range"}</dt><dd>{result.data.range20===null?"—":fmt(result.data.range20)+" "+unit}</dd></div>
      </dl>
      <footer><span>{ru?"Дата наблюдения":"Observation date"}: <time dateTime={result.data.date}>{result.data.date}</time></span>
      <a href={result.data.sourceUrl} target="_blank" rel="noreferrer noopener">EIA / FRED ↗</a></footer>
    </>:<p role="status">{result.state==="loading"?(ru?"Загружаем наблюдения…":"Loading observations…"):(ru?"Данные временно недоступны":"Observations unavailable")}</p>}
  </article>;
}
export function VetoMarketEnergy({ru}:{ru:boolean}){
  const [attempt,setAttempt]=useState(0);
  return <section className="veto-energy" id="veto-markets-energy" aria-labelledby="veto-energy-title">
    <header className="veto-energy-heading"><div><small>VETO / ENERGY</small>
      <h2 id="veto-energy-title">{ru?"Энергетические рынки":"Energy markets"}</h2>
      <p>{ru?"Официальные спотовые наблюдения EIA. Не фьючерсные котировки и не поток реального времени.":"Official EIA spot observations. Not futures quotes or a real-time feed."}</p>
    </div><button type="button" onClick={()=>setAttempt(x=>x+1)}>{ru?"Обновить":"Refresh"}</button></header>
    <div className="veto-energy-grid">{MARKETS.map(m=><EnergyCard key={m.symbol} symbol={m.symbol} name={ru?m.ru:m.en} ru={ru} attempt={attempt}/>)}</div>
  </section>;
}
