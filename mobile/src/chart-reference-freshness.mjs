// Recheck the original chart receipt at the point of mobile UI use.
// Use the chart receipt 180s window, with a stricter post-settlement gate for AI context.
// Calendar and unsupported Hyperliquid intervals are deliberately excluded.
const spans=Object.freeze({"1m":60000,"3m":180000,"5m":300000,"15m":900000,"30m":1800000,"1h":3600000,"2h":7200000,"4h":14400000,"8h":28800000,"12h":43200000,"1d":86400000});
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
export function currentChartReference(chart,now=Date.now()){
 if(!chart||chart.state!=="READY"||chart.venue!=="Hyperliquid"||!Object.hasOwn(spans,chart.interval)||!stamp(now)||!stamp(chart.close)||!stamp(chart.fetchedAt))return null;
 if(chart.close>=chart.fetchedAt||chart.fetchedAt>now||now-chart.fetchedAt>180000)return null;
 const span=spans[chart.interval],latest=Math.floor((now-2000)/span)*span-1;
 // Do not promote a pre-settlement capture merely because the clock advanced.
 if(chart.close!==latest||(chart.close+1)%span!==0||chart.fetchedAt<chart.close+1+2000)return null;
 return chart;
}
export function displayChartReference(chart,now=Date.now()){
 if(chart?.state==="READY"&&!currentChartReference(chart,now))return {...chart,state:"STALE",point:null,selected:null};
 return chart;
}
