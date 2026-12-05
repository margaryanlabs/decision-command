import {fetchChartMarkets} from '../src/production/data/market/market-intelligence.ts';
let last=null;
const started=Date.now();
try{
 const catalog=await fetchChartMarkets(AbortSignal.timeout(25000),{includeBinance:false,onProgress:current=>{last=current}});
 console.log('MOBILE_REAL_CATALOG',JSON.stringify({state:'RECEIVED',count:catalog.markets.length,source:catalog.sources,coverageComplete:catalog.coverageComplete,elapsedMs:Date.now()-started}));
}catch(e){
 const code=e instanceof Error&&['MARKET_CATALOG_ABORTED','MARKET_CATALOG_UNAVAILABLE'].includes(e.message)?e.message:'UNCLASSIFIED_FAILURE';
 console.log('MOBILE_REAL_CATALOG',JSON.stringify({state:'UNAVAILABLE',error:code,source:last?.sources??null,count:last?.markets.length??0,coverageComplete:false,elapsedMs:Date.now()-started}));
}
