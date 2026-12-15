import { useState } from "react";
import { ArrowUp } from "lucide-react";
import { archiveContext, confirmedObjects, objectSummary } from "@/domain/veto-chart-evidence";
import { chartCommand } from "@/domain/veto-chart-command";
import { btcReplayArchive } from "@/domain/veto-btc-history";
import { calculateChartStudy } from "@/domain/chart-studies";
import { archive, initial } from "./archive";
import { clock, price, useG } from "./context";

const context = archiveContext(archive.slice(0, initial + 1));
const bars = btcReplayArchive().rows.filter((row) => row.closeTime < context.asOf);
const ema = calculateChartStudy(bars, 14400000, { id: "ema", period: 200 })[0]!.slice(
  -context.result.rows.length,
);
export type CaseLayer = { objects: ReturnType<typeof confirmedObjects>; average: boolean };
export function ChartDialogue({
  value,
  onChange,
}: {
  value: CaseLayer;
  onChange: (next: CaseLayer) => void;
}) {
  const { t, ru } = useG();
  const [draft, type] = useState("");
  const [reply, answer] = useState("");
  function run(q: string) {
    const command = chartCommand(q);
    type("");
    if (command?.kind === "hide_ai_objects") {
      onChange({ objects: [], average: false });
      answer(t("AI layer hidden", "Слой ИИ скрыт"));
      return;
    }
    if (
      command?.kind === "add_indicator" &&
      command.study === "ema" &&
      command.period === 200 &&
      ema.at(-1) != null
    ) {
      onChange({ ...value, average: true });
      answer(
        "EMA 200 · " + price(ema.at(-1)!) + " · SMA₍₂₀₀₎ → α = 2/201 · " + bars.length + " × 4H",
      );
      return;
    }
    const objects = command
      ? confirmedObjects(context, "Hyperliquid/candleSnapshot", command.kind)
      : [];
    if (!objects.length) {
      answer(
        t(
          "No verified action. Try a command above.",
          "Нет проверенного действия. Выберите команду выше.",
        ),
      );
      return;
    }
    onChange({
      ...value,
      objects: [...value.objects.filter((o) => !objects.some((n) => n.id === o.id)), ...objects],
    });
    answer(objects.map((o) => objectSummary(o, ru) + " · " + clock(o.confirmedAt)).join(" / "));
  }
  return (
    <div className="g-command">
      <small>
        {t("Local calculation", "Локальный расчёт")} · Hyperliquid · BTC / 4H ·{" "}
        {clock(context.asOf - 1)}
      </small>
      <div>
        {[
          t("Show support zones", "Покажи поддержку"),
          t("Show resistance levels", "Покажи сопротивление"),
          t("Draw a trendline", "Нарисуй трендовую линию"),
          t("Show Fibonacci", "Нанеси Fibonacci"),
          t("Add EMA 200", "Добавь EMA 200"),
          t("Hide AI drawings", "Скрой рисунки ИИ"),
        ].map((s) => (
          <button key={s} onClick={() => run(s)}>
            {s}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(draft);
        }}
      >
        <input
          maxLength={220}
          value={draft}
          onChange={(e) => type(e.target.value)}
          placeholder={t("Ask the chart…", "Команда для графика…")}
          aria-label={t("Chart command", "Команда для графика")}
        />
        <button disabled={!draft.trim()} aria-label={t("Apply", "Применить")}>
          <ArrowUp size={18} />
        </button>
      </form>
      <output>{reply}</output>
      {value.objects.length > 0 && (
        <details>
          <summary>{t("Pivot evidence", "Данные экстремумов")}</summary>
          {value.objects.map((o) => (
            <p key={o.id}>
              {objectSummary(o, ru)}
              <br />
              {o.anchors.map((a) => clock(a.time) + " · " + price(a.price)).join(" / ")}
            </p>
          ))}
          <small>
            {t(
              "Three later closes confirm each pivot. No forecast.",
              "Каждый экстремум подтверждён тремя последующими закрытиями. Это не прогноз.",
            )}
          </small>
        </details>
      )}
    </div>
  );
}

export function CaseMarks({
  value,
  x,
  y,
  end,
  begin,
  width,
}: {
  value: CaseLayer;
  x: (i: number) => number;
  y: (p: number) => number;
  end: number;
  begin: number;
  width: number;
}) {
  return (
    <g data-case-marks={value.objects.length + Number(value.average)} pointerEvents="none">
      {value.objects.map((o) => {
        const a = o.anchors[0]!,
          b = o.anchors[1]!;
        if (o.band)
          return (
            <g key={o.id}>
              <rect
                y={y(o.band[1])}
                width={width}
                height={y(o.band[0]) - y(o.band[1])}
                fill={o.side === "support" ? "#51c3a1" : "#e06d75"}
                opacity=".23"
              />
              <path d={`M0 ${y(o.price)}H${width}`} stroke="#f5f5f6" strokeDasharray="6 4" />
            </g>
          );
        if (o.kind === "fibonacci")
          return (
            <g key={o.id}>
              {context.result.fibonacci.map((f) => (
                <path
                  key={f.price}
                  d={`M${x(a.index)} ${y(f.price)}H${width}`}
                  stroke="#b9bbc7"
                  strokeDasharray="3 3"
                />
              ))}
            </g>
          );
        return (
          <path
            key={o.id}
            d={`M${x(a.index)} ${y(a.price)}L${x(b.index)} ${y(b.price)}`}
            stroke="#f5f5f6"
            strokeWidth="2.5"
          />
        );
      })}
      {value.average && (
        <polyline
          fill="none"
          stroke="#f0c990"
          strokeWidth="2"
          points={ema
            .flatMap((p, i) => (p !== null && i >= begin && i < end ? [x(i) + "," + y(p)] : []))
            .join(" ")}
        />
      )}
    </g>
  );
}
