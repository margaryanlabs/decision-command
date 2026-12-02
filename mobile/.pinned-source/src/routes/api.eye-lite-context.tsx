import { createFileRoute } from "@tanstack/react-router";
import { readEyeLiteContext } from "@/lib/eye-lite-context.server";

export const Route=createFileRoute("/api/eye-lite-context")({
  server:{handlers:{GET:async()=>{
    try{
      const data=await readEyeLiteContext();
      return Response.json(data,{headers:{"Cache-Control":"public, max-age=60, stale-while-revalidate=120"}});
    }catch{
      return Response.json({error:"EYE_CONTEXT_UNAVAILABLE"},{status:503,headers:{"Cache-Control":"no-store"}});
    }
  }}}
});
