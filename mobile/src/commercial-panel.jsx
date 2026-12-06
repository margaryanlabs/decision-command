import React,{useEffect,useState} from "react";
import {ShieldCheck,LockKeyhole} from "lucide-react";
import {capabilityReadout} from "./commercial.mjs";
import {MobileWallet} from "./mobile-wallet.jsx";
import {PremiumExperience} from "./premium-experience.jsx";
import "./premium-experience.css";
import {membershipPresentation} from "./product-presentation.mjs";
const rows=[["DATA_TRUST_AND_WAIT","Evidence & WAIT","Доказательства и WAIT"],["BASIC_RISK","Basic risk","Базовый риск"],["SAVED_RISK_BUDGET","Saved risk budget","Сохранение бюджета риска"],["PRIVATE_JOURNAL","Private journal","Личный журнал"],["BASIC_ALERTS","Basic alerts","Базовые алерты"],["SERVER_RESEARCH","Server research","Серверные исследования"],["SERVER_FOLLOWUP","Research follow-up","Продолжение исследований"],["RESEARCH_MEMORY","Research memory","Память исследований"],["PAPER_BOT_ADVANCED","Advanced paper bot","Расширенный paper bot"],["SCANNER_AUTOMATION","Scanner automation","Автоматизация сканера"],["STRATEGY_PROOF","Strategy proof","Проверка стратегий"],["RESEARCH_API_FUTURE","Research API","Research API"]];
const tiers=["FREE","PLUS","PRO","RESEARCH"];
export function CommercialPanel({identity,ru,active=true}){
 const t=(en,r)=>ru?r:en,[now,setNow]=useState(Date.now());
 useEffect(()=>{if(!active)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(timer)},[active]);
 const m=membershipPresentation(identity,now);
 const labels={disabled:t("Mobile sign-in disabled","Мобильный вход отключён"),"signed-out":t("Sign in required","Необходим вход"),unavailable:t("Plan not verified","Тариф не подтверждён"),verified:t("Server verified","Подтверждено сервером")};
 return <section className="pcc-section commercial-workspace" aria-label={t("Membership and credits","Подписка и кредиты")}>
 <div className="membership-hero" data-membership-state={m.state}><div className="workspace-bar"><span className="mobile-section-kicker">VETO MEMBERSHIP</span><ShieldCheck size={20}/></div><strong className="membership-tier">{m.tier??"—"}</strong><span role="status">{labels[m.state]}</span><small>{m.expiresAt?t("Valid until ","Действует до ")+new Date(m.expiresAt).toLocaleDateString(ru?"ru":"en",{dateStyle:"medium"}):t("Charts membership · server account","Подписка Charts · серверный аккаунт")}</small></div>
 <MobileWallet key={identity.sessionEpoch} identity={identity} ru={ru} active={active}/>
 <p className="privacy-note">{t("Credit purchases, spending and plan changes are not enabled in this preview.","Покупка, списание кредитов и смена тарифов в этой версии не включены.")}</p>
 <PremiumExperience key={identity.sessionEpoch} identity={identity} ru={ru} active={active}/>
 <h2>{t("Existing Charts plan policy","Действующая политика тарифов Charts")}</h2><div className="membership-policy">{tiers.map(tier=><section className="membership-policy-tier" key={tier} data-plan-tier={tier}><header><strong>{tier}</strong>{tier==="RESEARCH"?<LockKeyhole size={16}/>:m.tier===tier?<small>{t("Current plan","Текущий тариф")}</small>:null}</header>{rows.filter(([id])=>capabilityReadout(id).minimum===tier).map(([id,en,r])=><div className="membership-feature" key={id}><span>{t(en,r)}</span><small>{capabilityReadout(id).state==="closed"?t("Closed","Закрыто"):t("Server check","Проверка сервера")}</small></div>)}</section>)}</div>
 <p className="privacy-note">{t("Minimum plan requirements are not mobile access grants. Every endpoint checks authorization independently. HELIX and operator research are separate.","Минимальные тарифные требования не дают мобильный доступ. Каждый серверный инструмент независимо проверяет права. HELIX и операторские исследования отделены.")}</p></section>
}
