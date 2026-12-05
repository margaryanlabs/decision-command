import React from "react";
import {UHI_MODE_PREVIEW,UHI_DEPTH_PREVIEW} from "../.global-source/src/domain/veto-uhi-wallet-view.ts";
import {MobileWallet} from "./mobile-wallet.jsx";
/** Current read-only capabilities plus explicitly planned vocabulary; no execution grant. */
export function MobileIntelligencePreview({ru,authorized,active,identity,busy=false}){
 if(import.meta.env.VITE_MOBILE_UHI_COMMERCIAL_PREVIEW_ENABLED!=="true"||authorized!==true||active!==true||identity?.status?.state!=="verified")return null;
 const t=(en,r)=>ru?r:en;
 return <section className="mobile-uhi-preview" aria-label={t("Intelligence control center","Центр управления интеллектом")}>
 <strong>VETO Intelligence</strong><small>{t("AI dialogue access confirmed separately from Charts membership.","Доступ к диалогу AI подтверждён отдельно от подписки Charts.")}</small>
 <div className="intelligence-capability"><span>{t("AI dialogue","Диалог AI")}</span><strong>{t("Authorized","Разрешён")}</strong></div>
 <div className="intelligence-capability"><span>{t("Hybrid model execution","Исполнение Hybrid")}</span><strong>{t("Not activated","Не активировано")}</strong></div>
 <MobileWallet identity={identity} ru={ru} active={active} busy={busy}/>
 <details className="intelligence-planned"><summary>{t("Planned models & reasoning","Планируемые модели и рассуждения")}</summary><small>{t("Vocabulary only. No model selection, spending or reasoning depth is authorized by this preview.","Только перечень. Выбор модели, расходование кредитов и глубина рассуждений не разрешены этим предпросмотром.")}</small><div><span>{t("Models","Модели")}</span><p>{UHI_MODE_PREVIEW.join(" · ")}</p></div><div><span>{t("Reasoning","Рассуждение")}</span><p>{UHI_DEPTH_PREVIEW.join(" · ")}</p></div></details>
 </section>;
}
