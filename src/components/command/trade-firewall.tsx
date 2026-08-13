import {
  CircleSlash2,
  GitCompareArrows,
  RefreshCw,
  Scale,
  ShieldCheck,
  ShieldQuestion,
} from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import type {
  TradeAdmissionSnapshot,
  TradeAdmissionStatus,
} from "@/data/intelligence/use-trade-admission";
import type { DecisionFirewallResult, DecisionFirewallState } from "@/domain/decision-firewall";

const STATE_TONE: Record<DecisionFirewallState, "pos" | "warn" | "info" | "neg"> = {
  ALLOW: "pos",
  WAIT: "warn",
  MODIFY: "info",
  VETO: "neg",
};

const STATE_CLASS: Record<DecisionFirewallState, string> = {
  ALLOW: "text-pos",
  WAIT: "text-warn",
  MODIFY: "text-info",
  VETO: "text-neg",
};

const formatBps = (value: number | null | undefined) =>
  value == null ? "UNOBSERVED" : `${value >= 0 ? "+" : ""}${value.toFixed(2)} bps`;

const humanize = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

export function TradeFirewall({
  firewall,
  admission,
  admissionStatus,
  admissionTrusted,
  ru,
  onApplySize,
  onApplyLeverage,
}: {
  firewall: DecisionFirewallResult;
  admission: TradeAdmissionSnapshot | undefined;
  admissionStatus: TradeAdmissionStatus;
  admissionTrusted: boolean;
  ru: boolean;
  onApplySize: (sizeUsd: number) => void;
  onApplyLeverage: (leverage: number) => void;
}) {
  const factors = admission
    ? Object.entries(admission.factors).sort(
        ([, left], [, right]) => Math.abs(right) - Math.abs(left),
      )
    : [];
  const freshness = admission
    ? `${Math.max(0, Math.round((Date.now() - new Date(admission.event_ts).getTime()) / 1_000))}s ago`
    : "NO OBSERVATION";
  const canApplySize =
    firewall.state === "MODIFY" &&
    firewall.recommendedSizeUsd > 0 &&
    Number.isFinite(firewall.recommendedSizeUsd);

  return (
    <Panel
      title={ru ? "Решение до сделки" : "Pre-trade decision firewall"}
      subtitle={
        ru ? "Разрешение капитала, не торговый сигнал" : "Capital permission, not a trading signal"
      }
      action={<Tag tone={STATE_TONE[firewall.state]}>{firewall.state}</Tag>}
      className="overflow-hidden"
    >
      <div className="relative overflow-hidden rounded-2xl border border-white/[.07] bg-[#070809] p-4">
        <div className="absolute -right-20 -top-28 size-64 rounded-full border border-primary/10" />
        <div className="relative">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="label-xs">TRADE PERMISSION</div>
              <div
                className={`mt-2 text-4xl font-semibold tracking-[-.055em] ${STATE_CLASS[firewall.state]}`}
              >
                {firewall.state}
              </div>
            </div>
            <div className="text-right">
              <div className="label-xs">EVIDENCE WINDOW</div>
              <div className="num mt-2 text-xs font-semibold">{freshness}</div>
              <div className="mt-1 text-[9px] text-muted-foreground">
                {admission?.model_version ?? admissionStatus}
              </div>
            </div>
          </div>
          <p className="mt-4 text-xs leading-5 text-foreground/75">{firewall.summary}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Admission" value={admission ? `${admission.score.toFixed(1)}/100` : "—"} />
        <Stat label="Confidence" value={admission ? admission.confidence.toFixed(2) : "—"} />
        <Stat label="Tactical edge after cost" value={formatBps(admission?.net_edge_bps)} />
        <Stat
          label="Gross tactical hurdle"
          value={admission ? `${admission.required_edge_bps.toFixed(2)} bps` : "—"}
        />
      </div>

      <div className="mt-4 rounded-xl border border-hairline bg-[#09090b] p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="label-xs">INDEPENDENT EVIDENCE COVERAGE</span>
          <span className="num text-xs font-semibold">
            {admission ? `${admission.evidence_coverage.toFixed(0)}%` : "—"}
          </span>
        </div>
        <Meter
          value={admission?.evidence_coverage ?? 0}
          tone={(admission?.evidence_coverage ?? 0) >= 80 ? "pos" : "warn"}
          className="mt-3"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <Tag tone={admissionTrusted ? "pos" : "warn"}>
            {admissionTrusted ? "FRESH" : admissionStatus}
          </Tag>
          <Tag tone={admission?.candidate_action.startsWith("ENTER") ? "info" : "warn"}>
            CANDIDATE {admission?.candidate_action ?? "UNAVAILABLE"}
          </Tag>
          <Tag tone="neutral">PUBLIC ACTION {admission?.action ?? "WAIT"}</Tag>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-center gap-2">
          <GitCompareArrows className="size-4 text-primary" />
          <h3 className="text-xs font-semibold">
            {ru ? "Контрфактические варианты" : "Counterfactual alternatives"}
          </h3>
        </div>
        <div className="mt-3 space-y-2">
          {firewall.alternatives.map((alternative) => (
            <div
              key={alternative.key}
              className="rounded-xl border border-hairline bg-[#09090b] p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold">{alternative.title}</span>
                <Tag tone={STATE_TONE[alternative.state]}>{alternative.state}</Tag>
              </div>
              <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
                {alternative.detail}
              </p>
              <div className="num mt-2 text-[10px] text-foreground/70">{alternative.metric}</div>
            </div>
          ))}
        </div>
      </div>

      {firewall.state === "MODIFY" && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={!canApplySize}
            onClick={() => onApplySize(firewall.recommendedSizeUsd)}
            className="rounded-xl border border-info/25 bg-info/[.06] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-[.08em] text-info disabled:cursor-not-allowed disabled:opacity-40"
          >
            Apply safe size
          </button>
          <button
            type="button"
            onClick={() => onApplyLeverage(firewall.recommendedLeverage)}
            className="rounded-xl border border-info/25 bg-info/[.06] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-[.08em] text-info"
          >
            Apply leverage cap
          </button>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-neg/15 bg-neg/[.025] p-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <ShieldQuestion className="size-4 text-neg" />
          {ru ? "Почему я могу ошибаться?" : "Why might I be wrong?"}
        </div>
        <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
          {firewall.strongestCounterargument}
        </p>
      </div>

      <div className="mt-4 rounded-xl border border-hairline p-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <RefreshCw className="size-4 text-warn" />
          {ru ? "Сделка станет допустимой, если…" : "This trade becomes acceptable if…"}
        </div>
        <div className="mt-2 space-y-2">
          {(firewall.acceptWhen.length
            ? firewall.acceptWhen
            : ["The next evidence window confirms the current state without adding a new governor."]
          ).map((condition, index) => (
            <div
              key={`${condition}-${index}`}
              className="flex gap-2 text-[10px] leading-4 text-muted-foreground"
            >
              <span className="num text-primary">{String(index + 1).padStart(2, "0")}</span>
              <span>{condition}</span>
            </div>
          ))}
        </div>
      </div>

      {factors.length > 0 && (
        <div className="mt-4 rounded-xl border border-hairline bg-[#09090b] p-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Scale className="size-4 text-info" />
            Model contribution map
          </div>
          <div className="mt-3 space-y-2.5">
            {factors.slice(0, 7).map(([name, value]) => {
              const penalty = name.endsWith("penalty");
              const favorable = penalty ? value <= 10 : value >= 0;
              return (
                <div key={name}>
                  <div className="flex items-center justify-between gap-3 text-[10px]">
                    <span className="text-muted-foreground">{humanize(name)}</span>
                    <span className={favorable ? "num text-pos" : "num text-neg"}>
                      {value >= 0 ? "+" : ""}
                      {value.toFixed(1)}
                    </span>
                  </div>
                  <Meter
                    value={Math.abs(value)}
                    tone={favorable ? "pos" : "neg"}
                    className="mt-1.5"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-4 flex items-start gap-2 border-t border-hairline pt-3 text-[9px] leading-4 text-muted-foreground">
        {firewall.canPaperExecute ? (
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-pos" />
        ) : (
          <CircleSlash2 className="mt-0.5 size-3.5 shrink-0 text-warn" />
        )}
        <span>
          {ru
            ? "ALLOW разрешает только paper execution. Live execution остаётся выключенным до доказанного edge, governance review и отдельного execution control plane."
            : "ALLOW permits paper execution only. Live execution stays disabled until edge proof, governance review and a separate execution control plane."}
        </span>
      </div>
    </Panel>
  );
}
