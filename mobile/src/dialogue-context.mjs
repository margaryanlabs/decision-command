// Preserve the public single-instrument API; never silently default to BTC.
const assets=Object.freeze(['BTCUSDT','ETHUSDT','SOLUSDT']);
const aliases={BTCUSDT:/(?:^|[^\p{L}\p{N}])(?:BTC(?:USDT)?|BITCOIN|БИТКОИН(?:А|У|ОМ|Е)?)(?=$|[^\p{L}\p{N}])/iu,ETHUSDT:/(?:^|[^\p{L}\p{N}])(?:ETH(?:USDT)?|ETHEREUM|ЭФИРИУМ(?:А|У|ОМ|Е)?)(?=$|[^\p{L}\p{N}])/iu,SOLUSDT:/(?:^|[^\p{L}\p{N}])(?:SOL(?:USDT)?|SOLANA|СОЛАНА)(?=$|[^\p{L}\p{N}])/iu};
// Match explicit registered ticker tokens only; never infer company names or market prices.
export function registeredResearchSymbols(question,registry=[]){
 if(typeof question!=='string'||!Array.isArray(registry))return [];
 const tokens=new Set(question.match(/\$?[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*/gu)??[]);
 return [...new Set(registry.filter(i=>i&&i.kind!=='crypto_spot'&&typeof i.symbol==='string'&&/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(i.symbol)&&(tokens.has('
 const matches=typeof question==='string'?assets.filter(symbol=>aliases[symbol].test(question)):[];
 const choice=assets.includes(selected)?selected:null;
 if(matches.length>1)return {symbol:null,reason:'multiple'};
 if(matches.length===1&&choice&&choice!==matches[0])return {symbol:null,reason:'conflict'};
 if(matches.length===1)return {symbol:matches[0],reason:'explicit'};
 return choice?{symbol:choice,reason:'selected'}:{symbol:null,reason:'missing'};
}
+i.symbol)||(i.symbol.length>=3&&tokens.has(i.symbol)))).map(i=>i.symbol))];
}
export function dialogueContext(question,selected=null,registry=[]){
 const research=registeredResearchSymbols(question,registry);
 if(research.length)return {symbol:null,reason:'research-workspace',research};
 const matches=typeof question==='string'?assets.filter(symbol=>aliases[symbol].test(question)):[];
 const choice=assets.includes(selected)?selected:null;
 if(matches.length>1)return {symbol:null,reason:'multiple'};
 if(matches.length===1&&choice&&choice!==matches[0])return {symbol:null,reason:'conflict'};
 if(matches.length===1)return {symbol:matches[0],reason:'explicit'};
 return choice?{symbol:choice,reason:'selected'}:{symbol:null,reason:'missing'};
}
