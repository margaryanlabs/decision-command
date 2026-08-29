import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, FlaskConical, ShieldCheck } from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { usePaperSandbox } from "@/data/account/use-paper-sandbox";
import { useI18n } from "@/lib/i18n";
import { fmtUsd } from "@/lib/format";

export function PortfolioObservationBanner() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const observed = useConsolidatedAccounts();
  const paper = usePaperSandbox();
  const [capital, setCapital] = useState(100_000);

  if (observed.accounts.length > 0) {
    return (
      <div className="rounded-2xl border border-pos/20 bg-pos/[.035] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2"><ShieldCheck className="size-4 text-pos"/><Tag tone="pos">OBSERVED PORTFOLIO</Tag></div>
            <p className="mt-2 text-xs text-muted-foreground">{ru ? "Risk-метрики ниже построены по реально наблюдаемым read-only аккаунтам." : "Risk metrics below are built from actually observed read-only accounts."}</p>
          </div>
          <Link to="/connections" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">{ru ? "Управлять подключениями" : "Manage connections"}<ArrowUpRight className="size-3"/></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-warn/20 bg-warn/[.025] p-4 md:p-5">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-warn/20 bg-warn/[.05]"><FlaskConical className="size-4 text-warn"/></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><Tag tone="warn">NO OBSERVED PORTFOLIO</Tag>{paper.sandbox && <Tag tone="info">PAPER SANDBOX {fmtUsd(paper.sandbox.equityUsd, 0)}</Tag>}</div>
          <h2 className="mt-3 text-lg font-semibold">{ru ? "Не показываем нули как будто это реальные данные." : "VETO will not present zeros as if they were observed capital."}</h2>
          <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">{ru ? "Подключи биржу только с read-only правами или создай локальный Paper Portfolio для UX/сайзинга. Paper sandbox изолирован: он не становится observed equity, не даёт execution authority и не попадает в Proof-of-Edge." : "Connect a read-only exchange account or create a local Paper Portfolio for UX and sizing. The sandbox is isolated: it never becomes observed equity, grants no execution authority and never enters Proof-of-Edge."}</p>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <label className="text-[10px] text-muted-foreground"><span className="mb-1 block">{ru ? "Paper capital" : "Paper capital"}</span><input type="number" min={100} step={1000} value={capital} onChange={(e)=>setCapital(Number(e.target.value)||100000)} className="h-9 w-36 rounded-lg border border-hairline bg-[#09090b] px-3 text-xs outline-none focus:border-primary/50"/></label>
            <button type="button" onClick={()=>paper.create(capital)} className="h-9 rounded-lg border border-primary/30 bg-primary/10 px-3 text-xs font-semibold text-primary hover:bg-primary/15">{paper.sandbox ? (ru ? "Перезапустить Paper" : "Reset Paper") : (ru ? "Начать Paper Portfolio" : "Start Paper Portfolio")}</button>
            <Link to="/connections" className="inline-flex h-9 items-center gap-1 rounded-lg border border-hairline px-3 text-xs hover:bg-surface-2">{ru ? "Подключить read-only" : "Connect read-only"}<ArrowUpRight className="size-3"/></Link>
            {paper.sandbox && <button type="button" onClick={paper.reset} className="h-9 px-2 text-[10px] text-muted-foreground hover:text-foreground">{ru ? "Удалить sandbox" : "Clear sandbox"}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
