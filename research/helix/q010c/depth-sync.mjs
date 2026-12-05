// USD-M diff-depth synchronization; research only.
export function createDepthSync(symbol,{maxBuffer=2000,maxLevels=20000,maxAgeMs=5000}={}){
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||![maxBuffer,maxLevels,maxAgeMs].every(x=>Number.isSafeInteger(x)&&x>0))throw Error("INVALID_CONFIG");
 let state="BUFFERING",reason=null,buffer=[],bid=new Map(),ask=new Map(),last=null,lastE=null,received=null,coverage=null;
 const out=()=>({symbol,state,reason,lastUpdateId:last,eventTime:lastE,receivedAt:received,buffered:buffer.length,liveAuthorized:false,paperAuthorized:false});
 function fail(r){state="RESYNC_REQUIRED";reason=r;buffer=[];bid.clear();ask.clear();last=null;lastE=null;received=null;coverage=null;return out();}
 const id=x=>Number.isSafeInteger(x)&&x>=0,clock=x=>Number.isSafeInteger(x)&&x>0;
 function rows(a,zero){if(!Array.isArray(a))throw Error("INVALID_LEVELS");const seen=new Set();return a.map(x=>{if(!Array.isArray(x)||x.length!==2||x.some(v=>typeof v!=="string"||!v.trim()||!/^\d+(?:\.\d+)?$/.test(v)))throw Error("INVALID_LEVEL");const p=Number(x[0]),q=Number(x[1]);if(!Number.isFinite(p)||p<=0||!Number.isFinite(q)||q<0||(!zero&&q===0)||seen.has(p))throw Error("INVALID_LEVEL");seen.add(p);return [p,q];});}
 function validate(e,at){if(!e||e.e!=="depthUpdate"||e.s!==symbol||!id(e.U)||!id(e.u)||!id(e.pu)||e.U>e.u||e.pu>=e.u||!clock(e.E)||!clock(e.T)||e.T>e.E||!clock(at)||e.E>at+1000||at-e.E>maxAgeMs)throw Error("INVALID_EVENT");return {U:e.U,u:e.u,pu:e.pu,E:e.E,T:e.T,at,b:rows(e.b,true),a:rows(e.a,true)};}
 function validBook(b,a){if(!b.size||!a.size||b.size+a.size>maxLevels)throw Error("BOOK_SIZE");let bestBid=-Infinity,bestAsk=Infinity;for(const p of b.keys())bestBid=Math.max(bestBid,p);for(const p of a.keys())bestAsk=Math.min(bestAsk,p);if(bestBid>=bestAsk)throw Error("CROSSED_BOOK");}
 function apply(e){if(e.u<last||(state==="SYNCED"&&e.u===last))return out();if(state==="ANCHORED"){if(!(e.U<=last&&last<=e.u))return fail("BRIDGE_GAP");}else if(e.pu!==last)return fail("SEQUENCE_GAP");
 if(lastE!==null&&e.E<lastE||received!==null&&e.at<received)return fail("TIME_REGRESSION");
 const b=new Map(bid),a=new Map(ask);for(const [map,changes] of [[b,e.b],[a,e.a]])for(const [p,q] of changes)q===0?map.delete(p):map.set(p,q);
 try{validBook(b,a);}catch(err){return fail(err.message);}
 bid=b;ask=a;last=e.u;lastE=e.E;received=e.at;state="SYNCED";return out();}
 function push(e,at){if(state==="RESYNC_REQUIRED")return out();let x;try{x=validate(e,at);}catch(err){return fail(err.message);}
 if(state==="BUFFERING"){if(buffer.length>=maxBuffer)return fail("BUFFER_OVERFLOW");buffer.push(x);return out();}
 return apply(x);}
 function anchor(s,at){if(state!=="BUFFERING")return fail("UNEXPECTED_SNAPSHOT");try{if(!s||!id(s.lastUpdateId)||!clock(s.E)||!clock(s.T)||s.T>s.E||!clock(at)||s.E>at+1000||at-s.E>maxAgeMs)throw Error("INVALID_SNAPSHOT");
 const b=rows(s.bids,false),a=rows(s.asks,false);if(b.some((x,i)=>i&&x[0]>=b[i-1][0])||a.some((x,i)=>i&&x[0]<=a[i-1][0]))throw Error("UNSORTED_SNAPSHOT");
 bid=new Map(b);ask=new Map(a);validBook(bid,ask);coverage={initialBidFloor:b.at(-1)[0],initialAskCeiling:a.at(-1)[0]};last=s.lastUpdateId;state="ANCHORED";
 const pending=buffer;buffer=[];for(const x of pending){if(x.u<last)continue;apply(x);if(state==="RESYNC_REQUIRED")break;}return out();
 }catch(err){return fail(err.message);}}
 function view(now){if(state!=="SYNCED")return {...out(),book:null};if(!clock(now)||now<received||now-received>maxAgeMs||now-lastE>maxAgeMs){fail("STALE_STREAM");return {...out(),book:null};}
 const b=[...bid].sort((x,y)=>y[0]-x[0]),a=[...ask].sort((x,y)=>x[0]-y[0]);return {...out(),coverage:{...coverage,classification:"PARTIAL_RECONSTRUCTED_DEPTH"},book:{lastUpdateId:last,E:lastE,bids:b.map(x=>x.map(String)),asks:a.map(x=>x.map(String))}};}
 function reset(){state="BUFFERING";reason=null;buffer=[];bid=new Map();ask=new Map();last=null;lastE=null;received=null;coverage=null;return out();}
 return {push,anchor,view,reset,disconnect:()=>fail("DISCONNECTED"),status:out};
}
