import {createFileRoute} from "@tanstack/react-router";
import {readEyeOfficialMacroDesk} from "@/lib/eye-official-macro.server";

/** Public, read-only US BLS calendar and current-retrieval series. */
export const Route=createFileRoute("/api/eye-official-macro")({
  server:{handlers:{GET:async()=>{
    const desk=await readEyeOfficialMacroDesk();
    return Response.json(desk,{headers:{
      "Cache-Control":"public, max-age=60, stale-while-revalidate=120"
    }});
  }}}
});
