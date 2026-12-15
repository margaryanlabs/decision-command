import type { EvidenceBar } from "@/domain/veto-exact-candle-evidence";

export function CandleFacts({ bar, ru }: { bar: EvidenceBar; ru: boolean }) {
  const number = (n: number) =>
    Number(n.toPrecision(10)).toLocaleString(ru ? "ru" : "en", { maximumFractionDigits: 10 });
  return (
    <details className="vi-candle">
      <summary>
        {ru ? "Исходная свеча" : "Source candle"} ·{" "}
        {new Date(bar.closeTime).toISOString().slice(5, 16).replace("T", " ")} UTC
      </summary>
      <time>{new Date(bar.openTime).toISOString().slice(0, 16).replace("T", " ")} UTC</time>
      <dl>
        {[
          [ru ? "Открытие" : "Open", bar.open],
          [ru ? "Максимум" : "High", bar.high],
          [ru ? "Минимум" : "Low", bar.low],
          [ru ? "Закрытие" : "Close", bar.close],
          [ru ? "Объём" : "Volume", bar.volume],
          [ru ? "Тело" : "Body", Math.abs(bar.open - bar.close)],
        ].map(([title, value]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{number(Number(value))}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
