import assert from "node:assert/strict";

export const binance=(url,clientId)=>{
 const path=new URL(url).pathname, now=Date.now();
 const fixtures={
  "/fapi/v1/exchangeInfo":{symbols:[{symbol:"BTCUSDT",status:"TRADING",contractType:"PERPETUAL",
   baseAsset:"BTC",quoteAsset:"USDT",marginAsset:"USDT",filters:[
    {filterType:"PRICE_FILTER",tickSize:"0.1"},{filterType:"LOT_SIZE",stepSize:"0.001",minQty:"0.001",maxQty:"10"},
    {filterType:"MIN_NOTIONAL",notional:"100"},
   ]}]},
  "/fapi/v1/premiumIndex":{symbol:"BTCUSDT",markPrice:"50000",lastFundingRate:"0.0001",time:now},
  "/fapi/v1/multiAssetsMargin":{multiAssetsMargin:false},
  "/fapi/v3/balance":[{asset:"USDT",availableBalance:"30.5"}],
  "/fapi/v3/positionRisk":[],
  "/fapi/v1/openOrders":[],
  "/fapi/v1/openAlgoOrders":[],
  "/fapi/v1/leverageBracket":{symbol:"BTCUSDT",brackets:[{notionalFloor:0,notionalCap:10000,maintMarginRatio:0.004,initialLeverage:20}]},
  "/fapi/v1/commissionRate":{symbol:"BTCUSDT",takerCommissionRate:"0.0005"},
  "/fapi/v1/positionSide/dual":{dualSidePosition:false},
  "/fapi/v1/symbolConfig":[{symbol:"BTCUSDT",marginType:"ISOLATED",isAutoAddMargin:false,leverage:5,maxNotionalValue:"10000"}],
  "/fapi/v1/order":{symbol:"BTCUSDT",clientOrderId:clientId,orderId:123,side:"BUY",positionSide:"BOTH",
   reduceOnly:false,origQty:"0.003",executedQty:"0.003",status:"FILLED"},
 };
 assert.ok(Object.hasOwn(fixtures,path),path);
 return Response.json(fixtures[path]);
};
