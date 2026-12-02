// Preserve the public single-instrument API; never silently default to BTC.
const assets=Object.freeze(['BTCUSDT','ETHUSDT','SOLUSDT']);
const aliases={BTCUSDT:/(?:^|[^\p{L}\p{N}])(?:BTC(?:USDT)?|BITCOIN|БИТКОИН(?:А|У|ОМ|Е)?)(?=$|[^\p{L}\p{N}])/iu,ETHUSDT:/(?:^|[^\p{L}\p{N}])(?:ETH(?:USDT)?|ETHEREUM|ЭФИРИУМ(?:А|У|ОМ|Е)?)(?=$|[^\p{L}\p{N}])/iu,SOLUSDT:/(?:^|[^\p{L}\p{N}])(?:SOL(?:USDT)?|SOLANA|СОЛАНА)(?=$|[^\p{L}\p{N}])/iu};
export function dialogueContext(question,selected=null){
 const matches=typeof question==='string'?assets.filter(symbol=>aliases[symbol].test(question)):[];
 const choice=assets.includes(selected)?selected:null;
 if(matches.length>1)return {symbol:null,reason:'multiple'};
 if(matches.length===1&&choice&&choice!==matches[0])return {symbol:null,reason:'conflict'};
 if(matches.length===1)return {symbol:matches[0],reason:'explicit'};
 return choice?{symbol:choice,reason:'selected'}:{symbol:null,reason:'missing'};
}
