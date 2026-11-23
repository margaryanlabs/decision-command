import {createFileRoute} from "@tanstack/react-router";
import {worldMacroResearch} from "@/lib/veto-world-macro.server";

const HEADERS={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export const Route=createFileRoute("/api/charts-world-macro")({
  server:{handlers:{GET:async({request})=>{
    const params=new URL(request.url).searchParams;
    const view=params.get("view")??"";
    if((view==="countries"&&(params.size!==1||params.getAll("view").length!==1))||
      (view==="series"&&(params.size!==3||["view","country","indicator"].some(x=>params.getAll(x).length!==1)))||
      !["countries","series"].includes(view))
      return Response.json({ok:false,code:"INVALID_WDI_REQUEST"},{status:400,headers:HEADERS});
    const result=await worldMacroResearch(view,params.get("country")??"",params.get("indicator")??"");
    const status=result.ok?200:result.code==="INVALID_WDI_REQUEST"||result.code==="WDI_COUNTRY_NOT_LISTED"?400:
      result.code==="WDI_RATE_LIMIT"?429:503;
    return Response.json(result,{status,headers:HEADERS});
  }}},
});
