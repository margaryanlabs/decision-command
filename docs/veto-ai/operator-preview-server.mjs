// Operator-only public QA ingress. Full shared monorepo routes are not served.
import http from "node:http";
import {spawn} from "node:child_process";
import {pathToFileURL} from "node:url";
export function route(method,target){
 if(typeof target!=="string"||!target.startsWith("/")||target.startsWith("//")||target.includes("\\")||target.length>8192)return "deny";
 const path=target.split("?")[0];
 if(path.includes("%")||path.includes("//")||path.split("/").some(p=>p==="."||p===".."))return "deny";
 const get=method==="GET"||method==="HEAD";
 if(get&&path==="/")return "redirect";
 if(get&&(path==="/veto-ai"||path==="/veto-ai/"))return "forward";
 if((get||method==="POST")&&path==="/api/veto-synapse")return "forward";
 if(get&&/^\/assets\/[A-Za-z0-9_./-]+\.(?:js|mjs|css|woff2?|png|svg|webp|ico|jpg|jpeg|gif|avif|ttf)$/.test(path))return "forward";
 return "deny";
}
// Probe the actual SSR route before exposing the public listener. No gateway credentials are sent.
export async function waitForPreview(port,{deadlineMs=45000,retryMs=250,probeTimeoutMs=1500}={}){
 const deadline=Date.now()+deadlineMs;
 do{
   const ready=await new Promise(resolve=>{
     const req=http.get({hostname:"127.0.0.1",port,path:"/veto-ai",timeout:probeTimeoutMs},res=>{
       res.resume();
       resolve((res.statusCode||0)>=200&&(res.statusCode||0)<300);
     });
     req.on("timeout",()=>req.destroy());
     req.on("error",()=>resolve(false));
   });
   if(ready)return;
   if(Date.now()>=deadline)break;
   await new Promise(resolve=>setTimeout(resolve,retryMs));
 }while(Date.now()<deadline);
 throw Error("PREVIEW_SSR_NOT_READY");
}
export async function start(){
 const port=Number(process.env.PORT||10000);
 if(!Number.isInteger(port)||port<1||port>65535)throw Error("PORT");
 const privatePort=port===10001?10002:10001;
 const names=["PATH","HOME","NODE_PATH","VETO_RESEARCH_PRIVATE_ORIGIN","VETO_RESEARCH_GATEWAY_TOKEN","VETO_SYNAPSE_OPERATOR_ENABLED","VETO_SYNAPSE_OPERATOR_IDS","VITE_VETO_CHARTS_SUPABASE_URL","VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"];
 const env=Object.fromEntries(names.filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
 if(env.VETO_RESEARCH_PRIVATE_ORIGIN!=="http://veto-intelligence-private-api-afl3:10000")throw Error("RESEARCH_ORIGIN_INVALID");
 if(!(/^[A-Za-z0-9_-]{48,256}$/).test(env.VETO_RESEARCH_GATEWAY_TOKEN||""))throw Error("GATEWAY_TOKEN_MISSING_OR_INVALID");
 if(env.VETO_SYNAPSE_OPERATOR_ENABLED!=="true")throw Error("OPERATOR_GATE_DISABLED");
 if(!(env.VETO_SYNAPSE_OPERATOR_IDS||"").split(",").every(s=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s.trim())))throw Error("OPERATOR_ALLOWLIST");
 const child=spawn(process.execPath,[".output/server/index.mjs"],{env:{...env,NODE_ENV:"production",PORT:String(privatePort),NITRO_PORT:String(privatePort),HOST:"127.0.0.1",NITRO_HOST:"127.0.0.1"},stdio:"inherit"});
 child.on("exit",code=>process.exit(code??1));
 child.on("error",()=>process.exit(1));
 const server=http.createServer((req,res)=>{
   const action=route(req.method,req.url);
   res.setHeader("X-Robots-Tag","noindex, nofollow");
   if(action==="deny"){res.writeHead(404,{"Cache-Control":"no-store"});res.end();return;}
   if(action==="redirect"){res.writeHead(302,{Location:"/veto-ai","Cache-Control":"no-store"});res.end();return;}
   const headers={...req.headers,host:"127.0.0.1:"+privatePort};
   delete headers["x-forwarded-host"];delete headers["x-forwarded-for"];delete headers["x-forwarded-proto"];
   const upstream=http.request({hostname:"127.0.0.1",port:privatePort,method:req.method,path:req.url,headers,timeout:75000},r=>{
     res.writeHead(r.statusCode||502,{...r.headers,"X-Robots-Tag":"noindex, nofollow"});r.pipe(res);
   });
   upstream.on("timeout",()=>upstream.destroy());
   upstream.on("error",()=>{if(!res.headersSent)res.writeHead(503,{"Cache-Control":"no-store"});res.end();});
   req.on("aborted",()=>upstream.destroy());req.pipe(upstream);
 });
 for(const sig of ["SIGTERM","SIGINT"])process.on(sig,()=>{server.close();child.kill(sig);});
 try{await waitForPreview(privatePort);}catch(error){child.kill("SIGTERM");throw error;}
 server.listen(port,"0.0.0.0",()=>console.log("VETO_AI_PREVIEW_INGRESS_READY"));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)start().catch(error=>{const safeCodes=new Set(["PORT","RESEARCH_ORIGIN_INVALID","GATEWAY_TOKEN_MISSING_OR_INVALID","OPERATOR_GATE_DISABLED","OPERATOR_ALLOWLIST","PREVIEW_SSR_NOT_READY"]);console.error("VETO_AI_PREVIEW_START_HOLD",safeCodes.has(error?.message)?error.message:"STARTUP_FAILURE");process.exit(1);});
