/** Dedicated consumer Charts OAuth configuration. Never use institutional Auth. */
export type ChartsOAuthProvider="google"|"apple";

export function verifiedChartsOAuthRedirect(origin: string): string | null {
  try{
    const url=new URL(origin);
    if(url.username||url.password||url.search||url.hash||url.pathname!=="/")return null;
    if(url.protocol!=="https:")return null;
    if(url.port)return null;
    if(url.hostname!=="vetointelligence.com"&&url.hostname!=="www.vetointelligence.com")return null;
    return url.origin+"/account";
  }catch{return null;}
}

export function chartsOAuthEnabled(provider:ChartsOAuthProvider, input:{
  productSite:boolean;
  existingUserOnly:boolean;
  googleConfigured:boolean;
  appleConfigured:boolean;
  origin:string;
}):boolean {
  if(!input.productSite||input.existingUserOnly)return false;
  if(!verifiedChartsOAuthRedirect(input.origin))return false;
  return provider==="google"?input.googleConfigured:input.appleConfigured;
}
