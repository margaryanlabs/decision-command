import {definePlugin} from "nitro";
import {startTelegramActivation} from "./activation.server";
import {env,ready} from "./platform.server";
import {telegramTick} from "./worker.server";

export default definePlugin(nitro=>{
  if(!ready()||env("VETO_TELEGRAM_QUEUE")!=="true")return;
  const timer=setInterval(()=>void telegramTick(),4000);
  timer.unref();
  const stopActivation=startTelegramActivation();
  nitro.hooks.hook("close",()=>{
    clearInterval(timer);
    stopActivation?.();
  });
  void telegramTick();
});
