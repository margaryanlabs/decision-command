import {fetchChartMarkets} from '../src/production/data/market/market-intelligence.ts';
try{
 const catalog=await fetchChartMarkets(AbortSignal.timeout(25000),{includeBinance:false});
 console.log('MOBILE_REAL_CATALOG',JSON.stringify({count:catalog.markets.length,source:catalog.sources,coverageComplete:catalog.coverageComplete}));
}catch(e){console.log('MOBILE_REAL_CATALOG',JSON.stringify({state:'UNAVAILABLE',error:e.name}))}
