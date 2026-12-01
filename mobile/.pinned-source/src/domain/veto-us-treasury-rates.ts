/** Daily Treasury par yields: official published daily reference rates, never tradable bond prices. */
export const TREASURY_TENORS = [
  { key:"1 Mo", label:"1M", months:1 },
  { key:"3 Mo", label:"3M", months:3 },
  { key:"6 Mo", label:"6M", months:6 },
  { key:"1 Yr", label:"1Y", months:12 },
  { key:"2 Yr", label:"2Y", months:24 },
  { key:"3 Yr", label:"3Y", months:36 },
  { key:"5 Yr", label:"5Y", months:60 },
  { key:"7 Yr", label:"7Y", months:84 },
  { key:"10 Yr", label:"10Y", months:120 },
  { key:"20 Yr", label:"20Y", months:240 },
  { key:"30 Yr", label:"30Y", months:360 },
] as const;
export type TreasuryTenor = (typeof TREASURY_TENORS)[number]["label"];
export type TreasuryYieldRow = {
  date: string; timeMs: number;
  yields: Partial<Record<TreasuryTenor, number>>;
};
export type TreasuryRatesResult = {
  source:"US_TREASURY_PAR"; year:number; series:TreasuryYieldRow[];
  latest:TreasuryYieldRow; spread2s10sBps:number|null; spread3m10yBps:number|null;
  retrievedAt:string; sourceUrl:string; disclosure:string;
};
const validDate = (text:string,expectedYear:number):{date:string;timeMs:number}|null => {
  const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if(!m)return null;
  const month=Number(m[1]),day=Number(m[2]),year=Number(m[3]);
  if(year!==expectedYear||month<1||month>12||day<1||day>31)return null;
  const timeMs=Date.UTC(year,month-1,day),date=new Date(timeMs).toISOString().slice(0,10);
  if(date!==[year,String(month).padStart(2,"0"),String(day).padStart(2,"0")].join("-"))return null;
  return {date,timeMs};
};
function csvCells(line:string):string[]{
  const cells:string[]=[];let current="",quoted=false;
  for(let i=0;i<line.length;i++){
    const char=line[i]!;
    if(char==='"') {
      if(quoted&&line[i+1]==='"'){current+='"';i++;}
      else quoted=!quoted;
    }else if(char===","&&!quoted){cells.push(current.trim());current="";}
    else current+=char;
  }
  if(quoted)throw Error("TREASURY_INVALID_CSV");
  cells.push(current.trim());
  return cells;
}
export function parseTreasuryCsv(csv:string,year:number,now:number=Date.now()):TreasuryYieldRow[]{
  if(!Number.isInteger(year)||year<1990||year>new Date(now).getUTCFullYear())throw Error("TREASURY_INVALID_YEAR");
  const lines=csv.replace(/^\uFEFF/,"").split(/\r?\n/).filter(line=>line.trim().length>0);
  if(lines.length<2||lines.length>380)throw Error("TREASURY_INVALID_CSV");
  const header=csvCells(lines[0]!);
  if(new Set(header).size!==header.length)throw Error("TREASURY_INVALID_CSV");
  const dateCol=header.indexOf("Date");
  const tenors=TREASURY_TENORS.map(x=>({...x,col:header.indexOf(x.key)}));
  if(dateCol<0||tenors.some(x=>x.col<0))throw Error("TREASURY_SCHEMA_MISMATCH");
  const found=new Set<string>(),parsed:TreasuryYieldRow[]=[];
  for(const line of lines.slice(1)){
    const cells=csvCells(line);
    if(cells.length!==header.length)throw Error("TREASURY_INVALID_CSV");
    const date=validDate(cells[dateCol]!,year);
    if(!date||date.timeMs>Date.now()+86400000||date.timeMs>now+86400000)
      throw Error("TREASURY_INVALID_DATE");
    if(found.has(date.date))throw Error("TREASURY_DUPLICATE_DATE");
    found.add(date.date);
    const yields:Partial<Record<TreasuryTenor,number>>={};
    for(const x of tenors){
      const raw=cells[x.col]!;
      if(raw===""||raw==="N/A"||raw==="NA")continue;
      if(!/^-?\d+(?:\.\d+)?$/.test(raw))throw Error("TREASURY_INVALID_RATE");
      const rate=Number(raw);
      if(!Number.isFinite(rate)||rate < -5||rate > 30)throw Error("TREASURY_INVALID_RATE");
      yields[x.label]=rate;
    }
    if(Object.keys(yields).length>=6)parsed.push({...date,yields});
  }
  parsed.sort((a,b)=>a.timeMs-b.timeMs);
  if(parsed.length<5)throw Error("TREASURY_INSUFFICIENT_HISTORY");
  const latest=parsed.at(-1)!;
  if(latest.yields["2Y"]===undefined||latest.yields["10Y"]===undefined)
    throw Error("TREASURY_MISSING_BENCHMARKS");
  return parsed;
}
export function summarizeTreasuryRates(
  csv:string,year:number,now:number=Date.now(),
):TreasuryRatesResult {
  const series=parseTreasuryCsv(csv,year,now),latest=series.at(-1)!;
  const spread=(a:TreasuryTenor,b:TreasuryTenor)=>{
    const left=latest.yields[a],right=latest.yields[b];
    return left===undefined||right===undefined?null:Math.round((right-left)*10000)/100;
  };
  return {
    source:"US_TREASURY_PAR",year,series,latest,
    spread2s10sBps:spread("2Y","10Y"),spread3m10yBps:spread("3M","10Y"),
    retrievedAt:new Date(now).toISOString(),
    sourceUrl:"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve",
    disclosure:"U.S. Department of the Treasury daily par yield curve (constant maturity). Official published daily rates in percent. Not bond execution quotes, a live stream, a prediction, or a complete world bond market.",
  };
}
