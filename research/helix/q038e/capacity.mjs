import {transitions} from '../q038c/transitions.mjs';
function capacity(rows,validate){
 validate(rows);
 const H=3600000,end=Date.UTC(2026,10,23),S=["BTCUSDT","ETHUSDT","SOLUSDT"];
 const times=[...new Set(rows.map(x=>x.t))].sort((a,b)=>a-b).filter(t=>[1,9,17].includes(new Date(t).getUTCHours())&&t+6*H<end);
 const slots=times.map(t=>{const a=S.map(s=>rows.find(x=>x.symbol===s&&x.t===t));const p=a.map(x=>Math.sign(x.priceBps)),o=a.map(x=>Math.sign(x.oiBps));const eligible=new Set(p).size===1&&p[0]!==0&&o.includes(1)&&o.includes(-1);
 const sorted=a.slice().sort((x,y)=>y.oiBps-x.oiBps||x.symbol.localeCompare(y.symbol));return {t,eligible,pair:eligible?{long:p[0]>0?sorted[0].symbol:sorted[2].symbol,short:p[0]>0?sorted[2].symbol:sorted[0].symbol}:null};});
 return {scheduled:slots.length,eligible:slots.filter(x=>x.eligible).length,distinctGroups:slots.filter(x=>x.eligible).length,slots,minimum:60,minimumPerWindow:30,windowsAvailable:1,executionAuthorized:false};
}
export function inspect(rows){return capacity(rows,transitions);}
