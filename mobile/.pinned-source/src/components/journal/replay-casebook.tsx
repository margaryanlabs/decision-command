import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  BookmarkCheck,
  BrainCircuit,
  Check,
  GitCompareArrows,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { DecisionReplay } from "@/components/command/decision-replay";
import { ReplayCaseCompare } from "@/components/journal/replay-case-compare";
import { ReplayCasebookPatterns } from "@/components/journal/replay-casebook-patterns";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { EmptyState, Panel, Tag } from "@/components/shared/primitives";
import { useReplayCasebook } from "@/data/intelligence/use-replay-casebook";
import { useI18n } from "@/lib/i18n";

function bps(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)} bps`;
}

function decisionLabel(value: string) {
  return value.replaceAll("_", " ");
}

function decisionTone(value: string): "pos" | "neg" | "warn" | "info" | "neutral" {
  if (value.startsWith("ENTER")) return "pos";
  if (value === "VETO") return "neg";
  if (value === "WAIT") return "warn";
  return "info";
}

export function ReplayCasebook() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const casebook = useReplayCasebook();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const selected = useMemo(
    () => casebook.cases.find((item) => item.replayCaseId === selectedId) ?? null,
    [casebook.cases, selectedId],
  );

  const compareCases = useMemo(
    () =>
      compareIds
        .map((id) => casebook.cases.find((item) => item.replayCaseId === id) ?? null)
        .filter((item): item is (typeof casebook.cases)[number] => item !== null),
    [casebook.cases, compareIds],
  );

  const toggleCompare = (id: string) => {
    setCompareIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 2) return [current[1]!, id];
      return [...current, id];
    });
  };

  const remove = async (id: string) => {
    setRemovingId(id);
    try {
      await casebook.remove(id);
      if (selectedId === id) setSelectedId(null);
      setCompareIds((current) => current.filter((item) => item !== id));
    } finally {
      setRemovingId(null);
    }
  };

  if (!casebook.authenticated) {
    return (
      <div className="veto-casebook-workspace space-y-4">
        <section className="veto-casebook-hero rounded-2xl border border-hairline bg-[#0a0a0c] p-5">
          <div className="veto-kicker">VETO / DECISION CASEBOOK</div>
          <h1 className="mt-2 text-2xl font-semibold">
            {ru ? "Сохранённая память решений." : "Saved decision memory."}
          </h1>
        </section>
        <EmptyState
          title={ru ? "Войдите, чтобы использовать Casebook" : "Sign in to use Casebook"}
          hint={
            ru
              ? "Casebook хранит только ваши сохранённые Decision Replay snapshots и не влияет на trading authority."
              : "Casebook stores only your saved Decision Replay snapshots and never affects trading authority."
          }
        />
        <div className="flex justify-center">
          <Link
            to="/auth"
            className="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground"
          >
            {ru ? "Войти" : "Sign in"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="veto-casebook-workspace space-y-4">
      <section className="veto-casebook-hero relative overflow-hidden rounded-2xl border border-hairline bg-[#0a0a0c] p-5">
        <div className="absolute -right-20 -top-28 size-72 rounded-full border border-primary/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="veto-kicker">VETO / DECISION CASEBOOK</div>
            <h1 className="mt-2 text-2xl font-semibold">
              {ru ? "Сохраняй решения, а не только сделки." : "Save decisions, not only trades."}
            </h1>
            <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">
              {ru
                ? "Casebook хранит выбранные before/after evidence snapshots из Decision Replay. Это пользовательская evidence-memory: она не меняет модели, admission, risk gates или execution."
                : "Casebook stores selected before/after evidence snapshots from Decision Replay. It is user evidence-memory only: it cannot change models, admission, risk gates or execution."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {compareIds.length ? (
              <Tag tone={compareIds.length === 2 ? "pos" : "warn"}>
                {compareIds.length}/2 COMPARE
              </Tag>
            ) : null}
            <Tag tone="info">{casebook.cases.length} CASES</Tag>
            <button
              type="button"
              onClick={() => void casebook.refresh()}
              className="grid size-9 place-items-center rounded-xl border border-hairline hover:bg-surface-2"
              aria-label={ru ? "Обновить Casebook" : "Refresh Casebook"}
            >
              <RefreshCw
                className={`size-3.5 ${casebook.status === "LOADING" ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>
      </section>

      {casebook.error ? (
        <Panel>
          <div className="text-xs text-neg">
            {ru ? "Casebook временно недоступен: " : "Casebook is temporarily unavailable: "}
            {casebook.error}
          </div>
        </Panel>
      ) : null}

      {!casebook.cases.length && casebook.status !== "LOADING" ? (
        <EmptyState
          title={ru ? "Пока нет сохранённых Replay" : "No saved Replays yet"}
          hint={
            ru
              ? "Откройте Live Decision Theatre на Decision экране, выберите событие и нажмите «Сохранить Case»."
              : "Open Live Decision Theatre on the Decision screen, select an event, then choose “Save Case”."
          }
        />
      ) : null}

      {casebook.cases.length ? <ReplayCasebookPatterns cases={casebook.cases} /> : null}

      {casebook.cases.length ? (
        <section className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {casebook.cases.map((item) => (
            <article
              key={item.replayCaseId}
              className={`group cursor-pointer rounded-2xl border p-4 transition ${selectedId === item.replayCaseId ? "border-primary/25 bg-primary/[.035]" : "border-hairline bg-[#09090b] hover:border-white/[.12]"}`}
              onClick={() =>
                setSelectedId((current) =>
                  current === item.replayCaseId ? null : item.replayCaseId,
                )
              }
            >
              <div className="flex items-start justify-between gap-3">
                <AssetIdentity symbol={item.symbol} size={32} />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleCompare(item.replayCaseId);
                    }}
                    className={`grid size-8 place-items-center rounded-lg border transition ${compareIds.includes(item.replayCaseId) ? "border-pos/25 bg-pos/[.055] text-pos" : "border-hairline text-muted-foreground hover:text-primary"}`}
                    aria-label={ru ? "Добавить в сравнение" : "Add to comparison"}
                    title={ru ? "Сравнить" : "Compare"}
                  >
                    {compareIds.includes(item.replayCaseId) ? (
                      <Check className="size-3.5" />
                    ) : (
                      <GitCompareArrows className="size-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      void remove(item.replayCaseId);
                    }}
                    disabled={removingId === item.replayCaseId}
                    className="grid size-8 place-items-center rounded-lg border border-hairline text-muted-foreground opacity-70 transition hover:text-neg group-hover:opacity-100"
                    aria-label={ru ? "Удалить Case" : "Delete Case"}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3">
                <h2 className="line-clamp-2 text-sm font-semibold">{item.eventTitle}</h2>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {new Date(item.eventAt).toLocaleString()} ·{" "}
                  {new Date(item.createdAt).toLocaleDateString()}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <Tag tone={decisionTone(item.after.decision.state)}>
                  {decisionLabel(item.after.decision.state)}
                </Tag>
                {item.changedLayers.slice(0, 4).map((layer) => (
                  <Tag key={layer} tone="info">
                    {layer.toUpperCase()}
                  </Tag>
                ))}
                {item.changedLayers.length > 4 ? (
                  <Tag tone="neutral">+{item.changedLayers.length - 4}</Tag>
                ) : null}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-[10px]">
                <div className="rounded-xl border border-hairline bg-black/20 p-2.5">
                  <div className="label-xs">EDGE</div>
                  <div className="mt-1 font-mono font-semibold">
                    {bps(item.after.edge.netEdgeBps)}
                  </div>
                </div>
                <div className="rounded-xl border border-hairline bg-black/20 p-2.5">
                  <div className="label-xs">RISK</div>
                  <div className="mt-1 font-mono font-semibold">
                    {item.after.risk.safetyScore == null
                      ? "—"
                      : `${Math.round(item.after.risk.safetyScore)}/100`}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>
      ) : null}

      {compareCases.length === 2 ? (
        <ReplayCaseCompare
          left={compareCases[0]!}
          right={compareCases[1]!}
          onClose={() => setCompareIds([])}
        />
      ) : compareIds.length === 1 ? (
        <Panel>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <GitCompareArrows className="size-4 text-primary" />
            <span>
              {ru ? "Выберите ещё один Case для сравнения." : "Select one more Case to compare."}
            </span>
          </div>
        </Panel>
      ) : null}

      {selected ? (
        <DecisionReplay
          title={selected.eventTitle}
          at={Date.parse(selected.eventAt)}
          before={selected.before}
          after={selected.after}
          onClose={() => setSelectedId(null)}
          allowSave={false}
        />
      ) : null}

      <Panel
        title={ru ? "Casebook ≠ Journal" : "Casebook ≠ Journal"}
        action={
          <div className="flex gap-2">
            <BookmarkCheck className="size-4 text-info" />
            <BrainCircuit className="size-4 text-primary" />
          </div>
        }
      >
        <p className="text-xs leading-5 text-muted-foreground">
          {ru
            ? "Journal доказывает исполнение и P&L из подключённых accounts. Casebook сохраняет decision/evidence snapshots для разборов и обучения. Эти контуры намеренно разделены."
            : "Journal proves execution and P&L from connected accounts. Casebook stores decision/evidence snapshots for review and learning. These evidence domains intentionally remain separate."}
        </p>
      </Panel>
    </div>
  );
}
