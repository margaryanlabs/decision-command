import {createFileRoute} from "@tanstack/react-router";
import {TelegramApp} from "@/components/telegram/mini-app";

export const Route=createFileRoute("/telegram")({
  head:()=>({meta:[{title:"VETO Intelligence · Telegram"},{name:"robots",content:"noindex, nofollow"},
    {name:"referrer",content:"no-referrer"}]}),
  component:TelegramApp,
});
