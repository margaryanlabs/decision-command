import "@tanstack/react-start/server-only";

/**
 * V124 Charts-only trust boundary.
 *
 * The institutional Decision Command Supabase project MUST NEVER become
 * a fallback for owner-scoped Charts evidence, even if shared public
 * config exists elsewhere in this monorepo.
 */
export const VETO_CHARTS_AUTH_ORIGIN =
  "https://zomtqhwbkzvgbaxfzxvs.supabase.co" as const;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type VerifiedVetoChartsUser={id:string};

const validOrigin=(value:unknown)=>{
  if(typeof value!=="string")return false;
  try{
    const u=new URL(value);
    return u.origin===VETO_CHARTS_AUTH_ORIGIN&&u.protocol==="https:"&&
      (u.pathname==="/"||u.pathname==="")&&
      !u.username&&!u.password&&!u.search&&!u.hash;
  }catch{return false;}
};

export function vetoChartsPublicServerConfig(){
 const url=process.env["VETO_CHARTS_SUPABASE_URL"]||
   process.env["VITE_VETO_CHARTS_SUPABASE_URL"];
 const key=process.env["VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"]||
   process.env["VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"];
 if(!validOrigin(url)||typeof key!=="string"||
   !/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key))return null;
 return {url:VETO_CHARTS_AUTH_ORIGIN,publishableKey:key};
}
export function vetoChartsOwnerStorageConfig(){
 const publicConfig=vetoChartsPublicServerConfig();
 const secret=process.env["VETO_CHARTS_SUPABASE_SECRET_KEY"]||
   process.env["VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY"];
 if(!publicConfig||!secret||secret===publicConfig.publishableKey||
   secret.length<24)return null;
 return {url:publicConfig.url,secret};
}
/**
 * Validates the bearer with the actual Charts Supabase Auth server, never
 * with the untrusted JWT payload or institutional project. Authenticator
 * errors return 503 at the route, invalid/no bearer returns 401.
 */
export async function verifyVetoChartsUser(request:Request):
  Promise<VerifiedVetoChartsUser|null>{
 const header=request.headers.get("authorization")??"";
 if(!header.startsWith("Bearer ")||header.length>8192)return null;
 const jwt=header.slice(7).trim();
 if(!jwt||jwt.includes(" "))return null;
 const config=vetoChartsPublicServerConfig();
 if(!config)throw Error("VETO_CHARTS_AUTH_NOT_CONFIGURED");
 const response=await fetch(config.url+"/auth/v1/user",{
   method:"GET",cache:"no-store",
   headers:{
     apikey:config.publishableKey,
     Authorization:"Bearer "+jwt,
     Accept:"application/json",
   },
   signal:AbortSignal.timeout(6000),
 });
 if(response.status===401||response.status===403)return null;
 if(!response.ok)throw Error("VETO_CHARTS_AUTH_UNAVAILABLE");
 const length=response.headers.get("content-length");
 if(length!==null&&Number(length)>16_384)
  throw Error("VETO_CHARTS_AUTH_INVALID");
 const user:unknown=await response.json();
 if(!user||typeof user!=="object"||Array.isArray(user))return null;
 const id=(user as Record<string,unknown>)["id"];
 return typeof id==="string"&&UUID.test(id)?{id}:null;
}
