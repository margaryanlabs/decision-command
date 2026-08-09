import { Link } from "@tanstack/react-router";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { usePortfolioCorrelations } from "@/data/market/use-portfolio-correlations";
import { analyzeLivePortfolioRisk } from "@/domain/portfolio-risk-v2";
import { useI18n } from "@/lib/i18n";

export function PortfolioPreflightStrip(){
 const {locale}=useI18n();const ru=locale==="ru";const account=useHyperliquidAccount();const live=useLiveMarkets();
 const symbols=account.snapshot?.positions.map(p=>p.symbol)??[];const corr=usePortfolioCorrelations(symbols);
 if(!account.snapshot)return null;
 const marks=Object.fromEntries(live.markets.map(m=>[m.symbol,m.price]));
 const risk=analyzeLivePortfolioRisk({positions:account.snapshot.positions,equity:account.snapshot.accountValue,marginUsed:account.snapshot.marginUsed,marks,correlations:corr.correlations});
 return <section className="mx-auto mt-3 max-w-[1840px]"><Panel title={ru?"Portfolio preflight":"Portfolio preflight"} subtitle={ru?"Live риск портфеля подключён к Decision OS":"Live portfolio pressure is now connected to Decision OS"} action={<Link to="/risk" className="flex items-center gap-1 text-[10px] font-semibold text-primary">{ru?"СИМУЛИРОВАТЬ СДЕЛКУ":"SIMULATE TRADE"}<ArrowRight size={12}/></Link>}><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><Stat label="Risk" value={`${risk.riskScore}/100`} tone={risk.riskScore>=66?"text-neg":risk.riskScore>=35?"text-warn":"text-pos"}/><Stat label={ru?"Корреляционный риск":"Correlation load"} value={`${risk.correlatedExposurePct.toFixed(0)}%"`.replace('"','')} /><Stat label="5x+ exposure" value={`${risk.leverageConcentrationPct.toFixed(0)}%`}/><Stat label={ru?"Ближайшая ликвидация":"Nearest liquidation"} value={risk.nearestLiquidationPct==null?"—":`${risk.nearestLiquidationPct.toFixed(1)}%`} tone={risk.nearestLiquidationPct!=null&&risk.nearestLiquidationPct<12?"text-neg":undefined}/><div className="flex items-center justify-between rounded-xl border border-hairline bg-[#09090b] px-3 py-2"><div><div className="label-xs">Correlation model</div><div className="mt-1 text-xs font-semibold">168H / {corr.status}</div></div><Tag tone={corr.status==="LIVE"?"pos":"warn"}><ShieldAlert size={11}/> V3</Tag></div></div></Panel></section>
}
