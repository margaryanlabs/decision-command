import React from "react";
import {UHI_MODE_PREVIEW,UHI_DEPTH_PREVIEW} from "../.global-source/src/domain/veto-uhi-wallet-view.ts";
/** Shared vocabulary only. No model execution, entitlement or request mutation. */
export function MobileIntelligencePreview({ru,authorized,active}){
 if(import.meta.env.VITE_MOBILE_UHI_COMMERCIAL_PREVIEW_ENABLED!=="true"||authorized!==true||active!==true)return null;
 const t=(en,r)=>ru?r:en;
 return <section className="mobile-uhi-preview" aria-label={t("Intelligence preview","Предварительная версия интеллекта")}>
 <strong>VETO Intelligence</strong><small>{t("Native research when available. Hybrid models and reasoning levels are not activated.","Собственные исследования при доступности. Гибридные модели и уровни рассуждений не активированы.")}</small>
 <fieldset disabled><legend className="sr-only">{t("Planned controls","Планируемые настройки")}</legend><label>{t("Model","Модель")}<select defaultValue="" aria-label={t("Planned model","Планируемая модель")}><option value="">{t("Not available","Недоступно")}</option>{UHI_MODE_PREVIEW.map(v=><option key={v}>{v}</option>)}</select></label><label>{t("Reasoning","Рассуждение")}<select defaultValue="" aria-label={t("Planned reasoning depth","Планируемая глубина")}><option value="">{t("Not available","Недоступно")}</option>{UHI_DEPTH_PREVIEW.map(v=><option key={v}>{v}</option>)}</select></label></fieldset></section>;
}
