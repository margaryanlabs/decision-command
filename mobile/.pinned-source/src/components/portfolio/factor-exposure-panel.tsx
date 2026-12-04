import { GitBranch, ShieldAlert } from "lucide-react";
import { Meter, Panel, Tag } from "@/components/shared/primitives";
import { buildFactorExposureMap } from "@/domain/factor-exposure";
import type { UnifiedPosition } from "@/domain/unified-account";
import { fmtSigned, fmtUsd } from "@/lib/format";

export function FactorExposurePanel({
  positions,
  ru,
}: {
  positions: UnifiedPosition[];
  ru: boolean;
}) {
  const map = buildFactorExposureMap(positions);
  return (
    <Panel
      title={ru ? "Скрытая факторная экспозиция" : "Hidden factor exposure"}
      subtitle={
        ru
          ? "Одинаковая риск-гипотеза может скрываться за разными активами"
          : "Different assets can express the same underlying risk hypothesis"
      }
      action={<Tag tone="warn">POLICY PROXY · LIMITED</Tag>}
    >
      {!positions.length ? (
        <div className="rounded-xl border border-hairline bg-black/15 p-5 text-xs text-muted-foreground">
          {ru
            ? "Подключите read-only позиции: VETO не будет придумывать факторную карту без портфеля."
            : "Connect read-only positions; VETO will not invent a factor map without a portfolio."}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-4">
          {map.factors.map((factor) => (
            <div key={factor.id} className="rounded-xl border border-white/[.075] bg-black/20 p-4">
              <div className="flex items-start justify-between gap-2">
                <GitBranch className="size-4 text-primary" />
                <Tag
                  tone={
                    factor.direction === "LONG"
                      ? "pos"
                      : factor.direction === "SHORT"
                        ? "neg"
                        : "neutral"
                  }
                >
                  {factor.direction}
                </Tag>
              </div>
              <div className="mt-3 text-xs font-semibold">{factor.label}</div>
              <div className="num mt-2 text-xl font-semibold">
                {factor.direction === "NON_DIRECTIONAL"
                  ? fmtUsd(factor.grossContributionUsd, 0)
                  : fmtSigned(factor.signedExposureUsd)}
              </div>
              <div className="mt-1 text-[9px] text-muted-foreground">
                {factor.shareOfPortfolioGrossPct.toFixed(1)}% {ru ? "от gross" : "of gross"}
              </div>
              <Meter
                value={Math.min(100, factor.shareOfPortfolioGrossPct)}
                tone={factor.shareOfPortfolioGrossPct >= 70 ? "warn" : "info"}
                className="mt-3"
              />
              <div className="mt-3 truncate text-[9px] uppercase tracking-[.1em] text-foreground/50">
                {factor.drivers.join(" · ") || "—"}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 flex gap-2 border-t border-hairline pt-3 text-[9px] leading-4 text-muted-foreground">
        <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-warn" />
        <span>
          {ru
            ? "Это статические policy-loadings для поиска дублированной гипотезы, а не причинная модель или прогноз."
            : map.disclosure}
        </span>
      </div>
    </Panel>
  );
}
