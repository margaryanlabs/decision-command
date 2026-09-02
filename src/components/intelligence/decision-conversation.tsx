import { useState } from "react";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { useProductContext } from "@/data/intelligence/use-product-context";
import {
  answerDecisionQuestion,
  publicSourceUrl,
} from "@/domain/product-intelligence";
import { useI18n } from "@/lib/i18n";
import "./product-intelligence.css";

export function DecisionConversation() {
  const { locale } = useI18n(),
    ru = locale === "ru",
    radar = useDecisionRadar(),
    context = useProductContext();
  const [symbol, setSymbol] = useState("BTC"),
    [question, setQuestion] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const snapshot = radar.bySymbol[symbol];
  // Recompute against current evidence: an old answer cannot survive expiry as live advice.
  const answer =
    asked && snapshot
      ? answerDecisionQuestion(
          asked,
          snapshot.decision,
          context.context,
          radar.now,
          ru,
        )
      : null;
  const prompts = ru
    ? [
        "Почему такое решение?",
        "Что изменит решение?",
        "Что означает confidence?",
        "Какие мировые события связаны с активом?",
        "Какие потоки капитала наблюдаются?",
      ]
    : [
        "Why this decision?",
        "What would change the decision?",
        "What does confidence mean?",
        "Which world events affect this asset?",
        "What capital flows are observed?",
      ];
  return (
    <section className="product-card">
      <header>
        <span>VETO / DECISION CONVERSATION</span>
        <h2>
          {ru
            ? "Спросите о конкретном решении"
            : "Interrogate a specific decision"}
        </h2>
      </header>
      <p className="product-note">
        {ru
          ? "Структурированный evidence-ассистент, без LLM. Ответ строится из текущего снимка и источников; он не меняет решение движка."
          : "Structured evidence assistant, without an LLM. Answers use current snapshots and sources; they cannot change the engine decision."}
      </p>
      <form
        className="product-composer"
        onSubmit={(e) => {
          e.preventDefault();
          setAsked(question.trim());
        }}
      >
        <label>
          {ru ? "Актив" : "Asset"}
          <select
            value={symbol}
            onChange={(e) => {
              setSymbol(e.target.value);
              setAsked(null);
            }}
          >
            {radar.snapshots.map((s) => (
              <option key={s.symbol}>{s.symbol}</option>
            ))}
          </select>
        </label>
        <label className="product-question">
          {ru ? "Вопрос" : "Question"}
          <input
            value={question}
            maxLength={1000}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={prompts[0]}
          />
        </label>
        <button type="submit" disabled={!question.trim()}>
          {ru ? "Спросить" : "Ask"}
        </button>
      </form>
      <div className="product-filters">
        {prompts.map((p) => (
          <button
            type="button"
            key={p}
            onClick={() => {
              setQuestion(p);
              setAsked(p);
            }}
          >
            {p}
          </button>
        ))}
      </div>
      {answer ? (
        <div className="product-answer" role="status">
          <small>
            {symbol} · {ru ? "Текущее evidence" : "Current evidence"}
          </small>
          <p>{answer.answer}</p>
          <ul>
            {answer.sources.map((s) => (
              <li key={s}>
                {publicSourceUrl(s) ? (
                  <a href={s} target="_blank" rel="noopener noreferrer">
                    {s} ↗
                  </a>
                ) : (
                  <code>{s}</code>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
