import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { DemoBadge, Panel, Tag } from "@/components/shared/primitives";
import { aiProvider } from "@/lib/providers";

export const Route = createFileRoute("/_shell/ai")({
  head: () => ({
    meta: [
      { title: "AI Copilot — Moneyset.pro" },
      { name: "description", content: "Ask questions about your portfolio, risk, behavior and markets in plain language." },
      { property: "og:title", content: "AI Copilot — Moneyset.pro" },
      { property: "og:description", content: "Ask questions about your portfolio, risk, behavior and markets in plain language." },
    ],
  }),
  component: AiPage,
});

type Msg = { role: "user" | "assistant"; text: string; sources?: string[] };

function AiPage() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      text: "I have context on your portfolio, open risk, 90 days of execution history and your behavioral profile. Ask me anything — I answer with the data behind it.",
      sources: ["Demo environment"],
    },
  ]);

  function ask(q: string) {
    const question = q.trim();
    if (!question) return;
    const res = aiProvider.ask(question);
    setMessages((m) => [...m, { role: "user", text: question }, { role: "assistant", text: res.answer, sources: res.sources }]);
    setInput("");
  }

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_280px]">
      <Panel
        title="Moneyset Copilot"
        action={<DemoBadge label="Deterministic demo responses" />}
        bodyClassName="flex flex-col gap-4 p-4"
        className="min-h-[70vh]"
      >
        <div className="flex-1 space-y-4 overflow-y-auto">
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex gap-3"}>
              {m.role === "assistant" ? (
                <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-md border border-ai/30 bg-ai/10 text-ai">
                  <Sparkles className="size-3.5" />
                </span>
              ) : null}
              <div
                className={
                  m.role === "user"
                    ? "max-w-[80%] rounded-lg bg-surface-3 px-3.5 py-2.5 text-sm"
                    : "max-w-[85%] rounded-lg border border-hairline bg-surface-2 px-3.5 py-2.5 text-sm"
                }
              >
                <p className="leading-relaxed">{m.text}</p>
                {m.sources ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.sources.map((s) => (
                      <Tag key={s} tone="neutral">{s}</Tag>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex gap-2 border-t border-hairline pt-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Why is my risk score increasing?"
            aria-label="Ask the copilot"
            className="flex-1 rounded-md border border-hairline bg-surface-2 px-3 py-2.5 text-sm outline-none focus:border-primary/60"
          />
          <button type="submit" className="rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">
            Ask
          </button>
        </form>
      </Panel>

      <Panel title="Suggested questions" bodyClassName="p-0">
        <ul className="divide-y divide-hairline">
          {aiProvider.suggestions().map((s) => (
            <li key={s}>
              <button onClick={() => ask(s)} className="w-full px-4 py-3 text-left text-sm hover:bg-surface-2">
                {s}
              </button>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}