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

const label = (state: EvidenceSourceState, ru: boolean) => {
  if (state === "ACTIVE_PUBLIC") return ru ? "Подключено" : "Connected";
  if (["KEY_OPTIONAL", "GATEWAY_READY", "OPT_IN_READY", "ADAPTER_READY"].includes(state)) return ru ? "Готово к подключению" : "Ready to connect";
  if (state === "CONTRACT_REQUIRED") return ru ? "Нужен коммерческий доступ" : "Commercial access required";
  if (state === "INFRA_REQUIRED") return ru ? "Нужна инфраструктура" : "Infrastructure required";
  return ru ? "Планируется" : "Planned";
};
const costLabel = (value: string, ru: boolean) =>
  value === "FREE" ? (ru ? "Бесплатно" : "Free") : value === "QUOTE" ? (ru ? "По запросу" : "Quote") : value;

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
      title: ru ? "Рыночные источники" : "Market sources",
      detail: ru ? "Сделки · стаканы · контекст" : "Trades · books · context",
    },
    { icon: Database, title: ru ? "История рынка" : "Market history", detail: ru ? "Сырые данные хранятся отдельно" : "Raw data stays separate" },
    {
      icon: Cpu,
      title: ru ? "Движок решений" : "Decision engine",
      detail: ru ? "Сигналы · безопасность · допуск" : "Signals · safety · admission",
    },
    {
      icon: ShieldCheck,
      title: ru ? "Личный workspace" : "Private workspace",
      detail: ru ? "Аккаунт · решения · актуальное состояние" : "Identity · decisions · latest state",
    },
  ];

  return (
    <div className="space-y-3">
      <Panel
        title={ru ? "Как VETO обрабатывает данные" : "How VETO handles data"}
        subtitle={
          ru
            ? "Рыночный поток отделён от личного workspace, чтобы интерфейс оставался быстрым, а решения — проверяемыми"
            : "Market streams stay separate from the private workspace so the product remains fast and decisions remain auditable"
        }
        action={<Tag tone="info">{ru ? "Без подмены данных" : "No fabricated fallback"}</Tag>}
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
            ? "Если слой глубокой истории временно недоступен, VETO продолжает только те расчёты, которые можно подтвердить текущими источниками. Недостающие данные не подменяются."
            : "If deep history is temporarily unavailable, VETO continues only calculations supported by current sources. Missing data is never fabricated."}
        </p>
      </Panel>

      <section className="grid gap-3 sm:grid-cols-3">
        <Panel bodyClassName="p-4">
          <Stat label={ru ? "Подключённые источники" : "Connected sources"} value={active} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat label={ru ? "Готово к подключению" : "Ready to connect"} value={ready} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat label={ru ? "Требуют коммерческого доступа" : "Commercial access required"} value={commercial} />
        </Panel>
      </section>

      <Panel
        title={ru ? "Источники evidence" : "Evidence sources"}
        subtitle={
          ru
            ? "Какие источники подключены сейчас и какие можно добавить позже"
            : "Which sources are connected now and which can be added later"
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
                    <Tag tone={tone(source.state)}>{label(source.state, ru)}</Tag>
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
                      {costLabel(source.costBand, ru)}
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
