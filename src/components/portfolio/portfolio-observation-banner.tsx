import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, FlaskConical, ShieldCheck } from "lucide-react";
import { SurfaceState, Tag } from "@/components/shared/primitives";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { usePaperSandbox } from "@/data/account/use-paper-sandbox";
import { useServerPaperPortfolio } from "@/data/account/use-server-paper-portfolio";
import { resolveCapitalAuthority } from "@/domain/capital-authority";
import { useI18n } from "@/lib/i18n";
import { fmtUsd } from "@/lib/format";

export function PortfolioObservationBanner() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const observed = useConsolidatedAccounts();
  const localPaper = usePaperSandbox();
  const serverPaper = useServerPaperPortfolio();
  const [capital, setCapital] = useState(100_000);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const authority = useMemo(() => resolveCapitalAuthority({
    observedAccountCount: observed.accounts.length,
    hasServerPaper: Boolean(serverPaper.portfolio),
    hasLocalPaper: Boolean(localPaper.sandbox),
  }), [observed.accounts.length, serverPaper.portfolio, localPaper.sandbox]);

  const startPaper = async () => {
    setBusy(true); setActionError(null);
    try {
      if (serverPaper.canUseServer && serverPaper.status !== "ERROR") {
        await serverPaper.createOrReset(capital);
        localPaper.reset();
      } else {
        localPaper.create(capital);
      }
    } catch (error) {
      // Keep pre-production/demo usable when the migration or database is not yet live,
      // but expose the downgrade instead of pretending the server operation succeeded.
      localPaper.create(capital);
      setActionError(`${error instanceof Error ? error.message : "SERVER_PAPER_UNAVAILABLE"} · LOCAL FALLBACK ACTIVE`);
    } finally { setBusy(false); }
  };

  if (authority === "OBSERVED") {
    return (
      <div className="portfolio-observation-banner portfolio-observation-banner--verified rounded-2xl border border-pos/20 bg-pos/[.035] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className={observed.portfolioEvidenceFresh ? "size-4 text-pos" : "size-4 text-warn"}/>
              <Tag tone={observed.portfolioEvidenceFresh ? "pos" : "warn"}>
                {observed.portfolioEvidenceFresh
                  ? (ru ? "СВЕЖИЙ READ-ONLY СНИМОК" : "FRESH READ-ONLY SNAPSHOT")
                  : (ru ? "ПОСЛЕДНИЙ СНИМОК · СВЕЖЕСТЬ НЕ ПОДТВЕРЖДЕНА" : "LAST KNOWN · FRESHNESS UNVERIFIED")}
              </Tag>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {observed.portfolioEvidenceFresh
                ? (ru ? "Risk-метрики построены по наблюдаемым read-only аккаунтам. Paper capital не смешивается с реальным портфелем." : "Risk metrics reflect observed read-only accounts. Paper capital stays separate from the observed portfolio.")
                : (ru ? "Доступны только последние наблюдения. До обновления источников нельзя считать эти значения текущим equity или подтверждённым торговым допуском." : "Only last-known observations are available. Until sources refresh, this is not current equity or verified trading permission.")}
            </p>
          </div>
          <Link to="/connections" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">{ru ? "Управлять подключениями" : "Manage connections"}<ArrowUpRight className="size-3"/></Link>
        </div>
      </div>
    );
  }

  const paperEquity = serverPaper.portfolio?.starting_equity_usd ?? localPaper.sandbox?.equityUsd ?? null;
  const paperLabel = authority === "PAPER_SERVER"
    ? (ru ? "Paper Portfolio" : "Paper Portfolio")
    : authority === "PAPER_LOCAL"
      ? (ru ? "Paper Portfolio · local" : "Paper Portfolio · local")
      : null;

  return (
    <div className="portfolio-observation-banner portfolio-observation-banner--paper rounded-2xl border border-warn/20 bg-warn/[.025] p-4 md:p-5">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-warn/20 bg-warn/[.05]"><FlaskConical className="size-4 text-warn"/></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone="warn">{ru?"НУЖНО ПОДКЛЮЧЕНИЕ":"CONNECTION NEEDED"}</Tag>
            {paperLabel && paperEquity != null && <Tag tone="info">{paperLabel} {fmtUsd(paperEquity, 0)}</Tag>}
            {serverPaper.authenticated && serverPaper.status === "LIVE" ? <Tag tone="pos">{ru?"Paper сохранён":"Paper saved"}</Tag> : null}
          </div>
          <h2 className="mt-3 text-lg font-semibold">{ru ? "Не показываем simulated capital как будто это реальные деньги на бирже." : "Simulated capital is never presented as observed exchange equity."}</h2>
          <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">{ru ? "Авторизованный workspace хранит Paper Portfolio на сервере. Если сервер временно недоступен, используется явно помеченный local fallback. Оба варианта подходят для симуляции и сайзинга, но не считаются реальным биржевым equity и не разрешают реальное исполнение." : "An authenticated workspace stores Paper Portfolio server-side. If the server is temporarily unavailable, an explicitly labeled local fallback is used. Both support simulation and sizing, but neither counts as observed exchange equity or enables live execution."}</p>
          {(actionError || serverPaper.error) && <div className="mt-3"><SurfaceState state="degraded" compact title={ru?"Серверный Paper Portfolio временно недоступен":"Server Paper Portfolio is temporarily unavailable"} detail={ru?"VETO использует явно помеченный local Paper fallback. Это не влияет на реальные portfolio gates.":"VETO is using an explicitly labeled local Paper fallback. Real portfolio gates are unaffected."}/></div>}
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <label className="text-[10px] text-muted-foreground"><span className="mb-1 block">Paper capital</span><input type="number" min={100} max={1_000_000_000} step={1000} value={capital} onChange={(e)=>setCapital(Number(e.target.value)||100000)} className="h-9 w-36 rounded-lg border border-hairline bg-[#09090b] px-3 text-xs outline-none focus:border-primary/50"/></label>
            <button type="button" disabled={busy} onClick={()=>void startPaper()} className="h-9 rounded-lg border border-primary/30 bg-primary/10 px-3 text-xs font-semibold text-primary hover:bg-primary/15 disabled:opacity-50">{busy ? (ru ? "Создаю…" : "Creating…") : paperLabel ? (ru ? "Новая Paper epoch" : "New Paper epoch") : (ru ? "Начать Paper Portfolio" : "Start Paper Portfolio")}</button>
            <Link to="/connections" className="inline-flex h-9 items-center gap-1 rounded-lg border border-hairline px-3 text-xs hover:bg-surface-2">{ru ? "Подключить read-only" : "Connect read-only"}<ArrowUpRight className="size-3"/></Link>
            {authority === "PAPER_SERVER" && <button type="button" onClick={()=>void serverPaper.archive()} className="h-9 px-2 text-[10px] text-muted-foreground hover:text-foreground">{ru ? "Архивировать Paper" : "Archive Paper"}</button>}
            {authority === "PAPER_LOCAL" && <button type="button" onClick={localPaper.reset} className="h-9 px-2 text-[10px] text-muted-foreground hover:text-foreground">{ru ? "Удалить local fallback" : "Clear local fallback"}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
