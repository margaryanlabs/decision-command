// UI reference from the existing admitted comparison renderer, not server AI evidence.
type Market={coin:string;base:string;quote:string;venue:string;kind:string};
type Point={id:string;kind:string;state:string;source:string;symbol:string;interval:string;asOf:number;confirmedAt:number;price:number};
export function comparisonContext({market,interval,status,historical,resultStatus,close,point,now=Date.now()}:{market:Market|null;interval:string;status:string;historical:boolean;resultStatus:string;close:number|null;point:Point|null;now?:number}){
 if(!market||market.venue!=="Hyperliquid"||!["spot","perp"].includes(market.kind))return null;
 const validClose=typeof close==="number"&&Number.isSafeInteger(close)&&close>=1e12&&close<now&&close<4102444800000;
 const state=historical?"REPLAY":status==="current"&&resultStatus==="READY"&&validClose?"READY":status==="stale"?"STALE":"INSUFFICIENT";
 const selected=state==="READY"&&point&&point.source==="Hyperliquid/candleSnapshot"&&point.symbol===market.coin&&point.interval===interval&&point.asOf===Number(close)+1&&point.confirmedAt<=point.asOf&&Number.isFinite(point.price)&&point.price>0?point:null;
 return {coin:market.coin,base:market.base,quote:market.quote,venue:market.venue,kind:market.kind,interval,state,close:validClose?close:null,selected:selected?.id??null,point:selected};
}
