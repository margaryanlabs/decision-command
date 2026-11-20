import {definePlugin} from "nitro";
import {env,ready} from "./platform.server";
import {telegramTick} from "./worker.server";

export default definePlugin(nitro=>{
  if(!ready()||env("VETO_TELEGRAM_QUEUE")!=="true")return;
  const timer=setInterval(()=>void telegramTick(),4000);
  timer.unref();
  nitro.hooks.hook("close",()=>clearInterval(timer));
  void telegramTick();
});
