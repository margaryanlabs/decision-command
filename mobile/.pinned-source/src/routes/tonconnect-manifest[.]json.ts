import {createFileRoute} from "@tanstack/react-router";
import {SITE} from "@/lib/telegram/protocol";
export const Route=createFileRoute("/tonconnect-manifest.json")({server:{handlers:{
  GET:()=>Response.json({
    url:SITE+"/telegram",name:"VETO Intelligence",
    iconUrl:SITE+"/veto-email-mark.png",
    termsOfUseUrl:SITE+"/terms",privacyPolicyUrl:SITE+"/privacy",
  },{headers:{"Cache-Control":"public, max-age=3600","Access-Control-Allow-Origin":"*"}}),
}}});
