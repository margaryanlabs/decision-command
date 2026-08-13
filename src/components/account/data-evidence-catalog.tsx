import {
  Activity,
  ArrowRight,
  Cpu,
  Database,
  RadioTower,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { EVIDENCE_SOURCES, type EvidenceSourceState } from "@/data/intelligence/source-registry";

const tone = (state: EvidenceSourceState): "pos" | "info" | "warn" | "neutral" =>
  state === "ACTIVE_PUBLIC"
    ? "pos"
    : state === "KEY_OPTIONAL" ||
        state === "GATEWAY_READY" ||
        state === "OPT_IN_READY" ||
        state === "ADAPTER_READY"
      ? "info"
      : state === "CONTRACT_REQUIRED" || state === "INFRA_REQUIRED"
        ? "warn"
        : "neutral";

const label = (state: EvidenceSourceState) => state.replaceAll("_", " ");

export function DataEvidenceCatalog({ ru }: { ru: boolean }) {
  const active = EVIDENCE_SOURCES.filter((source) => source.state === "ACTIVE_PUBLIC").length;
  const ready = EVIDENCE_SOURCES.filter((source) =>
    ["KEY_OPTIONAL", "GATEWAY_READY", "OPT_IN_READY", "ADAPTER_READY"].includes(source.state),
  ).length;
  const commercial = EVIDENCE_SOURCES.filter(
    (source) => source.state === "CONTRACT_REQUIRED",
  ).length;
  const stages: Array<{ icon: LucideIcon; title: string; detail: string }> = [
    {
      icon: RadioTower,
      title: ru ? "Прямые feeds" : "Direct feeds",
      detail: ru ? "Сделки · стаканы · контекст" : "Trades · books · context",
    },
    { icon: Database, title: "ClickHouse", detail: "Raw history + TTL" },
    {
      icon: Cpu,
      title: "VETO Engine",
      detail: ru ? "Features · safety · admission" : "Features · safety · admission",
    },
    {
      icon: ShieldCheck,
      title: "Supabase",
      detail: ru ? "Identity · decisions · latest" : "Identity · decisions · latest",
    },
  ];

  return (
    <div className="space-y-3">
      <Panel
        title={ru ? "Граница data plane" : "Data-plane boundary"}
        subtitle={
          ru
            ? "Потоковые данные больше не должны раздувать операционную базу продукта"
            : "Streaming market data must not inflate the product's operational database"
        }
        action={<Tag tone="info">FAIL-CLOSED</Tag>}
      >
        <div className="grid gap-2 lg:grid-cols-4">
          {stages.map(({ icon: Icon, title, detail }, index) => (
            <div
              key={title}
              className="relative rounded-xl border border-white/[.075] bg-black/20 p-4"
            >
              <Icon className="size-4 text-primary" />
              <div className="mt-3 text-xs font-semibold">{title}</div>
              <div className="mt-1 text-[10px] leading-4 text-muted-foreground">{detail}</div>
              {index < 3 ? (
                <ArrowRight className="absolute -right-3 top-1/2 hidden size-3 -translate-y-1/2 text-foreground/30 lg:block" />
              ) : null}
            </div>
          ))}
        </div>
        <p className="mt-4 text-[10px] leading-5 text-muted-foreground">
          {ru
            ? "Если raw-store не настроен, worker продолжает расчёт в памяти и публикует только компактные проекции. Он не возвращается к записи каждого тика в Supabase."
            : "If the raw store is not configured, the worker continues in-memory computation and publishes compact projections only. It does not fall back to writing every tick into Supabase."}
        </p>
      </Panel>

      <section className="grid gap-3 sm:grid-cols-3">
        <Panel bodyClassName="p-4">
          <Stat label={ru ? "Активные public feeds" : "Active public feeds"} value={active} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat label={ru ? "Готово к ключу/шлюзу" : "Ready for key/gateway"} value={ready} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat label={ru ? "Коммерческие решения" : "Commercial candidates"} value={commercial} />
        </Panel>
      </section>

      <Panel
        title={ru ? "Реестр доказательств" : "Evidence-source registry"}
        subtitle={
          ru
            ? "Что реально подключено, что уже написано и что нельзя выдавать за live"
            : "What is active, what is code-ready and what must never be presented as live"
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-xs">
            <thead>
              <tr className="border-b border-hairline text-left">
                {[
                  ru ? "Источник" : "Source",
                  ru ? "Слой" : "Layer",
                  ru ? "Роль" : "Role",
                  ru ? "Состояние" : "State",
                  ru ? "Частота" : "Cadence",
                  ru ? "Цена" : "Cost",
                  ru ? "Условие" : "Gate",
                ].map((head) => (
                  <th key={head} className="label-xs px-4 py-3 font-normal">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {EVIDENCE_SOURCES.map((source) => (
                <tr key={source.id} className="border-b border-hairline/70 align-top last:border-0">
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2 font-semibold">
                      <Activity className="size-3.5 text-primary" />
                      {source.name}
                    </div>
                    <div className="mt-1 max-w-64 text-[9px] leading-4 text-muted-foreground">
                      {source.truth}
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <Tag tone="neutral">{source.family}</Tag>
                  </td>
                  <td className="max-w-64 px-4 py-4 text-muted-foreground">{source.role}</td>
                  <td className="px-4 py-4">
                    <Tag tone={tone(source.state)}>{label(source.state)}</Tag>
                  </td>
                  <td className="num px-4 py-4 text-muted-foreground">{source.cadence}</td>
                  <td className="px-4 py-4">
                    <Tag
                      tone={
                        source.costBand === "FREE"
                          ? "pos"
                          : source.costBand === "QUOTE"
                            ? "warn"
                            : "info"
                      }
                    >
                      {source.costBand}
                    </Tag>
                  </td>
                  <td className="max-w-56 px-4 py-4 text-muted-foreground">{source.gate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
