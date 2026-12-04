// Explicit opt-in for the existing mobile preview. CORS is not authentication.
export const MOBILE_PREVIEW_ORIGIN="https://veto-mobile-pwa-preview.onrender.com";
type MobileRoute="dialogue"|"membership"|"memory";
type Handler=(request:Request)=>Response|Promise<Response>;
export function isMobilePreview(request:Request){return request.headers.get("origin")===MOBILE_PREVIEW_ORIGIN}
function enabled(){return process.env["VETO_MOBILE_PREVIEW_CORS_ENABLED"]==="true"}
function scoped(request:Request,route:MobileRoute,method:string){
 const url=new URL(request.url),p=url.searchParams;
 if(route==="dialogue")return url.pathname==="/api/veto-synapse"&&(method==="GET"?p.size===1&&p.get("access")==="1":method==="POST"&&p.size===0);
 return method==="GET"&&p.size===0&&url.pathname===(route==="membership"?"/api/vc-billing/membership":"/api/charts-memory");
}
function result(response:Response,allow:boolean){
 const headers=new Headers(response.headers);
 headers.set("Cache-Control","private, no-store, max-age=0");
 const vary=new Set((headers.get("Vary")??"").split(",").map(x=>x.trim()).filter(Boolean));for(const v of ["Origin","Authorization","Access-Control-Request-Method","Access-Control-Request-Headers"])vary.add(v);
 headers.set("Vary",[...vary].join(", "));
 headers.delete("Access-Control-Allow-Credentials");
 headers.delete("Access-Control-Allow-Origin");
 headers.delete("Set-Cookie");
 if(allow)headers.set("Access-Control-Allow-Origin",MOBILE_PREVIEW_ORIGIN);
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
const deny=(allow=false,status=403)=>result(Response.json({code:"MOBILE_ORIGIN_RESTRICTED"},{status}),allow);
export function mobilePreflight(request:Request,route:MobileRoute,on=enabled()){
 if(!on||!isMobilePreview(request))return deny();
 const method=request.headers.get("access-control-request-method")??"";
 const h=(request.headers.get("access-control-request-headers")??"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
 const expected=method==="POST"?["authorization","content-type"]:["authorization"];
 if(!scoped(request,route,method)||h.length!==expected.length||expected.some(x=>!h.includes(x)))return deny(true);
 return result(new Response(null,{status:204,headers:{"Access-Control-Allow-Methods":method,"Access-Control-Allow-Headers":expected.join(", "),"Access-Control-Max-Age":"0"}}),true);
}
export async function mobileOrigin(request:Request,route:MobileRoute,handler:Handler,on=enabled()){
 if(!isMobilePreview(request))return handler(request);
 if(!on)return deny();
 if(!scoped(request,route,request.method)||request.headers.has("cookie")||!/^Bearer [^\s]{1,8192}$/.test(request.headers.get("authorization")??""))return deny(true);
 try{return result(await handler(request),true)}catch{return result(Response.json({code:"UNAVAILABLE"},{status:503}),true)}
}
