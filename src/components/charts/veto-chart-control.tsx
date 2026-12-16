import { useRouter } from "@tanstack/react-router";
import { useResearchSession } from "@/components/research/session";
import { StudySave } from "@/components/research/records";
import { captureStudy } from "@/domain/veto-research-context";
import { chartSliceKey } from "@/domain/chart-intelligence";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { chartCommand, type ChartCommand } from "@/domain/veto-chart-command";
import {
  acceptChartAction,
  proposeChartAction,
  updatedStudies,
  type ActionContext,
} from "@/domain/veto-chart-action";
import { chartObjectFocusViewport, type ChartViewport } from "@/domain/chart-viewport";
import { v60VisualMode, v60VisualPreset } from "@/domain/veto-charts-v60-display";
import { objectSummary } from "@/domain/veto-chart-evidence";
import type { ChartMode, ChartLayer, ChartIntelligenceObject } from "@/domain/chart-intelligence";
import { analyzeSelectedRange } from "@/domain/veto-copilot-selected-range";
import { NATIVE_FIXED_CHART_INTERVALS } from "@/domain/chart-native-intervals";
import type { ChartStudy } from "@/domain/chart-studies";
import { formatVetoPrice } from "@/domain/veto-price-format";

type View = {
  mode: ChartMode;
  layers: ChartLayer[];
  viewport: ChartViewport;
  studies: ChartStudy[];
  selectedId: string | null;
};
type Change = { before: Partial<View>; after: Partial<View>; ids: string[]; next: string[] };
type Receipt = {
  question: string;
  detail: string;
  status: "preview" | "applied" | "unavailable" | "failed" | "stale";
  expected?: string[];
  study?: string;
};
type State = { scope: string | null; ids: string[]; history: Change[]; log: Receipt[] };
const empty: State = { scope: null, ids: [], history: [], log: [] };

export function useChartControl(
  s: ActionContext & { owner: string | null; market: VetoMarket | null; retrieved: number },
  ru: boolean,
  root: RefObject<HTMLElement | null>,
  view: View,
  patch: (v: Partial<View>) => void,
  navigate: (cmd: ChartCommand) => boolean,
) {
  const [destination, setDestination] = useState<{
    owner: string | null;
    market: string;
    interval: string;
    compare: boolean;
    nonce: number;
  } | null>(null);
  const serial = useRef(0);
  const [record, update] = useState<State>(empty);
  const state = record.scope === s.scope ? record : empty;
  const { chart: c, source, scope } = s;
  const current = useRef(s);
  const [session, save] = useResearchSession(),
    router = useRouter();
  const t = (en: string, rus: string) => (ru ? rus : en);
  useLayoutEffect(() => {
    current.current = s;
  });
  useLayoutEffect(() => {
    update((prev) => (prev.scope === scope ? prev : empty));
  }, [scope]);
  const latest = state.log.at(-1);
  // Confirm a committed SVG mark on the target pane, not a successful parse.
  useLayoutEffect(() => {
    if (!latest || latest.status !== "preview" || (!latest.expected && !latest.study)) return;
    const id = requestAnimationFrame(() => {
      const pane = root.current?.querySelector(".vcd-workspace-primary .v10-canvas");
      const ids = new Set(
        Array.from(pane?.querySelectorAll("[data-veto-ai-id]") ?? [], (n) =>
          n.getAttribute("data-veto-ai-id"),
        ),
      );
      const ok =
        !!pane &&
        (!latest.expected ||
          (latest.expected.length
            ? latest.expected.every((key) => ids.has(key))
            : ids.size === 0)) &&
        (!latest.study || pane.querySelector(latest.study));
      update((old) =>
        old.scope !== scope || old.log.at(-1) !== latest
          ? old
          : {
              ...old,
              log: [...old.log.slice(0, -1), { ...latest, status: ok ? "applied" : "failed" }],
            },
      );
    });
    return () => cancelAnimationFrame(id);
  }, [latest, scope, root]);
  const marks = state.ids.flatMap((id) => c.objects.filter((o) => o.id === id));
  function submit(question: string): boolean {
    const cmd = chartCommand(question);
    if (!cmd || (cmd.kind === "inspect_candle" && !s.point)) return false;
    const proposal = proposeChartAction(question, s);
    const action = acceptChartAction(question, proposal, current.current);
    const log = (receipt: Omit<Receipt, "question">, change?: Change, undo = false) => {
      update({
        scope,
        log: [...state.log.slice(-5), { question, ...receipt }],
        ids: change?.next ?? state.ids,
        history: undo
          ? state.history.slice(0, -1)
          : change
            ? [...state.history.slice(-11), change]
            : state.history,
      });
      return true;
    };
    const unavailable = (
      reason = t(
        "No confirmed object or insufficient continuous bars.",
        "Нет подтверждённого объекта или недостаточно непрерывных данных.",
      ),
    ) => log({ status: "unavailable", detail: reason });
    if (
      !proposal &&
      scope &&
      (cmd.kind === "highlight_support" || cmd.kind === "highlight_resistance")
    ) {
      const levels = cmd.kind === "highlight_support" ? c.result.supports : c.result.resistances;
      if (levels.length && levels.every((l) => l.touches === 1))
        return unavailable(
          t(
            "Only isolated pivots here. A zone needs two confirmed extremes in the same cluster.",
            "Есть только отдельные экстремумы. Для зоны нужны два подтверждённых экстремума в одной группе.",
          ),
        );
    }
    if (!action)
      return proposal
        ? log({ status: "stale", detail: t("Context changed", "Контекст изменился") })
        : unavailable(
            c.replaying && cmd.kind.startsWith("set_")
              ? t(
                  "Exit Replay before changing markets or intervals.",
                  "Сначала завершите исторический повтор.",
                )
              : undefined,
          );
    const apply = (after: Partial<View>, next: string[], receipt: Omit<Receipt, "question">) => {
      const before = Object.fromEntries(Object.keys(after).map((k) => [k, view[k as keyof View]]));
      if (Object.keys(after).length) patch(after);
      return log(receipt, { before, after, ids: state.ids, next });
    };
    if (cmd.kind === "inspect_candle") {
      const b = c.result.rows.find((bar) => bar.closeTime === s.point);
      if (!b) return unavailable();
      const pct = (b.close / b.open - 1) * 100;
      if (!Number.isFinite(pct)) return unavailable();
      return log({
        status: "applied",
        detail:
          new Date(b.closeTime).toISOString().slice(0, 19).replace("T", " ") +
          " UTC · " +
          formatVetoPrice(b.open) +
          " → " +
          formatVetoPrice(b.close) +
          " (" +
          pct.toFixed(2) +
          "%) · " +
          t("Range", "Размах") +
          " " +
          formatVetoPrice(b.high - b.low) +
          " · " +
          t("Body", "Тело") +
          " " +
          formatVetoPrice(Math.abs(b.close - b.open)) +
          " · " +
          source,
      });
    }
    if (cmd.kind === "undo_chart_action") {
      const prior = state.history.at(-1);
      if (!prior) return unavailable(t("No reversible action here.", "Нет действий для отмены."));
      if (
        Object.keys(prior.after).some(
          (k) =>
            JSON.stringify(view[k as keyof View]) !== JSON.stringify(prior.after[k as keyof View]),
        )
      )
        return log({
          status: "stale",
          detail: t("Manual changes preserved.", "Ручные изменения сохранены."),
        });
      patch(prior.before);
      return log(
        {
          status: "preview",
          expected: prior.ids,
          detail: t("Previous view restored", "Предыдущий вид восстановлен"),
        },
        { ...prior, next: prior.ids },
        true,
      );
    }
    if (cmd.kind === "hide_ai_objects")
      return apply({}, [], {
        status: "preview",
        expected: [],
        detail: t(
          "AI layer cleared. Manual drawings unchanged.",
          "Слой ИИ очищен. Ручные рисунки сохранены.",
        ),
      });
    if (action.objectIds.length) {
      const targets = c.objects.filter((o) => action.objectIds.includes(o.id));
      const next = [...new Set([...state.ids, ...action.objectIds])];
      const stamps = targets.flatMap((o) => [...o.anchors.map((a) => a.time), o.confirmedAt]);
      const visible = c.visibleWindow;
      const needFocus = targets.some(
        (o) =>
          o.confirmedAt > (visible?.lastCloseTime ?? 0) ||
          (o.kind === "structure_event" && o.confirmedAt < (visible?.firstCloseTime ?? 0)) ||
          (o.kind === "trendline" && o.endTime < (visible?.firstCloseTime ?? 0)),
      );
      const viewport = needFocus
        ? chartObjectFocusViewport(c.result.rows, view.viewport, stamps, true)
        : null;
      return apply(viewport ? { viewport } : {}, next, {
        status: "preview",
        expected: action.objectIds,
        detail: targets.map((o) => objectSummary(o, ru)).join(" · "),
      });
    }
    if (
      cmd.kind === "add_indicator" ||
      cmd.kind === "remove_indicator" ||
      cmd.kind === "hide_indicators"
    ) {
      const studies = updatedStudies(action, s);
      if (!studies)
        return unavailable(
          t(
            "Check period, available bars and the 8-study limit.",
            "Проверьте период, количество свечей и лимит в 8 индикаторов.",
          ),
        );
      const detail =
        "study" in cmd
          ? cmd.study.toUpperCase() + " " + cmd.period
          : t("Studies hidden", "Индикаторы скрыты");
      return apply(
        { studies },
        state.ids,
        cmd.kind === "add_indicator"
          ? {
              status: "preview",
              detail,
              study: `[data-chart-study="${cmd.study}"][data-study-period="${cmd.period}"] path[d]:not([d=""]),[data-chart-study-pane="${cmd.study}"][data-study-period="${cmd.period}"] path[d]:not([d=""])`,
            }
          : { status: "applied", detail },
      );
    }
    if (cmd.kind === "set_chart_profile")
      return apply(v60VisualPreset(v60VisualMode(cmd.mode)), state.ids, {
        status: "applied",
        detail: t("Profile changed", "Профиль изменён"),
      });
    if (cmd.kind === "focus_range" || cmd.kind === "analyze_range") {
      const r = analyzeSelectedRange(
        c.result.rows,
        s.range,
        s.range?.scope ?? null,
        c.asOf,
        NATIVE_FIXED_CHART_INTERVALS[c.interval],
      );
      if (!r) return unavailable();
      const detail =
        r.count +
        " × " +
        c.interval +
        " · " +
        formatVetoPrice(r.open) +
        " → " +
        formatVetoPrice(r.close) +
        " · " +
        r.changePct.toFixed(2) +
        "% · " +
        t("Volume", "Объём") +
        " " +
        formatVetoPrice(r.volume);
      if (cmd.kind === "analyze_range") return log({ status: "applied", detail });
      return apply(
        {
          viewport: chartObjectFocusViewport(
            c.result.rows,
            { count: r.count + 6, endTime: null },
            [r.first, r.last],
            true,
          ),
        },
        state.ids,
        { status: "applied", detail },
      );
    }
    if (!navigate(action.command))
      return unavailable(t("Market or interval unavailable.", "Рынок или интервал недоступен."));
    if (
      cmd.kind === "set_timeframe" ||
      cmd.kind === "set_instrument" ||
      cmd.kind === "set_chart_layout"
    ) {
      setDestination({
        owner: s.owner,
        market: cmd.kind === "set_timeframe" ? c.symbol : cmd.asset,
        interval: cmd.kind === "set_timeframe" ? cmd.interval : c.interval,
        compare: cmd.kind === "set_chart_layout",
        nonce: ++serial.current,
      });
    }
    return true;
  }
  const matches =
    !!scope &&
    session.owner === s.owner &&
    session.snapshot?.id === chartSliceKey({ ...c, replaying: true }) &&
    session.snapshot.range?.first === s.range?.first &&
    session.snapshot.range?.last === s.range?.last;
  return {
    matches,
    navigation:
      destination && s.owner === destination.owner ? (
        <NavigationReceipt key={destination.nonce} target={destination} root={root} ru={ru} />
      ) : null,
    restore: (ids: string[]) => update({ ...empty, scope, ids }),
    research:
      scope && s.market?.venue === "Hyperliquid" && session.owner === s.owner
        ? () => {
            const snapshot =
              s.market &&
              captureStudy(
                c,
                source,
                s.market,
                s.retrieved,
                s.range,
                state.ids,
                view.studies,
                view.viewport,
                s.point,
              );
            if (!snapshot || current.current !== s) {
              update({
                ...state,
                scope,
                log: [
                  ...state.log.slice(-5),
                  {
                    question: "VETO AI",
                    status: "stale",
                    detail: t("Snapshot unavailable", "Срез недоступен"),
                  },
                ],
              });
              return;
            }
            const notes = state.log
              .filter((l) => l.status === "applied" && chartCommand(l.question))
              .map((l) => ({
                question: l.question,
                finding: { kind: "observation" as const, text: l.detail },
                created: Date.now(),
              }));
            save({
              ...session,
              snapshot,
              notes: matches ? [...session.notes, ...notes].slice(-30) : notes,
              draft: matches ? session.draft : "",
              resume: false,
            });
            router.history.push(ru ? "/veto-ai?lang=ru" : "/veto-ai");
          }
        : null,
    submit,
    marks,
    ids: state.ids,
    point: scope?s.point:null,
    log: state.log,
    source,
    undo: state.history.length > 0,
    locate: (o: ChartIntelligenceObject) =>
      patch({
        viewport: chartObjectFocusViewport(
          c.result.rows,
          view.viewport,
          [...o.anchors.map((a) => a.time), o.confirmedAt],
          true,
        ),
      }),
  };
}
export type ChartControl = ReturnType<typeof useChartControl>;
export function ActionReceipts({ control, ru }: { control: ChartControl; ru: boolean }) {
  const t = (en: string, rus: string) => (ru ? rus : en);
  const labels = {
    applied: t("Applied", "Применено"),
    failed: t(
      "Outside visible plot · locate or reset scale",
      "Вне графика · найдите объект или сбросьте масштаб",
    ),
    preview: t("Checking", "Проверка"),
    stale: t("Stale context", "Контекст устарел"),
    unavailable: t("Unavailable", "Недоступно"),
  };
  const iso = (stamp: number) => new Date(stamp).toISOString().replace("T", " ").slice(0, 19);
  return (
    <section className="vi-command" data-action-log>
      <div className="vi-shortcuts">
        {[
          t("Show support", "Покажи поддержку"),
          t("Show resistance", "Покажи сопротивление"),
          t("Add EMA 200", "Добавь EMA 200"),
          t("Show RSI", "Покажи RSI"),
        ].map((q) => (
          <button type="button" key={q} onClick={() => control.submit(q)}>
            {q}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {control.log
          .slice(-3)
          .reverse()
          .map((r, i) => (
            <article data-receipt={r.status} key={i}>
              <small>{r.question}</small>
              <strong>{labels[r.status]}</strong> {r.detail}
            </article>
          ))}
      </div>
      {control.marks.length > 0 && (
        <small>
          VETO AI · {t("Temporary layer", "Временный слой")} · {control.source}
        </small>
      )}
      {control.marks.map((o) => (
        <details key={o.id}>
          <summary>
            {objectSummary(o, ru)} · {t("Evidence", "Данные")}
          </summary>
          <small>
            {o.symbol} · {o.interval} · UTC · {iso(o.asOf - 1)}
          </small>
          <p>
            {o.band
              ? t(
                  "Nearest zone edge from a cluster of confirmed extremes. Three later closes per pivot.",
                  "Ближняя граница зоны по группе экстремумов. Для каждого нужны три последующие свечи.",
                )
              : o.algorithm}
          </p>
          {o.anchors.map((a) => (
            <div key={a.time}>
              {iso(a.time)} · {formatVetoPrice(a.price)}
              <br />
              <small>
                {t("Confirmed", "Подтверждено")} {iso(a.confirmedAt)}
              </small>
            </div>
          ))}
          <p>
            {t(
              "Historical observation. No forecast or trading instruction.",
              "Историческое наблюдение. Не является прогнозом или торговой рекомендацией.",
            )}
          </p>
          <button type="button" onClick={() => control.locate(o)}>
            {t("Locate on chart", "Найти на графике")}
          </button>
        </details>
      ))}
      {control.research && (
        <button type="button" data-continue-study onClick={control.research}>
          {t("Continue in VETO AI · frozen chart", "В VETO AI · срез графика")}
        </button>
      )}
      {control.matches && <StudySave ru={ru} decision />}
      <div className="vi-shortcuts">
        {!!control.ids.length && (
          <button
            type="button"
            onClick={() => control.submit(t("Hide AI drawings", "Убери свои рисунки"))}
          >
            {t("Hide AI", "Скрыть ИИ")}
          </button>
        )}
        {control.undo && (
          <button type="button" onClick={() => control.submit(t("Undo", "Отмени"))}>
            {t("Undo", "Отменить")}
          </button>
        )}
      </div>
    </section>
  );
}

// A completed navigation is not evidence that new candles were painted.
function NavigationReceipt({
  target,
  root,
  ru,
}: {
  target: { market: string; interval: string; compare: boolean };
  root: RefObject<HTMLElement | null>;
  ru: boolean;
}) {
  const [phase, report] = useState<"pending" | "applied" | "unavailable" | "closed">("pending");
  useEffect(() => {
    const host = root.current;
    if (!host || phase === "closed") return;
    if (phase !== "pending") {
      const expire = setTimeout(() => report("closed"), 3400);
      return () => clearTimeout(expire);
    }
    const verify = () => {
      const pane = target.compare
        ? host.querySelector<HTMLElement>("[data-chart-comparison-pane]")
        : host;
      if (!pane || pane.dataset["chartCoin"] !== target.market) return;
      const extended = !target.compare && host.querySelector("[data-vcp-extended-research]");
      const ready = extended
        ? extended.querySelector("[data-vcp-extended-state=ready]")
        : pane.dataset["closedReady"] === "true";
      const plot = pane.querySelector<SVGSVGElement>(
        target.compare || extended
          ? "svg[data-vcd-perf-interval]"
          : ".vcd-workspace-primary svg[data-vcd-perf-interval]",
      );
      if (
        ready &&
        plot &&
        plot.dataset["vcdPerfInterval"] === target.interval &&
        Number(plot.dataset["bars"]) > 0 &&
        plot.getBoundingClientRect().width > 0
      )
        report("applied");
    };
    const observer = new MutationObserver(verify);
    observer.observe(host, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [
        "data-closed-ready",
        "data-chart-coin",
        "data-vcd-perf-snapshot",
        "data-vcp-extended-state",
        "data-vcd-perf-interval",
      ],
    });
    const timeout = setTimeout(() => report("unavailable"), 15000);
    verify();
    return () => {
      observer.disconnect();
      clearTimeout(timeout);
    };
  }, [target, phase, root]);
  if (phase === "closed") return null;
  return (
    <output className="vi-navigation-receipt" data-navigation-receipt={phase}>
      {target.market} · {target.interval.toUpperCase()} ·{" "}
      {phase === "pending"
        ? ru
          ? "Проверяем свечи"
          : "Checking bars"
        : phase === "applied"
          ? ru
            ? "Применено"
            : "Applied"
          : ru
            ? "Отображение не подтверждено"
            : "Display unverified"}
    </output>
  );
}
