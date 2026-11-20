import {db,env,ready,telegram,testBot} from "./platform.server";
import {BOT,SITE,object,text} from "./protocol";
import {installTelegramBot,webhookPath} from "./setup";

export function startTelegramActivation(){
  if(!ready()||testBot()||env("RENDER_SERVICE_ID")!=="srv-dbqctpl6e07s73eri20g"||
    env("VETO_TELEGRAM_QUEUE")!=="true"||env("VETO_TELEGRAM_AUTO_CONFIGURE")!=="true")return;

  let stopped=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const url=SITE+webhookPath;
  const secret=env("VETO_TELEGRAM_WEBHOOK_SECRET");
  function schedule(delay:number){
    if(!stopped)timer=setTimeout(()=>void activate(),delay).unref();
  }
  async function activate(){
    try{
      // Render starts the instance before routing the custom domain to it.
      const [html,probe,storage]=await Promise.all([
        fetch(SITE+"/telegram",{redirect:"error",signal:AbortSignal.timeout(5000)}),
        fetch(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(5000),body:"{}",
          headers:{"Content-Type":"application/json","X-Telegram-Bot-Api-Secret-Token":secret}}),
        db().from("vc_telegram_jobs").select("id",{head:true}).limit(1),
      ]);
      const response=object(await probe.json().catch(()=>null));
      if(!html.ok||probe.status!==400||response["code"]!=="INVALID_UPDATE"||storage.error){
        schedule(30_000);
        return;
      }
      const [self,hook]=await Promise.all([telegram("getMe"),telegram("getWebhookInfo")]);
      if(text(object(self)["username"]).toLowerCase()!==BOT){
        console.error("[veto-telegram] BOT_IDENTITY_MISMATCH");
        return;
      }
      const existing=object(hook)["url"];
      if(typeof existing!=="string"||(existing&&existing!==url)){
        console.error("[veto-telegram] EXISTING_WEBHOOK_REQUIRES_REVIEW");
        return;
      }
      if(stopped)return;
      await installTelegramBot(telegram,SITE,secret);
      const installed=object(await telegram("getWebhookInfo"));
      if(installed["url"]!==url)throw new Error("WEBHOOK_NOT_VERIFIED");
      console.info("[veto-telegram] BOT_WEBHOOK_VERIFIED",JSON.stringify({pending:installed["pending_update_count"],
        lastErrorAt:installed["last_error_date"]??null}));
    }catch{
      console.warn("[veto-telegram] BOT_ACTIVATION_RETRY");
      schedule(60_000);
    }
  }
  schedule(7000);
  return ()=>{
    stopped=true;
    clearTimeout(timer);
  };
}
