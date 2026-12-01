import { FileCheck2, ShieldAlert } from "lucide-react";
import { Meter, Panel, Tag } from "@/components/shared/primitives";
import type { ThesisClauseStatus, ThesisContract } from "@/domain/thesis-contract";

const toneForState = (state: ThesisContract["state"]): "pos" | "warn" | "neg" | "neutral" =>
  state === "INTACT"
    ? "pos"
    : state === "DEGRADED"
      ? "warn"
      : state === "BROKEN"
        ? "neg"
        : "neutral";

const toneForClause = (status: ThesisClauseStatus): "pos" | "warn" | "neg" | "neutral" =>
  status === "PASS"
    ? "pos"
    : status === "AT_RISK"
      ? "warn"
      : status === "BROKEN"
        ? "neg"
        : "neutral";
const stateLabel=(state:ThesisContract["state"],ru:boolean)=>state==="INTACT"?(ru?"Тезис держится":"Thesis intact"):state==="DEGRADED"?(ru?"Тезис ослаблен":"Thesis weakening"):state==="BROKEN"?(ru?"Тезис сломан":"Thesis broken"):(ru?"Сначала задайте тезис":"Define thesis");
const clauseLabel=(status:ThesisClauseStatus,ru:boolean)=>status==="PASS"?(ru?"Подтверждено":"Confirmed"):status==="AT_RISK"?(ru?"Под риском":"At risk"):status==="BROKEN"?(ru?"Нарушено":"Broken"):(ru?"Ожидаем данные":"Waiting");


export function ThesisContractPanel({
  contract,
  thesis,
  invalidation,
  ru,
  onThesisChange,
  onInvalidationChange,
}: {
  contract: ThesisContract;
  thesis: string;
  invalidation: string;
  ru: boolean;
  onThesisChange: (value: string) => void;
  onInvalidationChange: (value: string) => void;
}) {
  const defined = contract.state !== "NOT_DEFINED";
  return (
    <Panel
      title={ru ? "Контракт торгового тезиса" : "Thesis contract"}
      subtitle={
        ru
          ? "Причина входа фиксируется до результата и не может меняться задним числом"
          : "The reason for entry is frozen before the outcome and cannot be rewritten afterward"
      }
      action={<Tag tone={toneForState(contract.state)}>{stateLabel(contract.state,ru)}</Tag>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className="label-xs">
            {ru ? "ПОЧЕМУ ЭТА СДЕЛКА ИМЕЕТ EDGE" : "WHY THIS TRADE HAS EDGE"}
          </span>
          <textarea
            value={thesis}
            onChange={(event) => onThesisChange(event.target.value)}
            placeholder={ru ? "Сформулируйте проверяемую причину риска…" : "State a falsifiable reason for taking risk…"}
            className="mt-2 min-h-24 w-full resize-y rounded-xl border border-white/[.09] bg-black p-3 text-xs leading-5 outline-none transition focus:border-primary/40"
          />
        </label>
        <label>
          <span className="label-xs">
            {ru ? "ЧТО ДОКАЖЕТ, ЧТО ТЕЗИС НЕВЕРЕН" : "WHAT PROVES THE THESIS WRONG"}
          </span>
          <textarea
            value={invalidation}
            onChange={(event) => onInvalidationChange(event.target.value)}
            placeholder={ru ? "Опишите условие и ценовую границу отмены тезиса…" : "Define the condition and price boundary that invalidates it…"}
            className="mt-2 min-h-24 w-full resize-y rounded-xl border border-white/[.09] bg-black p-3 text-xs leading-5 outline-none transition focus:border-primary/40"
          />
        </label>
      </div>

      <div className="mt-4 rounded-xl border border-white/[.085] bg-black p-3">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="label-xs">{ru ? "ДЕГРАДАЦИЯ ТЕЗИСА" : "THESIS DEGRADATION"}</div>
            <div className="num mt-2 text-3xl font-semibold">
              {defined ? `${contract.degradationPct}%` : "—"}
            </div>
          </div>
          <div className="text-right text-[10px] leading-4 text-muted-foreground">
            {ru ? "Наблюдаемое покрытие" : "Observed coverage"}
            <div className="num mt-1 text-sm font-semibold text-foreground">
              {contract.observedCoveragePct}%
            </div>
          </div>
        </div>
        {defined ? (
          <Meter
            value={contract.degradationPct}
            tone={
              contract.degradationPct >= 50 ? "neg" : contract.degradationPct > 0 ? "warn" : "pos"
            }
            className="mt-3"
          />
        ) : (
          <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
            {ru
              ? "Сначала зафиксируйте thesis и invalidation. VETO не называет отсутствующую гипотезу сломанной."
              : "Define thesis and invalidation first. VETO does not label a hypothesis that never existed as broken."}
          </p>
        )}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {contract.clauses.map((item) => (
          <div key={item.id} className="rounded-xl border border-white/[.08] bg-black p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">{item.label}</span>
              <Tag tone={toneForClause(item.status)}>{clauseLabel(item.status,ru)}</Tag>
            </div>
            <div className="mt-2 text-[10px] leading-4 text-muted-foreground">{item.observed}</div>
            {item.status !== "PASS" ? (
              <div className="mt-2 flex gap-2 border-t border-white/[.07] pt-2 text-[10px] leading-4 text-foreground/70">
                <ShieldAlert className="mt-0.5 size-3 shrink-0 text-primary" />
                {item.required}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-4 flex gap-2 border-t border-white/[.08] pt-3 text-[10px] leading-4 text-muted-foreground">
        <FileCheck2 className="mt-0.5 size-3.5 shrink-0 text-foreground" />
        <span>
          {ru
            ? "Это детерминированный контракт наблюдаемых условий, а не LLM-интерпретация и не прогноз доходности."
            : "This is a deterministic contract over observed conditions, not an LLM interpretation or return forecast."}
        </span>
      </div>
    </Panel>
  );
}
