import "@tanstack/react-start/server-only";
import {readSecText,secUserAgent} from "./veto-charts-sec-source.server";
import {
  parseSecIssuerDirectory,findSecIssuer,searchSecIssuers,
  type SecIssuer,
} from "../domain/veto-sec-issuer-directory";

const SOURCE="https://www.sec.gov/files/company_tickers.json";
const CACHE_MS=6*60*60_000;
let cached:{expires:number;promise:Promise<SecIssuer[]>}|null=null;
export type SecDirectoryResult =
  {ok:true;sourceUrl:string;issuers:SecIssuer[];total:number}|
  {ok:false;code:string};

export async function loadSecIssuers():Promise<SecIssuer[]>{
  const userAgent=secUserAgent();
  if(!userAgent)throw Error("SEC_ACCESS_NOT_CONFIGURED");
  const now=Date.now();
  if(!cached||cached.expires<=now){
    const promise=readSecText(SOURCE,userAgent,"application/json",2_200_000).then(text=>{
      if(text===null)throw Error("SEC_DIRECTORY_UNAVAILABLE");
      return parseSecIssuerDirectory(JSON.parse(text) as unknown);
    });
    const entry={expires:now+CACHE_MS,promise};
    cached=entry;
    void promise.catch(()=>{entry.expires=Date.now()+30_000;});
  }
  return cached.promise;
}

export async function secDirectorySearch(
  query:string="",symbol:string="",
):Promise<SecDirectoryResult>{
  if((query&&symbol)||query.length>64||symbol.length>12||
      (!query&&!symbol))
    return {ok:false,code:"INVALID_SEC_DIRECTORY_REQUEST"};
  try{
    const issuers=await loadSecIssuers();
    return {
      ok:true,sourceUrl:SOURCE,total:issuers.length,
      issuers:symbol?(()=>{const match=findSecIssuer(issuers,symbol);return match?[match]:[];})():
        searchSecIssuers(issuers,query),
    };
  }catch(error){
    const code=error instanceof Error&&error.message==="SEC_ACCESS_NOT_CONFIGURED"
      ?"SEC_ACCESS_NOT_CONFIGURED":"SEC_DIRECTORY_UNAVAILABLE";
    return {ok:false,code};
  }
}
