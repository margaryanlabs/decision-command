import { ArrowUpRight, BookOpen, ChartCandlestick, Cloud, LockKeyhole, ShieldCheck, BrainCircuit, Bookmark, Globe2 } from "lucide-react";
import type { ChartsAccountTab } from "@/domain/veto-charts-account-route";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref, chartsProductSite } from "@/lib/veto-charts-public-seo";
import { decisionAiNavigationAvailable } from "@/domain/veto-pcc-ai-handoff";
import { RENAISSANCE_WORKSPACES } from "@/domain/veto-charts-workspaces";
import "./veto-personal-workspaces.css";

type Props = {
  ru: boolean;
  title: string;
  emailMember: boolean;
  helix: boolean;
  onSection: (section: ChartsAccountTab) => void;
};

/** Navigation only. The target product owns its authentication and entitlements.
 * No private context, credentials, orders, payment or subscription changes.
 */
export function VetoPersonalWorkspaces({ru,title,emailMember,helix,onSection}:Props) {
  const {locale}=useI18n();
  const href=(path:string)=>localizedPublicHref(path,locale);
  const helixEntry=chartsProductSite && emailMember && helix;
  const aiEntry=decisionAiNavigationAvailable(chartsProductSite,import.meta.env["VITE_CHARTS_REVIEW"]);
  return <section className="vi-workspace pcc-workspaces" data-pcc-workspaces aria-labelledby="pcc-workspaces-title">
    <header className="vi-heading">
      <small>VETO / PERSONAL COMMAND CENTER</small>
      <h2 id="pcc-workspaces-title">{title}</h2>
      <p>{ru?"Один кабинет, отдельные инструменты и права доступа.":"One account hub, separate tools and access permissions."}</p>
    </header>
    <div className="pcc-workspaces-grid">
      <article className="pcc-workspace-card" data-pcc-product="charts">
        <div className="pcc-product-emblem" aria-hidden="true"><ChartCandlestick size={30}/><span className="pcc-product-orbit"/></div>
        <h3>VETO Charts</h3>
        <p>{ru?"Графики, сценарии, анализ и сохранённые решения.":"Charts, scenarios, analysis and saved decisions."}</p>
        <span className="pcc-workspace-status">{ru?"Аналитический терминал":"Analysis terminal"}</span>
        <a className="vi-action vi-action--primary" href={href(RENAISSANCE_WORKSPACES.terminal)}>{ru?"Открыть Charts":"Open Charts"}<ArrowUpRight size={16} aria-hidden="true"/></a>
      </article>
      <article className="pcc-workspace-card" data-pcc-product="ai">
        <div className="pcc-product-emblem" aria-hidden="true"><BrainCircuit size={30}/><span className="pcc-product-orbit"/></div>
        <h3>VETO AI</h3>
        <p>{ru?"Открытый интерфейс финансового интеллекта. Диалог доступен после отдельной проверки доступа. Передача личной памяти пока не подключена.":"Public financial intelligence interface. Dialogue requires separate access verification. Personal memory sharing is not connected yet."}</p>
        <span className="pcc-workspace-status">{aiEntry?(ru?"Обзор · диалог ограничен":"Overview · dialogue restricted"):(ru?"Недоступно на этом стенде":"Unavailable on this host")}</span>
        {aiEntry&&<a className="vi-action" href={href(RENAISSANCE_WORKSPACES.ai)} referrerPolicy="no-referrer">{ru?"Открыть обзор AI":"Open AI overview"}<ArrowUpRight size={16} aria-hidden="true"/></a>}
        {aiEntry&&emailMember&&<button type="button" className="vi-action" onClick={()=>onSection("journal")}>{ru?"Выбрать актив из личной памяти":"Choose an asset from decision memory"}</button>}
      </article>
      {chartsProductSite&&<article className="pcc-workspace-card" data-pcc-product="atlas">
        <div className="pcc-product-emblem" aria-hidden="true"><Globe2 size={30}/><span className="pcc-product-orbit"/></div>
        <h3>VETO Eye</h3>
        <p>{ru?"Глобальный контекст и наблюдение за рынками. Текущий интерфейс, на базе которого развивается ATLAS.":"Global market observation and context. The existing interface on which ATLAS is being developed."}</p>
        <span className="pcc-workspace-status">{ru?"Глобальные наблюдения":"Global observation"}</span>
        <a className="vi-action" href={href(RENAISSANCE_WORKSPACES.atlas)}>{ru?"Открыть Eye":"Open Eye"}<ArrowUpRight size={16} aria-hidden="true"/></a>
      </article>}
      <article className="pcc-workspace-card" data-pcc-product="helix">
        <div className="pcc-product-emblem" aria-hidden="true"><ShieldCheck size={30}/><span className="pcc-product-orbit"/></div>
        <h3>HELIX Private</h3>
        <p>{ru?"Отдельное пространство стратегий и виртуального тестирования.":"Separate strategy and virtual testing workspace."}</p>
        <span className="pcc-workspace-status">{helixEntry?(ru?"Доступ проверяется в HELIX":"Access checked in HELIX"):(ru?"Закрытый доступ":"Restricted access")}</span>
        {helixEntry?<a className="vi-action" href={href(RENAISSANCE_WORKSPACES.helix+"?mode=paper")}>{ru?"Открыть Paper":"Open Paper"}<ArrowUpRight size={16} aria-hidden="true"/></a>:<span className="pcc-workspace-note"><LockKeyhole size={15} aria-hidden="true"/>{ru?"Новые продажи отложены":"New sales postponed"}</span>}
      </article>
    </div>
    <section className="pcc-saved-workspaces" aria-label={ru?"Личные материалы":"Personal materials"}>
      <h3>{ru?"Личные материалы":"Personal materials"}</h3>
      <button type="button" className="ve-account-link" onClick={()=>onSection("watchlist")}><Bookmark size={18} aria-hidden="true"/><span><strong>{ru?"Сохранённые рынки":"Saved markets"}</strong></span><ArrowUpRight size={16} aria-hidden="true"/></button>
      {emailMember&&<>
        <button type="button" className="ve-account-link" onClick={()=>onSection("cloud")}><Cloud size={18} aria-hidden="true"/><span><strong>{ru?"Пресеты и синхронизация":"Presets & sync"}</strong></span><ArrowUpRight size={16} aria-hidden="true"/></button>
        <button type="button" className="ve-account-link" onClick={()=>onSection("journal")}><BookOpen size={18} aria-hidden="true"/><span><strong>{ru?"Личная память решений и журнал":"Private decision memory & journal"}</strong></span><ArrowUpRight size={16} aria-hidden="true"/></button>
      </>}
      {!emailMember&&<p className="pcc-workspace-note">{ru?"Приватный журнал и синхронизация доступны после подтверждённого входа по email.":"Private journal and sync require verified email sign-in."}</p>}
    </section>
  </section>;
}
