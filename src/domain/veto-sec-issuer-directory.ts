/**
 * Exact SEC-issued ticker -> CIK associations.
 * A filing issuer is not an exchange quote and a ticker is not a permanent identifier.
 */
export type SecIssuer = {symbol:string;cik:number;name:string};
const tickerPattern=/^[A-Z0-9][A-Z0-9.-]{0,11}$/;
export function validSecTicker(value:string):boolean {
  return tickerPattern.test(value);
}
export function parseSecIssuerDirectory(payload:unknown):SecIssuer[]{
  if(!payload||typeof payload!=="object"||Array.isArray(payload))
    throw Error("SEC_TICKER_DIRECTORY_INVALID");
  const records=Object.entries(payload);
  if(!records.length||records.length>20_000)
    throw Error("SEC_TICKER_DIRECTORY_INVALID");
  const unique=new Map<string,SecIssuer>();
  const ambiguous=new Set<string>();
  for(const [index,raw] of records){
    if(!/^\d{1,5}$/.test(index)||!raw||typeof raw!=="object"||Array.isArray(raw))
      throw Error("SEC_TICKER_DIRECTORY_INVALID");
    const item=raw as Record<string,unknown>;
    const symbol=item["ticker"],cik=item["cik_str"],name=item["title"];
    if(typeof symbol!=="string"||!validSecTicker(symbol)||
       typeof cik!=="number"||!Number.isSafeInteger(cik)||cik<=0||cik>9_999_999_999||
       typeof name!=="string"||!name.trim()||name.length>240)
      continue; // Unrepresentable record cannot become an accepted issuer.
    const prior=unique.get(symbol);
    if(prior&&(prior.cik!==cik||prior.name!==name)) ambiguous.add(symbol);
    else unique.set(symbol,{symbol,cik,name:name.trim()});
  }
  for(const symbol of ambiguous)unique.delete(symbol);
  if(unique.size<1)throw Error("SEC_TICKER_DIRECTORY_EMPTY");
  return [...unique.values()].sort((a,b)=>a.symbol.localeCompare(b.symbol));
}
export function findSecIssuer(issuers:readonly SecIssuer[],symbol:string):SecIssuer|null{
  if(!validSecTicker(symbol))return null;
  return issuers.find(issuer=>issuer.symbol===symbol)??null;
}
export function searchSecIssuers(issuers:readonly SecIssuer[],query:string,limit=35):SecIssuer[]{
  const q=query.trim().toUpperCase();
  if(q.length<2||q.length>64||!Number.isInteger(limit)||limit<1||limit>50)return [];
  return issuers.filter(issuer=>issuer.symbol.includes(q)||issuer.name.toUpperCase().includes(q))
    .sort((a,b)=>{
      const score=(issuer:SecIssuer)=>issuer.symbol===q?0:issuer.symbol.startsWith(q)?1:issuer.name.toUpperCase().startsWith(q)?2:3;
      return score(a)-score(b)||a.symbol.localeCompare(b.symbol);
    }).slice(0,limit);
}
