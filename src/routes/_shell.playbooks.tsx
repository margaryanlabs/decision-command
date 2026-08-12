import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpenCheck, Crosshair, ShieldCheck, Workflow } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { STRATEGY_PLAYBOOKS } from "@/domain/strategy-playbooks";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/playbooks")({
  head: () => ({ meta: [
    { title: "Strategy Playbooks — VETO" },
    { name: "description", content: "Explicit strategy rules, allowed regimes, evidence requirements and invalidation discipline inside VETO." },
  ]}),
  component: StrategyPlaybooksPage,
});

function StrategyPlaybooksPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";

  return <div className="space-y-4 rise">
    <section className="relative overflow-hidden rounded-[1.6rem] border border-white/[.08] bg-[#08090b] p-5 sm:p-7">
      <div className="absolute -right-24 -top-28 size-80 rounded-full border border-primary/10"/>
      <div className="relative flex flex-wrap items-end justify-between gap-5">
        <div>
          <div className="veto-kicker">VETO / STRATEGY PLAYBOOKS</div>
          <h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.045em] sm:text-4xl">
            {ru ? "Стратегия — это контракт с самим собой до сделки." : "A strategy is a contract with yourself before the trade."}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
            {ru ? "VETO не выдаёт магические LONG/SHORT сигналы. Playbook определяет допустимый режим рынка, минимальную асимметрию, лимит риска, обязательные evidence и условия invalidation." : "VETO does not manufacture magic LONG/SHORT calls. A playbook defines the allowed regime, minimum asymmetry, risk ceiling, required evidence and invalidation conditions."}
          </p>
        </div>
        <Tag tone="info">RULE-BOUND</Tag>
      </div>
    </section>

    <section className="grid gap-3 sm:grid-cols-3">
      <Panel bodyClassName="p-4"><Stat label={ru?"Готовые playbooks":"Ready playbooks"} value={STRATEGY_PLAYBOOKS.length}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Минимальный risk ceiling":"Tightest risk ceiling"} value="0.50%"/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Live signal calls":"Live signal calls"} value="0" sub={ru?"Намеренно":"By design"}/></Panel>
    </section>

    <section className="grid gap-3 xl:grid-cols-3">
      {STRATEGY_PLAYBOOKS.map((playbook) => <Panel key={playbook.id} title={playbook.name} subtitle={playbook.description} action={<Tag tone="neutral">{playbook.regime}</Tag>}>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Min R:R" value={`1:${playbook.minRiskReward.toFixed(1)}`}/>
          <Stat label={ru?"Max риск":"Max risk"} value={`${playbook.maxRiskPct.toFixed(2)}%`}/>
          <Stat label={ru?"Max плечо":"Max leverage"} value={`${playbook.maxLeverage}x`}/>
        </div>
        <div className="mt-5 space-y-4">
          <Checklist icon={<ShieldCheck className="size-4"/>} title={ru?"Обязательные evidence":"Required evidence"} rows={playbook.requiredEvidence}/>
          <Checklist icon={<Workflow className="size-4"/>} title={ru?"Перед входом":"Before entry"} rows={playbook.entryChecklist}/>
          <Checklist icon={<Crosshair className="size-4"/>} title="Invalidation" rows={playbook.invalidationChecklist}/>
        </div>
      </Panel>)}
    </section>

    <Panel title={ru?"Как playbook входит в торговый цикл":"How a playbook enters the trading loop"} subtitle={ru?"Следующий слой — Terminal и Risk Gate будут проверять выбранный playbook автоматически.":"Next layer: Terminal and Risk Gate will validate the selected playbook automatically."}>
      <div className="grid gap-2 md:grid-cols-5">
        {["Choose playbook","Observe market","Check evidence","Risk Gate","Paper decision"].map((item,index)=><div key={item} className="rounded-xl border border-white/[.07] bg-black/15 p-3"><div className="num text-[9px] text-muted-foreground">0{index+1}</div><div className="mt-2 text-xs font-semibold">{item}</div></div>)}
      </div>
      <div className="mt-4 flex justify-end"><Link to="/risk" className="inline-flex items-center gap-2 text-xs font-semibold text-primary">{ru?"Открыть Risk Gate":"Open Risk Gate"}<ArrowRight className="size-3.5"/></Link></div>
    </Panel>
  </div>;
}

function Checklist({icon,title,rows}:{icon:React.ReactNode;title:string;rows:string[]}) {
  return <div><div className="flex items-center gap-2 text-xs font-semibold">{icon}{title}</div><div className="mt-2 space-y-1.5">{rows.map((row)=><div key={row} className="flex gap-2 text-[11px] leading-5 text-muted-foreground"><BookOpenCheck className="mt-0.5 size-3.5 shrink-0 text-primary"/><span>{row}</span></div>)}</div></div>;
}
