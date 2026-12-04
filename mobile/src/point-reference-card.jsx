import React from "react";
import {pointPresentation} from "./point-ask.mjs";
export function PointReferenceCard({point,ru,onAsk,chart=false}){
 const v=pointPresentation(point,ru);if(!v)return null;const t=(en,r)=>ru?r:en;
 return <div className={"point-reference"+(chart?" chart-point-reference":"")} data-point-ask="ready"><div className="point-reference-detail"><strong>{v.label}</strong><span className="point-reference-state">{v.state}</span><small>{point.instrument} · Hyperliquid Perp · {point.timeframe}</small><strong className="point-reference-price">{v.price} USD</strong><small>{t("Registry confirmation","Подтверждение в реестре")}: {v.confirmed}</small><small>{t("Observation cutoff","Граница наблюдения")}: {v.cutoff}</small><small>{t("Local reference · not AI evidence","Локальная ссылка · не доказательство AI")}</small></div><button type="button" className="eye-watch" onClick={onAsk}>Point &amp; Ask</button></div>
}
