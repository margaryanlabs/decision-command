import {createFileRoute} from "@tanstack/react-router";
import {secDirectorySearch} from "@/lib/veto-sec-issuer-directory.server";

const HEADERS={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export const Route=createFileRoute("/api/charts-sec-issuers")({
  server:{handlers:{
    GET:async({request})=>{
      const params=new URL(request.url).searchParams;
      const q=params.get("q"),symbol=params.get("symbol");
      if(params.size!==1||
         (q!==null?params.getAll("q").length!==1||q.length<2||q.length>64:
           symbol===null||params.getAll("symbol").length!==1||symbol.length<1||symbol.length>12)){
        return Response.json({ok:false,code:"INVALID_SEC_DIRECTORY_REQUEST"},{status:400,headers:HEADERS});
      }
      const result=await secDirectorySearch(q??"",symbol??"");
      const status=result.ok?200:result.code==="INVALID_SEC_DIRECTORY_REQUEST"?400:503;
      return Response.json(result,{status,headers:HEADERS});
    },
  }},
});
