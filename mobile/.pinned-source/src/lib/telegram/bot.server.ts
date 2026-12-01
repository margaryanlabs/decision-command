import {askVeto, membershipOverview, paperOverview, paymentsSupport} from "./data.server";
import {channelCandidate} from "./editorial.server";
import {loadIdentity} from "./identity.server";
import {appMarkup, db, rate, telegram} from "./platform.server";
import {BOT, commands, html, id, language, object, text} from "./protocol";
import {recordPayment} from "./stars.server";

const commandViews:Record<string,string>={status:"helix",portfolio:"helix",positions:"helix",decisions:"decisions",
  risk:"helix",alerts:"notifications",report:"helix",account:"account",help:"assist",paysupport:"membership"};
const format=(x:number|null)=>x===null?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(x);
export async function botUpdate(update:Record<string,unknown>){
  if(update["my_chat_member"])return channelCandidate(object(update["my_chat_member"]));
  const cb=object(update["callback_query"]), message=object(update["message"]??cb["message"]);
  const chat=object(message["chat"]), from=object(cb["from"]??message["from"]);
  const actor=id(from["id"]);
  if(!actor||chat["type"]!=="private"||chat["id"]!==actor||from["is_bot"]===true)return;
  if(message["successful_payment"]||message["refunded_payment"])
    return recordPayment(message,actor,!!message["refunded_payment"]);
  if(!await rate("bot",actor,12,60))return;
  const incoming=language(from["language_code"]);
  const {error}=await db().from("vc_telegram_identities").upsert({
    telegram_id:actor,locale:incoming,username:text(from["username"],64)||null,
  },{onConflict:"telegram_id",ignoreDuplicates:true});
  if(error)throw new Error("BOT_IDENTITY_UNAVAILABLE");
  const refreshed=await db().from("vc_telegram_identities").update({bot_available:true}).eq("telegram_id",actor);
  if(refreshed.error)throw new Error("BOT_IDENTITY_UNAVAILABLE");
  const identity=await loadIdentity(actor);
  const lang=identity?.locale??incoming, ru=lang==="ru";
  const input=text(message["text"],800);
  const parsed=/^\/([a-z]+)(?:@([a-z0-9_]+))?(?:\s|$)/i.exec(input);
  if(parsed?.[2]&&parsed[2].toLowerCase()!==BOT)return;
  const callback=text(cb["data"],64);
  const command=callback.startsWith("veto:")?callback.slice(5):parsed?.[1]?.toLowerCase();
  if(command&&!commands.includes(command as typeof commands[number]))return;
  if(cb["id"])await telegram("answerCallbackQuery",{callback_query_id:cb["id"]}).catch(()=>{});
  const view=command?commandViews[command]: "assist";
  const markup=appMarkup(ru,view);
  let response="";
  const owner=identity?.owner_id;
  if(command==="start"||command==="app"){
    response=ru?"<b>VETO Intelligence</b>\nРешения HELIX Paper, риск и персональные уведомления. Откройте VETO, чтобы привязать свой аккаунт.":"<b>VETO Intelligence</b>\nHELIX Paper decisions, risk and personal alerts. Open VETO to connect your account.";
    markup.inline_keyboard.push([{text:ru?"Помощь":"Help",callback_data:"veto:help"}]);
  } else if(command==="paysupport"){
    response=`<b>Telegram Stars</b>\n${ru?"Вопросы по подписке или возврату":"Subscription and refund support"} · ${html(paymentsSupport())}`;
  } else if(command==="help"){
    response=ru?"<b>VETO Assist</b>\nНапишите вопрос о HELIX Paper, риске или подписке. /alerts открывает настройки, /paysupport — помощь с платежами.":"<b>VETO Assist</b>\nAsk about HELIX Paper, risk or membership. Use /alerts for preferences and /paysupport for payments.";
  } else if(!owner){
    response=ru?"Привяжите Telegram к существующему VETO аккаунту в приложении.":"Connect Telegram to your existing VETO account in the app.";
  } else if(command==="alerts"){
    response=ru?"Настройте важность, тихие часы и категории уведомлений в VETO.":"Choose alert severity, quiet hours and event categories in VETO.";
  } else if(command==="account"){
    const info=await membershipOverview(owner);
    response=`<b>VETO · ${html(info.tier)}</b>${info.membership?.activeUntil?"\n"+html(info.membership.activeUntil):""}`;
  } else if(command){
    const info=await paperOverview(owner, input.includes("weekly")?7:1);
    const heading="<b>HELIX · Paper</b>";
    if(!info.available)response=heading+(ru?"\nЖурнал сейчас недоступен.":"\nThe ledger is currently unavailable.");
    else if(command==="decisions"||command==="risk"){
      const rows=command==="risk"?info.decisions.filter(x=>x.action==="RISK_HALT"):info.decisions;
      response=[heading,...rows.slice(0,4).map(x=>`${html(x.instrument)} · ${html(x.action)} · ${html(x.reason)}\n${html(x.when)}`)].join("\n");
      if(!rows.length)response+=ru?"\nПодтверждённых событий за 24 часа нет.":"\nNo confirmed events in the last 24 hours.";
    } else if(command==="report"&&info.period){
      const p=info.period;
      response=`${heading}\n${p.days}d · ${ru?"Симуляция":"Simulation"}\n${ru?"Закрытые сделки":"Closed trades"} · ${p.closed??"—"}\nRealized PnL · ${format(p.realized)}\n${ru?"Комиссии":"Fees"} · ${format(p.fees)}\nRisk Firewall · ${p.riskEvents??"—"}`;
      if(!p.complete)response+=ru?"\nНеполный период.":"\nIncomplete reporting period.";
    } else {
      const rows=command==="positions"?info.runs.filter(x=>x.position):info.runs;
      response=[heading,...rows.slice(0,8).map(x=>`${html(x.instrument)} · ${html(x.status)}${command==="portfolio"?" · "+format(x.balance):""}${command==="positions"&&x.position?" · "+html(x.position.side)+" · "+format(x.position.entry):""}\n${html(x.updatedAt)}`)].join("\n");
      if(!rows.length)response+=ru?"\nПодтверждённых данных пока нет.":"\nNo confirmed records yet.";
    }
  } else if(input) {
    const a=await askVeto(owner,input,lang);response=`<b>${html(a.source)}</b>\n${html(a.text)}`;
  }
  if(!response)return;
  const payload={chat_id:actor,text:response,parse_mode:"HTML",protect_content:true,
    reply_markup:markup,link_preview_options:{is_disabled:true}};
  if(cb["id"]&&id(message["message_id"])){
    await telegram("editMessageText",{...payload,message_id:message["message_id"]});
  }else{
    await telegram("sendMessage",payload);
  }
  if(command)console.info("[veto-telegram] COMMAND_DELIVERED",command,lang);
}
