import { BrainCircuit, Layers3, Repeat2, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import type { ReplayCase } from "@/data/intelligence/use-replay-casebook";
import { useI18n } from "@/lib/i18n";

function topEntries(map: Map<string, number>, limit: number) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit);
}

function pct(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

function decisionTone(value: string): "pos" | "neg" | "warn" | "info" | "neutral" {
  if (value.startsWith("ENTER")) return "pos";
  if (value === "VETO") return "neg";
  if (value === "WAIT") return "warn";
  return "info";
}

export function ReplayCasebookPatterns({ cases }: { cases: ReplayCase[] }) {
  const { locale } = useI18n();
  const ru = locale === "ru";

  const decisionCounts = new Map<string, number>();
  const layerCounts = new Map<string, number>();
  const symbolCounts = new Map<string, number>();
  const safetyCounts = new Map<string, number>();
  const signatureCounts = new Map<string, number>();

  for (const item of cases) {
    const decision = item.after.decision.state;
    decisionCounts.set(decision, (decisionCounts.get(decision) ?? 0) + 1);
    symbolCounts.set(item.symbol, (symbolCounts.get(item.symbol) ?? 0) + 1);
    const verdict = item.after.risk.safetyVerdict ?? "UNOBSERVED";
    safetyCounts.set(verdict, (safetyCounts.get(verdict) ?? 0) + 1);

    const uniqueLayers = [...new Set(item.changedLayers)].sort();
    for (const layer of uniqueLayers) {
      layerCounts.set(layer, (layerCounts.get(layer) ?? 0) + 1);
    }
    if (uniqueLayers.length) {
      const signature = uniqueLayers.join(" + ");
      signatureCounts.set(signature, (signatureCounts.get(signature) ?? 0) + 1);
    }
  }

  const topDecision = topEntries(decisionCounts, 1)[0] ?? null;
  const topLayer = topEntries(layerCounts, 1)[0] ?? null;
  const topSymbol = topEntries(symbolCounts, 1)[0] ?? null;
  const topSafety = topEntries(safetyCounts, 1)[0] ?? null;
  const repeatedSignature = topEntries(signatureCounts, 1)[0] ?? null;
  const repeatedSignatureIsReal = Boolean(repeatedSignature && repeatedSignature[1] >= 2);
  const enoughForSummary = cases.length >= 2;

  const aiPrompt = ru
    ? [
        `Проанализируй мою пользовательскую выборку из VETO Decision Casebook: n=${cases.length}.`,
        "Это отобранные мной кейсы, а не случайная статистическая выборка. Не делай выводов о реальной частоте рынка и не утверждай причинность.",
        `Decision counts: ${JSON.stringify(Object.fromEntries(decisionCounts))}.`,
        `Changed-layer counts: ${JSON.stringify(Object.fromEntries(layerCounts))}.`,
        `Symbol counts: ${JSON.stringify(Object.fromEntries(symbolCounts))}.`,
        `Safety verdict counts: ${JSON.stringify(Object.fromEntries(safetyCounts))}.`,
        `Repeated changed-layer signatures: ${JSON.stringify(Object.fromEntries(signatureCounts))}.`,
        "Ответь: 1) какие повторения реально есть в моей сохранённой выборке; 2) какие контрпримеры есть; 3) что стоит сравнить дальше; 4) какие выводы делать нельзя; 5) предложи 3 полезных Casebook-тега для будущего анализа.",
      ].join("\n")
    : [
        `Analyze my user-selected VETO Decision Casebook sample: n=${cases.length}.`,
        "These are cases I chose to save, not a random statistical sample. Do not infer real market frequencies or causality.",
        `Decision counts: ${JSON.stringify(Object.fromEntries(decisionCounts))}.`,
        `Changed-layer counts: ${JSON.stringify(Object.fromEntries(layerCounts))}.`,
        `Symbol counts: ${JSON.stringify(Object.fromEntries(symbolCounts))}.`,
        `Safety verdict counts: ${JSON.stringify(Object.fromEntries(safetyCounts))}.`,
        `Repeated changed-layer signatures: ${JSON.stringify(Object.fromEntries(signatureCounts))}.`,
        "Answer: 1) what repetition actually exists in my saved sample; 2) what counterexamples exist; 3) what I should compare next; 4) what conclusions cannot be made; 5) suggest 3 useful Casebook tags for future analysis.",
      ].join("\n");

  return (
    <Panel
      title={ru ? "Casebook Pattern View" : "Casebook Pattern View"}
      subtitle={ru ? "Повторения внутри вашей сохранённой выборки — не статистика всего рынка" : "Repetition inside your saved sample — not market-wide statistics"}
      action={<div className="flex items-center gap-2"><Tag tone="info">SAMPLE n={cases.length}</Tag><Repeat2 className="size-4 text-primary" /></div>}
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label={ru ? "Чаще сохранённое решение" : "Most saved decision"}
          value={topDecision ? topDecision[0].replaceAll("_", " ") : "—"}
          sub={topDecision ? `${topDecision[1]} / ${cases.length} · ${pct(topDecision[1], cases.length)}%` : undefined}
          tone={topDecision ? decisionTone(topDecision[0]) === "pos" ? "text-pos" : decisionTone(topDecision[0]) === "neg" ? "text-neg" : decisionTone(topDecision[0]) === "warn" ? "text-warn" : "text-info" : undefined}
        />
        <Stat
          label={ru ? "Чаще меняющийся слой" : "Most changed layer"}
          value={topLayer ? topLayer[0].toUpperCase() : "—"}
          sub={topLayer ? `${topLayer[1]} cases · ${pct(topLayer[1], cases.length)}%` : undefined}
        />
        <Stat
          label={ru ? "Чаще сохранённый актив" : "Most saved asset"}
          value={topSymbol?.[0] ?? "—"}
          sub={topSymbol ? `${topSymbol[1]} cases` : undefined}
        />
        <Stat
          label={ru ? "Чаще risk verdict" : "Most saved risk verdict"}
          value={topSafety?.[0] ?? "—"}
          sub={topSafety ? `${topSafety[1]} cases` : undefined}
        />
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.1fr_.9fr]">
        <div className="rounded-xl border border-hairline bg-black/20 p-4">
          <div className="flex items-center gap-2">
            <Layers3 className="size-4 text-info" />
            <span className="text-xs font-semibold">{ru ? "Changed-layer frequency" : "Changed-layer frequency"}</span>
          </div>
          <div className="mt-3 space-y-2">
            {topEntries(layerCounts, 6).length ? topEntries(layerCounts, 6).map(([layer, count]) => (
              <div key={layer} className="grid grid-cols-[90px_minmax(0,1fr)_42px] items-center gap-2">
                <span className="truncate text-[9px] font-semibold uppercase tracking-[.08em] text-muted-foreground">{layer}</span>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[.045]">
                  <div className="h-full rounded-full bg-info" style={{ width: `${pct(count, cases.length)}%` }} />
                </div>
                <span className="font-mono text-right text-[9px]">{count}</span>
              </div>
            )) : (
              <p className="text-[10px] leading-5 text-muted-foreground">
                {ru ? "В сохранённых кейсах пока нет changed-layer annotations." : "Saved cases do not yet contain changed-layer annotations."}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-black/20 p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-pos" />
            <span className="text-xs font-semibold">{ru ? "Повторяющаяся signature" : "Repeated signature"}</span>
          </div>
          <div className="mt-3">
            {repeatedSignatureIsReal && repeatedSignature ? (
              <>
                <div className="text-sm font-semibold">{repeatedSignature[0].replaceAll(" + ", " → ")}</div>
                <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
                  {ru
                    ? `Эта комбинация changed layers встречается в ${repeatedSignature[1]} сохранённых кейсах. Это повторение в вашей выборке, а не доказанный market pattern.`
                    : `This changed-layer combination appears in ${repeatedSignature[1]} saved cases. It is repetition in your sample, not a proven market pattern.`}
                </p>
              </>
            ) : (
              <>
                <div className="text-sm font-semibold">{ru ? "Пока нет повторяющейся signature" : "No repeated signature yet"}</div>
                <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
                  {enoughForSummary
                    ? (ru ? "Сохранённые кейсы пока достаточно разные — это тоже полезный контрсигнал." : "Saved cases are still diverse — that is useful counter-evidence too.")
                    : (ru ? "Сохраните хотя бы два Decision Replay для сравнения повторений." : "Save at least two Decision Replays to compare repetition.")}
                </p>
              </>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {topEntries(decisionCounts, 4).map(([state, count]) => (
              <Tag key={state} tone={decisionTone(state)}>{state.replaceAll("_", " ")} · {count}</Tag>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
        <div className="flex items-center gap-2 text-[9px] leading-4 text-muted-foreground">
          <Sparkles className="size-3.5 text-primary" />
          <span>{ru ? "Selection bias сохраняется: Pattern View описывает только то, что вы решили сохранить." : "Selection bias remains: Pattern View describes only the cases you chose to save."}</span>
        </div>
        {cases.length >= 2 ? (
          <Link to="/ai" search={{ q: aiPrompt }} className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-primary/22 bg-primary/[.045] px-3 text-[10px] font-semibold text-primary hover:bg-primary/[.07]">
            <BrainCircuit className="size-3.5" />
            {ru ? "Разобрать patterns с AI" : "Analyze patterns with AI"}
          </Link>
        ) : null}
      </div>
    </Panel>
  );
}
