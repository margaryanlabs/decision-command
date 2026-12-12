export function describeObservation(symbol,book,trades){
 const base={symbol,classification:"REST_OBSERVATION_ONLY",forwardEligible:false,liveAuthorized:false,paperAuthorized:false};
 const reject=reason=>({...base,status:"REJECTED",reason});
 const pos=x=>typeof x==="string"&&x.trim()!==""&&Number.isFinite(Number(x))&&Number(x)>0;
 const time=x=>Number.isSafeInteger(x)&&x>0;
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!book||!time(book.E)||!time(book.T)||book.E<book.T||!Number.isSafeInteger(book.lastUpdateId)||book.lastUpdateId<=0)return reject("BOOK_IDENTITY_OR_TIME");
 const valid=(a,side)=>Array.isArray(a)&&a.length===20&&a.every((v,i)=>Array.isArray(v)&&v.length===2&&v.every(pos)&&(!i||side*(Number(v[0])-Number(a[i-1][0]))>0));
 if(!valid(book.bids,-1)||!valid(book.asks,1))return reject("BOOK_LEVELS");
 const bid=Number(book.bids[0][0]),ask=Number(book.asks[0][0]);
 if(!(ask>bid))return reject("CROSSED_BOOK");
 if(!Array.isArray(trades)||trades.length<1||trades.length>20||trades.some((t,i)=>!t||!Number.isSafeInteger(t.a)||t.a<0||!time(t.T)||!pos(t.p)||!pos(t.q)||typeof t.m!=="boolean"||(i&&(t.a!==trades[i-1].a+1||t.T<trades[i-1].T))))return reject("TRADE_PAGE_INVALID");
 const round=x=>+x.toFixed(8),notional=(levels,n)=>levels.slice(0,n).reduce((s,[p,q])=>s+Number(p)*Number(q),0);
 const depth=[5,20].map(n=>{const b=notional(book.bids,n),a=notional(book.asks,n);return {levels:n,bidQuote:round(b),askQuote:round(a),imbalance:round((b-a)/(b+a))};});
 const sum=maker=>trades.filter(t=>t.m===maker).reduce((s,t)=>s+Number(t.p)*Number(t.q),0),buy=sum(false),sell=sum(true),mid=(bid+ask)/2;
 if(![buy,sell,mid,...depth.flatMap(x=>[x.bidQuote,x.askQuote,x.imbalance])].every(Number.isFinite)||!(buy+sell>0))return reject("NONFINITE_METRIC");
 return {...base,status:"DESCRIPTIVE_ONLY",book:{exchangeEventTime:book.E,exchangeTransactionTime:book.T,lastUpdateId:book.lastUpdateId,bid,ask,spreadBps:round((ask-bid)/mid*10000),depth},tradePage:{count:trades.length,firstId:trades[0].a,lastId:trades.at(-1).a,firstExchangeTime:trades[0].T,lastExchangeTime:trades.at(-1).T,spanMs:trades.at(-1).T-trades[0].T,buyQuote:round(buy),sellQuote:round(sell),imbalance:round((buy-sell)/(buy+sell))},synchronized:false,latencyMs:null,markout:null};
}
