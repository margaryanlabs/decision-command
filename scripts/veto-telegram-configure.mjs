const SITE = "https://vetointelligence.com";
const token = process.env.VETO_TELEGRAM_BOT_TOKEN;
const secret = process.env.VETO_TELEGRAM_WEBHOOK_SECRET;
const test = process.env.VETO_TELEGRAM_BOT_TEST === "true";
const botName = test ? process.env.VETO_TELEGRAM_TEST_USERNAME : "vetointelligence_bot";
const action = process.argv[2] ?? "status";
if (!token || !secret || !botName || !/^\d+:[A-Za-z0-9_-]{25,100}$/.test(token) || !/^[A-Za-z0-9_-]{32,256}$/.test(secret)) {
  console.error("Telegram secret configuration is incomplete.");
  process.exit(1);
}

async function call(method, payload = {}) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${test ? "test/" : ""}${method}`, {
      method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload),
      signal:AbortSignal.timeout(9000),redirect:"error",
    });
    const result = await r.json();
    if(r.ok && result.ok) return result.result;
  } catch {
    // Errors from fetch may include the URL and its credential.
  }
  throw Error(method + " failed");
}

const names=["start","app","status","portfolio","positions","decisions","risk","alerts","report","account","help","paysupport"];
const copy={
  en:["Start with VETO","Open VETO","Paper bot status","Paper portfolio","Paper positions","Decision evidence","Paper risk events","Alert preferences","Paper reports","Membership","Ask VETO","Stars payment support"],
  ru:["Начать работу","Открыть VETO","Статус Paper","Портфель Paper","Позиции Paper","История решений","События риска Paper","Настройки уведомлений","Отчёты Paper","Тариф","Ask VETO","Поддержка платежей Stars"],
};
try {
  const bot = await call("getMe");
  if(bot.username?.toLowerCase()!==botName.toLowerCase())throw Error("Bot username mismatch");
  const webhook = await call("getWebhookInfo");
  const webhookUrl = SITE + "/api/veto-telegram-webhook";
  if(action==="activate"){
    if(webhook.url && webhook.url!==webhookUrl)throw Error("A different webhook is active; preserve its settings before changing it");
    const deployed = await fetch(SITE+"/telegram",{redirect:"error",signal:AbortSignal.timeout(7000)});
    const verify = await fetch(webhookUrl,{method:"POST",headers:{"content-type":"application/json"},body:"{}",
      redirect:"error",signal:AbortSignal.timeout(7000)});
    if(!deployed.ok||verify.status!==403)throw Error("Deployed Telegram endpoints are not ready");
    for (const [lang,descriptions] of Object.entries(copy)){
      await call("setMyCommands",{language_code:lang,commands:names.map((command,i)=>({command,description:descriptions[i]}))});
    }
    await call("setMyCommands",{commands:names.map((command,i)=>({command,description:copy.en[i]}))});
    await call("setChatMenuButton",{menu_button:{type:"web_app",text:"Open VETO",web_app:{url:SITE+"/telegram"}}});
    await call("setWebhook",{url:webhookUrl,secret_token:secret,drop_pending_updates:false,
      allowed_updates:["message","callback_query","my_chat_member","pre_checkout_query"],max_connections:10});
  } else if(action!=="status")throw Error("Command must be status or activate");
  const installed = await call("getWebhookInfo");
  let channel=null;
  const id=process.env.VETO_TELEGRAM_CHANNEL_ID;
  if(id && /^-100\d{6,16}$/.test(id)){
    const [chat, member] = await Promise.all([call("getChat",{chat_id:id}),call("getChatMember",{chat_id:id,user_id:bot.id})]);
    channel={id,username:chat.username??null,title:chat.title,canPost:member.can_post_messages===true};
  }
  console.log(JSON.stringify({username:bot.username,webhookMatches:installed.url===webhookUrl,
    pending:installed.pending_update_count,lastErrorAt:installed.last_error_date??null,test,channel}));
} catch(error){
  console.error(error instanceof Error && /^[A-Za-z ;]+$/.test(error.message)?error.message:"Safe Telegram setup stopped.");
  process.exitCode=1;
}
