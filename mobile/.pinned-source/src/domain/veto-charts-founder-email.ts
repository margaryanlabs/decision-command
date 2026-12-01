/**
 * VETO Charts / founder welcome email.
 * Content only; this module NEVER sends mail or reads secrets.
 * Send later only from a Charts-owned trusted server after verified signup,
 * a delivery ledger and reply-capable monitored mailbox exist.
 */
import type {ChartsLocale} from "./veto-charts-commerce.ts";

const ROOT="https://vetointelligence.com";
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,char=>({
 "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;",
} as Record<string,string>)[char]??char);

export type FounderEmail={fromName:string;subject:string;html:string;text:string};
export function composeChartsFounderWelcome(input:{
 locale:ChartsLocale;displayName?:string|null;
}):FounderEmail{
 const ru=input.locale==="ru";
 const trimmed=(input.displayName??"").trim();
 const safeName=trimmed.length>0&&trimmed.length<=48?trimmed:"";
 const name=safeName?escapeHtml(safeName):"";
 const greeting=ru?(name?"Привет, "+name+"!":"Привет!"):(name?"Hi, "+name+"!":"Hi!");
 const subject=ru?"Лично от основателя VETO Charts":"A personal welcome to VETO Charts";
 const intro=ru
  ?"Я Арман Маргарян, основатель VETO. Спасибо, что присоединились к VETO Charts."
  :"I'm Arman Margaryan, founder of VETO. Thanks for joining VETO Charts.";
 const mission=ru
  ?"Мы создаём инструмент для проверки рыночного контекста, гипотез и риска, а не машину торговых обещаний."
  :"We're building a place to inspect market context, test hypotheses and understand risk — not a machine for trading promises.";
 const invitation=ru
  ?"Начните с графиков, изучите Академию или откройте виртуальный Paper Bot. Если захотите, расскажите нашей команде, что мешает вам принимать более качественные решения."
  :"Explore the charts, visit Academy or open the virtual Paper Bot. We'd love to hear what makes your research harder and what we should improve.";
 const cta=ru?"Открыть VETO Charts":"Explore VETO Charts";
 const sign=ru?"Арман Маргарян":"Arman Margaryan";
 const label=ru?"Основатель VETO":"Founder, VETO";
 const note=ru
  ?"VETO Charts — исследовательский инструмент. Виртуальные сделки не гарантируют прибыль. Вы получили это письмо в связи с регистрацией."
  :"VETO Charts is a research tool. Virtual trades don't guarantee returns. You're receiving this email because you signed up.";
 const html=[
  '<!doctype html><html lang="',input.locale,'"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1"></head>',
  '<body style="margin:0;padding:0;background-color:#0c0d11;color:#f4eef2;">',
  '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;background-color:#0c0d11;">',
  '<tr><td align="center" style="padding:28px 14px;">',
  '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:590px;border-collapse:collapse;border:1px solid #40323f;background-color:#15151a;">',
  '<tr><td style="padding:24px 28px;border-bottom:1px solid #3d343f;">',
  '<span style="font-family:Arial,sans-serif;font-weight:bold;font-size:20px;letter-spacing:4px;color:#f5f0f4;">VETO</span>',
  '<span style="padding-left:12px;font-family:Arial,sans-serif;font-size:10px;letter-spacing:3px;color:#c39bad;">CHARTS</span></td></tr>',
  '<tr><td style="padding:42px 28px 32px;">',
  '<div style="color:#b98da6;font-family:Arial,sans-serif;font-weight:bold;font-size:10px;letter-spacing:2px;">A NOTE FROM THE FOUNDER</div>',
  '<h1 style="color:#fff;font-family:Arial,sans-serif;font-size:30px;line-height:1.25;letter-spacing:-1px;margin:20px 0 25px;">',greeting,'</h1>',
  '<p style="font-family:Arial,sans-serif;font-size:15px;line-height:1.85;color:#d9cad6;margin:0 0 18px;">',intro,'</p>',
  '<p style="font-family:Arial,sans-serif;font-size:15px;line-height:1.85;color:#c3b5c2;margin:0 0 18px;">',mission,'</p>',
  '<p style="font-family:Arial,sans-serif;font-size:15px;line-height:1.85;color:#c3b5c2;margin:0 0 28px;">',invitation,'</p>',
  '<a href="',ROOT,'/veto-charts" style="display:inline-block;padding:15px 21px;border:1px solid #9f6984;border-radius:8px;background-color:#6d4055;color:#fff;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;font-weight:bold;">',cta,'</a>',
  '<div style="margin-top:38px;padding-top:22px;border-top:1px solid #3d343f;">',
  '<div style="font-family:Georgia,serif;font-size:22px;color:#e9c1d0;">',sign,'</div>',
  '<div style="font-family:Arial,sans-serif;font-size:11px;color:#a58f9f;margin-top:6px;">',label,'</div></div>',
  '</td></tr><tr><td style="padding:23px 28px;background-color:#101115;border-top:1px solid #3d343f;">',
  '<p style="color:#89818e;font-family:Arial,sans-serif;font-size:11px;line-height:1.7;margin:0;">',note,'</p>',
  '<p style="color:#766d7b;font-family:Arial,sans-serif;font-size:10px;letter-spacing:1px;margin:13px 0 0;">VETO CHARTS / MARGARYAN LABS</p>',
  '</td></tr></table></td></tr></table></body></html>',
 ].join("");
 const text=[greeting,"",intro,"",mission,"",invitation,"",cta+": "+ROOT+"/veto-charts",
  "",sign,label,"",note].join("\n").replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&");
 // Do not put a fake reply-to mailbox in the template. The sender platform
 // must set a monitored, verified reply address before emails are enabled.
 return {fromName:ru?"Арман Маргарян | VETO":"Arman Margaryan | VETO",subject,html,text};
}
