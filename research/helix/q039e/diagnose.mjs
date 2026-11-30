// Q039E frozen start/end interval diagnostics, no execution.
export function diagnose(csv,rest,raw){
 const H=300000,T=Date.UTC(2026,10,20),E=T+288*H,ok=(x,m)=>{if(!x)throw Error(m)},pos=x=>typeof x==="string"&&x.trim()!==""&&Number.isFinite(Number(x))&&Number(x)>0;
 const lines=csv.trimEnd().split(/\r?\n/);ok(lines.shift()==="create_time,symbol,sum_open_interest,sum_open_interest_value,count_toptrader_long_short_ratio,sum_toptrader_long_short_ratio,count_long_short_ratio,sum_taker_long_short_vol_ratio"&&lines.length===288,"CSV_SCHEMA");
 const cm=new Map();for(const l of lines){const a=l.split(","),t=Date.parse(a[0].replace(" ","T")+"Z");ok(a.length===8&&a[1]==="BTCUSDT"&&a.slice(2).every(pos)&&t>=T&&t<E&&(t-T)%H===0&&!cm.has(t),"CSV_ROW");cm.set(t,Number(a[7]));}
 const a=rest.records.find(x=>x.kind==="taker"),rs=a.result.structuredContent.result,ks=raw.result.structuredContent.result;
 ok(raw.args.symbol==="BTCUSDT"&&raw.args.interval==="5m"&&raw.args.startTime===T-H&&raw.args.endTime===E-1&&raw.args.limit===289&&ks.length===289&&!raw.result.isError&&rs.length===288&&!a.result.isError,"SOURCE");
 const km=new Map(),rm=new Map();
 // Decimal volume arithmetic uses exact scaled integers, not floating-point subtraction.
 function milli(x){ok(typeof x==="string"&&/^\d+(\.\d{1,3}0*)?$/.test(x),"VOLUME_PRECISION");const [w,f=""]=x.split(".");return BigInt(w)*1000n+BigInt((f+"000").slice(0,3));}
 ks.forEach((x,i)=>{const t=T-H+i*H;ok(x.length===12&&x[0]===t&&x[6]===t+H-1&&pos(x[5])&&pos(x[9]),"KLINE");const total=milli(x[5]),buy=milli(x[9]),sell=total-buy;ok(sell>0n,"VOLUME");km.set(t,{buy,sell,ratio:Number(buy)/Number(sell)});});
 rs.forEach((x,i)=>{ok(x.timestamp===T-H+i*H&&[x.buyVol,x.sellVol,x.buySellRatio].every(pos),"REST");rm.set(x.timestamp,{buy:milli(x.buyVol),sell:milli(x.sellVol),ratio:Number(x.buySellRatio)});});
 function compare(name,left,right,offset,volumes){const ds=[];let buy=0,sell=0,exact=0;for(const [t,v] of left){const w=right.get(t+offset);if(w===undefined)continue;const x=typeof v==="number"?v:v.ratio,y=typeof w==="number"?w:w.ratio;if(volumes){if(v.buy===w.buy)buy++;if(v.sell===w.sell)sell++;}if(x===y)exact++;ds.push(Math.abs(x-y));}return {name,offsetMinutes:offset/H*5,n:ds.length,exactRatios:exact,withinHalf4dp:ds.filter(x=>x<=.00005+1e-12).length,meanAbs:ds.reduce((s,x)=>s+x,0)/ds.length,maxAbs:Math.max(...ds),...(volumes?{exactBuyVolumes:buy,exactSellVolumes:sell}:{})};}
 return {classification:"INTERVAL_SEMANTICS_DIAGNOSTIC_ONLY",comparisons:[compare("REST to kline",rm,km,0,true),compare("REST to kline",rm,km,-H,true),compare("CSV to kline",cm,km,0,false),compare("CSV to kline",cm,km,-H,false),compare("CSV to REST",cm,rm,0,false),compare("CSV to REST",cm,rm,-H,false)],publicationTimingVerified:false,officialZipVerified:false,executionAuthorized:false,holdoutActivated:false};
}
