import {useState} from "react";
import {ArrowUpRight,Link2} from "lucide-react";
import {chartsPriceUsd} from "@/domain/veto-charts-commerce";
import type {EnabledChartsCheckoutPlan} from "@/domain/veto-charts-billing-availability";
import {genesisCaseHref,genesisMembershipStatus,GENESIS_MEMBERSHIP_TIERS,GENESIS_CREDIT_TARGETS,GENESIS_PRICE_TARGETS,GENESIS_HELIX_TARGET_MONTHLY_USD} from "@/domain/veto-genesis-public-continuity";
import type {GenesisClose} from "@/domain/veto-genesis-playback";
import {useI18n} from "@/lib/i18n";
import {localizedPublicHref} from "@/lib/veto-charts-public-seo";
type Props={ru:boolean;onNavigate:(target:string)=>void};
const devices=[["PHONE",390],["FOLD",720],["TABLET",900],["DESKTOP",1200],["PWA",390]] as const;
export function VetoGenesisEverywhere({ru,step,onNavigate}:Props&{step:GenesisClose}){
 const [device,setDevice]=useState<(typeof devices)[number][0]>("PHONE");
 const [feedback,setFeedback]=useState<{href:string;kind:"copied"|"shared"|"manual"}|null>(null);
 const href=genesisCaseHref(step,ru);
 const tr=(en:string,r:string)=>ru?r:en;
 async function transfer(preferShare:boolean){
  const url=new URL(href,window.location.origin).href;
  onNavigate(preferShare?"genesis_mobile_share":"genesis_mobile_copy");
  if(preferShare&&typeof navigator.share==="function"){
   try{await navigator.share({title:"VETO Intelligence",url});setFeedback({href,kind:"shared"});return;}catch(error){if(error instanceof DOMException&&error.name==="AbortError")return;}
  }
  try{if(!navigator.clipboard?.writeText)throw Error("Clipboard unavailable");await navigator.clipboard.writeText(url);setFeedback({href,kind:"copied"});}catch{setFeedback({href,kind:"manual"});}
 }
 const active=feedback?.href===href?feedback.kind:null;
 return <section data-genesis-chapter="13" id="veto-mobile-showcase" className="genesis-band genesis-mobile" aria-labelledby="genesis-mobile-title"><div className="genesis-shell genesis-mobile-grid">
 <header><p className="genesis-kicker">13 / INTELLIGENCE EVERYWHERE</p><h2 id="genesis-mobile-title">{tr("Take the evidence with you.","Доказательства всегда с вами.")}</h2><p>{tr("Open the same public case on another device. The link preserves the selected close and language, not private account data.","Откройте тот же публичный кейс на другом устройстве. Ссылка сохраняет закрытие и язык, но не данные аккаунта.")}</p></header>
 <div className="genesis-mobile-transfer"><div className="genesis-proof-tabs" role="group" aria-label={tr("Illustrative layout","Схема формата")}>{devices.map(([id])=><button type="button" key={id} aria-pressed={device===id} onClick={()=>setDevice(id)}>{id}</button>)}</div>
 <div className="genesis-device-outline" data-device={device}><div className="genesis-device-record"><span>BTC-PERP / 4H</span><strong>{tr("Selected close","Выбранное закрытие")} · 0{step+1} / 03</strong><span>{ru?"RU":"EN"} · {tr("Public archive","Публичный архив")}</span></div></div>
 <p className="genesis-research-note">{tr("Responsive layout illustration, not a device test or native/PWA release claim.","Схема адаптивного формата, не тест устройства и не подтверждение релиза приложения/PWA.")}</p>
 <div className="genesis-replay-actions"><button type="button" className="genesis-button" onClick={()=>void transfer(true)}>{tr("Share case","Поделиться кейсом")}<Link2 size={15}/></button><button type="button" className="genesis-link" onClick={()=>void transfer(false)}>{tr("Copy link","Копировать ссылку")}</button><a className="genesis-link" href={href}>{tr("Open case","Открыть кейс")}<ArrowUpRight size={15}/></a></div>
 <p role="status">{active==="copied"?tr("Link copied.","Ссылка скопирована."):active==="shared"?tr("Share completed.","Ссылка передана."):active==="manual"?tr("Select the link below.","Выделите ссылку ниже."):""}</p>
 {active==="manual"&&<label className="genesis-share">{tr("Case link","Ссылка на кейс")}<input readOnly value={new URL(href,window.location.origin).href} onFocus={e=>e.currentTarget.select()}/></label>}
 </div></div></section>;
}
export function VetoGenesisNext({ru}:Pick<Props,"ru">){
 const [focus,setFocus]=useState(0);
 const themes=ru?[["Invest / Portfolio","Заморожено. Возобновление только после отдельной приёмки."],["Sculpt","Заморожено. Нет обещания даты релиза."],["Community","Заморожено. Не входит в текущую активную разработку."]]:[["Invest / Portfolio","Frozen. Resumption requires separate acceptance."],["Sculpt","Frozen. No release date promised."],["Community","Frozen. Outside current active development."]];
 return <section data-genesis-chapter="14" id="veto-platform" className="genesis-band genesis-living" aria-labelledby="genesis-next-title"><div className="genesis-shell genesis-living-grid"><header><p className="genesis-kicker">14 / VETO NEXT</p><h2 id="genesis-next-title">{ru?"За горизонтом сегодняшнего дня.":"Beyond today."}</h2><p>{ru?"Будущие направления не являются доступными продуктами. Приоритет — Charts, AI, ATLAS и HELIX.":"Future directions are not available products. Current priorities are Charts, AI, ATLAS and HELIX."}</p></header><div className="genesis-memory-record"><div className="genesis-proof-tabs" role="group" aria-label="VETO NEXT">{themes.map(([title],i)=><button type="button" key={title} aria-pressed={i===focus} onClick={()=>setFocus(i)}>{title}</button>)}</div><div className="genesis-proof-focus" aria-live="polite"><small>{ru?"ЗАМОРОЖЕНО":"FROZEN"}</small><h3>{themes[focus]?.[0]}</h3><p>{themes[focus]?.[1]}</p></div></div></div></section>;
}
export function VetoGenesisMembership({ru,availability}:Pick<Props,"ru">&{availability:readonly EnabledChartsCheckoutPlan[]|null}){
 const {locale}=useI18n();const tr=(en:string,r:string)=>ru?r:en;
 return <section data-genesis-chapter="15" id="veto-pricing" className="genesis-band genesis-membership" aria-labelledby="genesis-membership-title"><div className="genesis-shell"><p className="genesis-kicker">15 / MEMBERSHIP</p><h2 id="genesis-membership-title">{tr("Choose your access.","Выберите свой доступ.")}</h2>
 <p className="genesis-research-note">{tr("Current catalogue prices are distinct from future commercial targets. AI credit targets are proposed, not verified entitlements. Final access and payment terms are checked in the plans workspace.","Текущий каталог отделён от будущих целевых цен. Целевые AI-кредиты запланированы, но не подтверждены как доступные лимиты. Условия и доступ проверяются на странице тарифов.")}</p>
 <ul className="genesis-plan-grid">{GENESIS_MEMBERSHIP_TIERS.map(tier=>{const state=genesisMembershipStatus(tier,availability);return <li key={tier} data-membership-state={state}><h3>{tier}</h3><strong className="genesis-tier-price">${chartsPriceUsd(tier,"monthly")} <small>/ {tr("mo","мес")}</small></strong><p>{GENESIS_PRICE_TARGETS[tier]!==chartsPriceUsd(tier,"monthly")&&<small>{tr("Planned price · not active","Целевая цена · не активирована")} · ${GENESIS_PRICE_TARGETS[tier]}/{tr("mo","мес")}</small>}</p><p>{GENESIS_CREDIT_TARGETS[tier].toLocaleString(ru?"ru-RU":"en-US")} {tr("AI credits · target","AI-кредитов · цель")}</p><p>{state==="PUBLIC"?tr("Public access","Публичный доступ"):state==="CHECKOUT_REPORTED"?tr("Checkout reported available; verify terms","Оплата заявлена доступной; проверьте условия"):state==="UNCONFIRMED"?tr("Availability unconfirmed","Доступность не подтверждена"):tr("Checkout closed","Оформление закрыто")}</p><a className="genesis-link" href={localizedPublicHref(tier==="FREE"?"/veto-charts":"/pricing",locale)}>{tier==="FREE"?tr("Open Charts","Открыть Charts"):tr("View terms","Условия тарифа")}<ArrowUpRight size={15}/></a></li>})}</ul>
 <p className="genesis-research-note">{tr("HELIX Private is separate. Subscription does not authorize live trading.","HELIX Private — отдельная подписка. Подписка не предоставляет разрешение на Live Trading.")} {tr("Current catalogue","Текущий каталог")} · ${chartsPriceUsd("HELIX","monthly")}/{tr("mo","мес")}; {tr("planned commercial price, not active","целевая цена, не активирована")} · ${GENESIS_HELIX_TARGET_MONTHLY_USD}/{tr("mo","мес")}. <a href={localizedPublicHref("/helix-private",locale)}>HELIX Private</a></p></div></section>;
}
export function VetoGenesisFinal({ru,account,accountLabel,onNavigate}:Props&{account:string;accountLabel:string}){
 const {locale}=useI18n();
 return <section data-genesis-chapter="16" className="genesis-band genesis-final" aria-labelledby="genesis-final-title"><div className="genesis-shell"><img src="/veto-mark.svg" width={56} height={56} alt=""/><p className="genesis-kicker">16 / ENTER VETO</p><h2 id="genesis-final-title">{ru?"Каждое решение требует доказательств.":"Every decision needs evidence."}</h2><div className="genesis-actions"><a className="genesis-button" href={localizedPublicHref("/veto-charts",locale)} onClick={()=>onNavigate("terminal")}>{ru?"Открыть терминал":"Launch VETO"}<ArrowUpRight size={17}/></a><a className="genesis-link" href={account} onClick={()=>onNavigate("genesis_account")}>{accountLabel}<ArrowUpRight size={17}/></a></div><p className="genesis-research-note">{ru?"Доступ зависит от аккаунта и действующих условий.":"Access depends on account and current terms."}</p><nav className="genesis-final-links" aria-label={ru?"Методология и поддержка":"Methodology and support"}>{([["/academy/evidence","Methodology","Методология"],["/system-status","Source status","Статус источников"],["/risk-disclosure","Risk disclosure","Риски"],["/privacy","Privacy","Приватность"],["/support","Support","Поддержка"]] as const).map(([url,en,r])=><a key={url} href={localizedPublicHref(url,locale)}>{ru?r:en}</a>)}</nav></div></section>;
}
