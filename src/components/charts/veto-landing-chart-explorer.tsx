import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { LANDING_BTC_ARCHIVE } from "@/domain/veto-landing-btc-archive";
import { LANDING_INTERVALS } from "@/domain/veto-landing-market";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { useI18n } from "@/lib/i18n";
import { VetoV87MotionChart } from "./veto-charts-v87-motion-chart";

/**
 * The homepage is a cinematic, source-honest product story, not a second trading terminal.
 * Market/timeframe, Clean/Smart/Pro, refresh and manual playback belong to /veto-charts.
 * Here we use a verified, recorded Hyperliquid OHLCV case with a confirmed WAIT outcome.
 */
export function VetoLandingChartExplorer({ ru }: { ru: boolean }) {
  const { locale } = useI18n();
  const terminal = localizedPublicHref(
    chartLinkForMarketContext("BTC", LANDING_INTERVALS["4H"]) ?? "/veto-charts",
    locale,
  );

  return <section className="vl-chart-explorer vl-market-film" data-landing-chart-source="archive"
    aria-label={ru ? "Историческая демонстрация аналитики VETO" : "VETO historical market intelligence demonstration"}>
    <div className="vl-film-caption">
      <strong>{ru ? "ИНТЕЛЛЕКТ РЫНКА В ДВИЖЕНИИ" : "MARKET INTELLIGENCE IN MOTION"}</strong>
      <span data-landing-archive-disclosure>{ru ? "Проверенные исторические данные · не текущие котировки. Никаких придуманных сигналов." : "Recorded evidence · not live quotes. No invented trading signals."}</span>
    </div>
    {LANDING_BTC_ARCHIVE
      ? <VetoV87MotionChart ru={ru} snapshot={LANDING_BTC_ARCHIVE}
          mode="pro" terminalHref={terminal} landingFilm/>
      : <div className="vl-film-unavailable" role="status">
          {ru ? "Исторические данные недоступны. Откройте полноценный терминал." :
            "Verified historical data is unavailable. Explore the full trading terminal."}
          <a href={terminal}>{ru ? "Открыть терминал" : "Explore terminal"}</a>
        </div>}
  </section>;
}
