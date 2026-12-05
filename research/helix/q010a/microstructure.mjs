// Q010A: read-only offline research, no order authority.
export function analyzeBook(book){
 const pos=x=>(typeof x==="string"||typeof x==="number")&&String(x).trim()!==""&&Number.isFinite(Number(x))&&Number(x)>0;
 if(!book||!Number.isSafeInteger(book.lastUpdateId)||book.lastUpdateId<0||!Number.isSafeInteger(book.E)||book.E<=0)throw Error("INVALID_BOOK_METADATA");
 const parse=(rows,side)=>{if(!Array.isArray(rows)||!rows.length)throw Error("EMPTY_BOOK");return rows.map((r,i)=>{if(!Array.isArray(r)||r.length!==2||!r.every(pos))throw Error("INVALID_LEVEL");const p=Number(r[0]),q=Number(r[1]);if(i&&(side==="bid"?p>=Number(rows[i-1][0]):p<=Number(rows[i-1][0])))throw Error("UNSORTED_BOOK");return {p,q};});};
 const bids=parse(book.bids,"bid"),asks=parse(book.asks,"ask");
 const bid=bids[0].p,ask=asks[0].p;if(bid>=ask)throw Error("CROSSED_BOOK");
 const mid=(bid+ask)/2,spreadBps=(ask-bid)/mid*10000,microprice=(ask*bids[0].q+bid*asks[0].q)/(bids[0].q+asks[0].q);
 const bands=[5,10,25].map(bps=>{const lower=mid*(1-bps/10000),upper=mid*(1+bps/10000),b=bids.filter(x=>x.p>=lower).reduce((s,x)=>s+x.p*x.q,0),a=asks.filter(x=>x.p<=upper).reduce((s,x)=>s+x.p*x.q,0);return {bps,bidQuote:b,askQuote:a,imbalance:b+a?(b-a)/(b+a):null,bidCoverage:bids.at(-1).p<=lower,askCoverage:asks.at(-1).p>=upper};});
 const sweep=(side,target)=>{const levels=side==="BUY"?asks:bids,qty=target/mid;let remaining=qty,quote=0,used=0;for(const l of levels){if(remaining<=qty*1e-12)break;const take=Math.min(l.q,remaining);remaining-=take;quote+=take*l.p;used++;}if(remaining>qty*1e-12)return {side,target,quantity:qty,status:"INSUFFICIENT_VISIBLE_DEPTH",unfilledQty:remaining,liveAuthorized:false};const vwap=quote/(qty-remaining),adverseBps=(side==="BUY"?vwap/mid-1:1-vwap/mid)*10000;return {side,target,quantity:qty,status:"DISPLAYED_DEPTH_PROXY",vwap,adverseBps,feeBpsAssumed:7,totalOneSideBps:adverseBps+7*quote/target,levelsUsed:used,liveAuthorized:false};};
 return {mid,bid,ask,spreadBps,microprice,bands,sweeps:[1000,10000,50000].flatMap(t=>["BUY","SELL"].map(s=>sweep(s,t))),exchangeTime:book.E,lastUpdateId:book.lastUpdateId,liveAuthorized:false,paperAuthorized:false};
}
export function analyzeFlow(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error("EMPTY_FLOW");
 let buy=0,sell=0,buyCount=0,sellCount=0;
 rows.forEach((r,i)=>{if(!Number.isSafeInteger(r.a)||r.a<0||!Number.isSafeInteger(r.T)||r.T<=0||typeof r.m!=="boolean"||[r.p,r.q].some(v=>typeof v!=="string"||!v.trim()||!Number.isFinite(Number(v))||Number(v)<=0)||(i&&(r.a<=rows[i-1].a||r.T<rows[i-1].T)))throw Error("INVALID_FLOW");const n=Number(r.p)*Number(r.q);if(r.m){sell+=n;sellCount++;}else{buy+=n;buyCount++;}});
 return {count:rows.length,buyCount,sellCount,buyQuote:buy,sellQuote:sell,signedQuote:buy-sell,imbalance:(buy-sell)/(buy+sell),firstTime:rows[0].T,lastTime:rows.at(-1).T,durationMs:rows.at(-1).T-rows[0].T,idGaps:rows.slice(1).filter((r,i)=>r.a!==rows[i].a+1).length,classification:"DESCRIPTIVE_FLOW_NOT_TOXICITY",liveAuthorized:false};
}
export function observe(book,trades,acquisition){
 const b=analyzeBook(book),f=analyzeFlow(trades);
 if(!acquisition||![acquisition.bookStart,acquisition.bookEnd,acquisition.tradeStart,acquisition.tradeEnd].every(Number.isSafeInteger)||acquisition.bookStart>acquisition.bookEnd||acquisition.bookEnd>acquisition.tradeStart||acquisition.tradeStart>acquisition.tradeEnd)throw Error("INVALID_ACQUISITION");
 const bookAgeMs=acquisition.bookEnd-b.exchangeTime,tradeAgeMs=acquisition.tradeEnd-f.lastTime,skewMs=f.lastTime-b.exchangeTime;
 const timing=bookAgeMs< -1000||tradeAgeMs< -1000?"CLOCK_INCONSISTENCY":bookAgeMs>5000||tradeAgeMs>5000?"STALE_OR_DELAYED":"RECENT_UNSYNCHRONIZED";
 return {book:b,flow:f,timing,bookAgeMs,tradeAgeMs,skewMs,classification:"SNAPSHOT_RESEARCH_ONLY",liveAuthorized:false,paperAuthorized:false};
}
