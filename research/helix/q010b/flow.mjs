// Q010B offline only. Aggregate ID stitching and common-price snapshot changes.
import {analyzeBook,analyzeFlow} from "../q010a/microstructure.mjs";
export function stitchTrades(pages){
 if(!Array.isArray(pages)||!pages.length)throw Error("MISSING_PAGES");
 const map=new Map();let duplicates=0;
 for(const rows of pages){analyzeFlow(rows);for(const r of rows){const a=map.get(r.a);if(a){if(["p","q","T","m"].some(k=>a[k]!==r[k]))throw Error("CONFLICTING_DUPLICATE");duplicates++;}else map.set(r.a,r);}}
 const rows=[...map.values()].sort((a,b)=>a.a-b.a);analyzeFlow(rows);const segments=[],gaps=[];let s=null;
 for(const r of rows){if(!s||r.a!==s.lastId+1){if(s)gaps.push({afterId:s.lastId,beforeId:r.a,missingIds:r.a-s.lastId-1});s={firstId:r.a,lastId:r.a,firstTime:r.T,lastTime:r.T,count:0,cvdBase:0,cvdQuote:0,points:[]};segments.push(s);}
 const sign=r.m?-1:1,qty=Number(r.q),quote=qty*Number(r.p);s.cvdBase+=sign*qty;s.cvdQuote+=sign*quote;s.count++;s.lastId=r.a;s.lastTime=r.T;s.points.push({id:r.a,t:r.T,cvdBase:s.cvdBase,cvdQuote:s.cvdQuote});}
 return {uniqueCount:rows.length,duplicates,gaps,missingIds:gaps.reduce((a,g)=>a+g.missingIds,0),segments,classification:gaps.length?"GAPPED_SEGMENTS_ONLY":"CONTIGUOUS_OBSERVED_IDS_ONLY",liveAuthorized:false,paperAuthorized:false};
}
export function compareBooks(a,b){
 if(a?.symbol!==b?.symbol||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(a?.symbol)||a.venue!=="BINANCE"||b.venue!=="BINANCE"||a.market!=="USD_M_PERPETUAL"||b.market!=="USD_M_PERPETUAL")throw Error("IDENTITY_MISMATCH");
 const x=analyzeBook(a.book),y=analyzeBook(b.book);if(y.exchangeTime<=x.exchangeTime||y.lastUpdateId<x.lastUpdateId)throw Error("NONMONOTONIC_BOOK");
 function side(key){
 const prev=a.book[key].map(([p,q])=>[Number(p),Number(q)]),next=b.book[key].map(([p,q])=>[Number(p),Number(q)]),p=new Map(prev),n=new Map(next);
 const low=Math.max(Math.min(...p.keys()),Math.min(...n.keys())),high=Math.min(Math.max(...p.keys()),Math.max(...n.keys()));
 if(low>high)return {status:"NO_SHARED_PRICE_RANGE",addedQuote:null,removedQuote:null};
 let added=0,removed=0,count=0;
 for(const price of new Set([...p.keys(),...n.keys()]))if(price>=low&&price<=high){const d=((n.get(price)??0)-(p.get(price)??0))*price;if(d>0)added+=d;else removed-=d;count++;}
 return {status:"SHARED_RANGE_ONLY",low,high,count,addedQuote:added,removedQuote:removed,netQuote:added-removed};
 }
 const [bp,bq]=a.book.bids[0].map(Number),[ap,aq]=a.book.asks[0].map(Number),[bn,bqn]=b.book.bids[0].map(Number),[an,aqn]=b.book.asks[0].map(Number);
 const ofi=(bn>=bp?bqn:0)-(bn<=bp?bq:0)-(an<=ap?aqn:0)+(an>=ap?aq:0);
 const dt=y.exchangeTime-x.exchangeTime;
 const timing=a.metrics?.timing!=="RECENT_UNSYNCHRONIZED"||b.metrics?.timing!=="RECENT_UNSYNCHRONIZED"?"TIMING_UNVERIFIED":dt>60000?"LONG_GAP_SNAPSHOT_ONLY":"SHORT_GAP_SNAPSHOT_ONLY";
 return {symbol:a.symbol,elapsedMs:dt,midChangeBps:(y.mid/x.mid-1)*10000,bids:side("bids"),asks:side("asks"),bestLevelOfiProxy:ofi,timing,classification:"NET_DISPLAYED_CHANGES_NOT_CAUSAL_EVENTS",liveAuthorized:false,paperAuthorized:false};
}
