/** Official EIA spot price series via FRED; historical observations, not futures. */
export const ENERGY_SERIES = {WTI:{id:"DCOILWTICO",unit:"USD/barrel"},BRENT:{id:"DCOILBRENTEU",unit:"USD/barrel"},NATGAS:{id:"DHHNGSP",unit:"USD/MMBtu"}} as const;
export type EnergySymbol=keyof typeof ENERGY_SERIES;
const ids=["ENERGY_SPOT","ENERGY_RETURN20","ENERGY_RANGE20"] as const;
type Receipt={id:typeof ids[number];status:"OBSERVED"|"UNAVAILABLE";source:string;sourceUrl:string|null;period:string|null;retrievedAt:string|null;value:number|null;unit:string|null;detail:string|null};
const DAY=86400000;
export function energyReceipts(csv:string|null,symbol:EnergySymbol,now:number):Receipt[]{
  const blank=():Receipt[]=>ids.map(id=>({id,status:"UNAVAILABLE",source:"EIA via FRED",sourceUrl:null,period:null,retrievedAt:null,value:null,unit:null,detail:null}));
  const rows=energyHistory(csv,symbol,now);
  if(!rows)return blank();
  const last=rows.at(-1)!;
  const spec=ENERGY_SERIES[symbol];
  const recent=rows.slice(-21);
  const usable=recent.length===21&&last.time-recent[0]!.time<=45*DAY&&recent.every((p,i)=>i===0||p.time-recent[i-1]!.time<=7*DAY);
  const ret=usable&&recent.every(p=>p.price>0)?(last.price/recent[0]!.price-1)*100:null;
  const range=usable?Math.max(...recent.map(p=>p.price))-Math.min(...recent.map(p=>p.price)):null;
  const values=[last.price,ret,range];
  return blank().map((r,i)=>{
    const value=values[i];if(value==null||!Number.isFinite(value))return r;
    return {...r,status:"OBSERVED",sourceUrl:"https://fred.stlouisfed.org/series/"+spec.id,period:last.date,retrievedAt:new Date(now).toISOString(),value,unit:i===1?"% 20 observation return":spec.unit,detail:symbol+(i===2?" · 21 observation range":"")};
  });
}

/** Same strict EIA parser for the public history and Council receipts. */
export function energyHistory(csv:string|null,symbol:EnergySymbol,now:number):{date:string;time:number;price:number}[]|null{
  if(!csv||csv.length>100000||!Number.isSafeInteger(now)||now<=0)return null;
  const spec=ENERGY_SERIES[symbol],lines=csv.trim().replace(/^\uFEFF/,"").split(/\r?\n/);
  if(lines.length>1000||!["observation_date,"+spec.id,"DATE,"+spec.id].includes(lines[0]??""))return null;
  const rows:{date:string;time:number;price:number}[]=[];
  let previous=0;
  for(const line of lines.slice(1)){
    const fields=line.split(","),date=fields[0],raw=fields[1];
    if(fields.length!==2||!date||raw===undefined||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
    const time=Date.parse(date+"T00:00:00Z");
    if(!Number.isFinite(time)||time<=previous||time>now||new Date(time).toISOString().slice(0,10)!==date)return null;
    previous=time;
    if(raw===""||raw===".")continue;
    if(!/^-?\d+(?:\.\d+)?$/.test(raw))return null;
    const price=Number(raw);
    if(!Number.isFinite(price)||(symbol!=="WTI"&&price<0))return null;
    rows.push({date,time,price});
  }
  const last=rows.at(-1);
  if(!last||now-last.time>14*DAY)return null;
  return rows;
}
