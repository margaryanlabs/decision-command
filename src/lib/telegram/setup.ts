import {commands} from "./protocol.ts";

const descriptions={
  en:["Start with VETO","Open VETO","Paper bot status","Paper portfolio","Paper positions","Decision evidence",
    "Paper risk events","Alert preferences","Paper reports","Membership","Ask VETO","Stars payment support"],
  ru:["Начать работу","Открыть VETO","Статус Paper","Портфель Paper","Позиции Paper","История решений",
    "События риска Paper","Настройки уведомлений","Отчёты Paper","Тариф","Ask VETO","Поддержка платежей Stars"],
};

type Call=(method:string,args?:Record<string,unknown>)=>Promise<unknown>;
export const webhookPath="/api/veto-telegram-webhook";
export function telegramCommands(language:"en"|"ru"){
  return commands.map((command,index)=>({command,description:descriptions[language][index]}));
}

export async function installTelegramBot(call:Call,origin:string,secret:string){
  await call("setMyCommands",{commands:telegramCommands("en")});
  for(const language of ["en","ru"] as const){
    await call("setMyCommands",{language_code:language,commands:telegramCommands(language)});
  }
  await call("setChatMenuButton",{menu_button:{type:"web_app",text:"Open VETO",web_app:{url:origin+"/telegram"}}});
  await call("setWebhook",{
    url:origin+webhookPath,secret_token:secret,drop_pending_updates:false,
    allowed_updates:["message","callback_query","my_chat_member","pre_checkout_query"],max_connections:10,
  });
}
