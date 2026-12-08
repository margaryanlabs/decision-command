import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { ArrowRight, ExternalLink, Globe2, LockKeyhole, RadioTower, ShieldCheck } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { VetoWorldEye } from "@/components/world/veto-world-eye";
import { useI18n } from "@/lib/i18n";
import { chartsProductSite } from "@/lib/veto-charts-public-seo";
import "@/components/world/veto-world-eye.css";
import "@/components/public/veto-public-eye.css";

/**
 * VETO Eye public observatory. No shell session provider, getSession(),
 * private market-model hooks, account queries or trade controls.
 * Its World globe consumes open geodata and the read-only policy bulletin APIs.
 */
export const Route = createFileRoute("/eye")({
  head: () => chartsProductSite ? {meta:[{title:"VETO ATLAS — Global Observation"},{name:"robots",content:"noindex, follow"}]} : ({
    meta: [
      { title: "VETO Eye — Free Interactive World Intelligence Map" },
      { name: "description", content: "Explore the free VETO Eye world globe: NASA and USGS georeferenced observations, official Federal Reserve and EU policy publications, and source-verified event research without signing in." },
      { property: "og:title", content: "VETO Eye — Public World Intelligence" },
      { property: "og:description", content: "Explore a real interactive globe with official event sources. No account required." },
    ],
  }),
  component: PublicVetoEyePage,
});

function PublicVetoEyePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  if (chartsProductSite) return <Navigate to="/eye-lite" replace />;

  return (
    <div className="veto-client-shell veto-public-eye-shell min-h-screen min-w-0 bg-background text-foreground">
      {!chartsProductSite && <PublicNav />}
      <main id="veto-eye-public-main" className="veto-public-eye-main mx-auto w-full max-w-[1720px] min-w-0 px-3 pb-16 pt-5 sm:px-6 lg:px-9 lg:pt-8">
        <header className="veto-public-eye-intro">
          <div className="veto-public-eye-intro__copy">
            <div className="veto-public-eye-intro__kicker"><Globe2 size={15} aria-hidden="true" /> VETO / WORLD INTELLIGENCE</div>
            <h1>VETO <em>Eye.</em></h1>
            <p>{ru
              ? "Планета, события и проверяемые источники. Поворачивай Землю, выбирай события и открывай первоисточники — без регистрации и без входа в аккаунт."
              : "Earth, events, and auditable sources. Rotate the globe, select observations and inspect the official source — no account or sign-in required."}</p>
          </div>
          <div className="veto-public-eye-intro__actions">
            <span className="veto-public-eye-open"><ShieldCheck size={15} aria-hidden="true"/>{ru ? "Открыто всем" : "OPEN TO EVERYONE"}</span>
            <Link to="/markets" className="veto-public-eye-intro__link">
              <RadioTower size={15} aria-hidden="true" /> {ru ? "Рынки VETO" : "VETO Markets"} <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </header>
        <VetoWorldEye
          ru={ru}
          symbol="BTC"
          decisionCurrent={false}
          decisionLabel=""
          publicMode
        />
        <section className="veto-public-eye-bottom" aria-label={ru ? "О данных и личном кабинете" : "Sources and private features"}>
          <div>
            <span><ShieldCheck size={16} aria-hidden="true" /> {ru ? "ПРОВЕРЯЕМЫЕ ИСТОЧНИКИ" : "AUDITABLE SOURCES"}</span>
            <h2>{ru ? "Открытая карта. Закрытые торговые действия." : "Open map. Protected trading."}</h2>
            <p>{ru
              ? "Наблюдения NASA EONET и USGS, публикации ФРС и Еврокомиссии — открыты. Личный портфель, Risk Gate, Agent, история решений и любые торговые действия доступны только после авторизации."
              : "NASA EONET and USGS observations, Federal Reserve and European Commission publications are public. Your portfolio, Risk Gate, Agent, decision history and all trading actions stay behind authentication."}</p>
          </div>
          {chartsProductSite
            ? <Link to="/eye-lite" className="veto-public-eye-bottom__account">
              <Globe2 size={16} aria-hidden="true" />{ru ? "Аналитика VETO Eye" : "VETO Eye research"}<ArrowRight size={14} aria-hidden="true"/>
            </Link>
            : <Link to="/auth" search={{mode:"signin",next:"/gods-eye"}} className="veto-public-eye-bottom__account">
              <LockKeyhole size={16} aria-hidden="true" />{ru ? "Личный кабинет VETO" : "Private VETO workspace"}<ExternalLink size={14} aria-hidden="true"/>
            </Link>}
        </section>
      </main>
    </div>
  );
}
