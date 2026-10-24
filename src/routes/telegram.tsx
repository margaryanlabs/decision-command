import { createFileRoute } from "@tanstack/react-router";
import { VetoOneMiniApp } from "@/components/telegram/veto-one";

/** Isolated Mini App route. Does not alter existing VETO pages or app shell. */
export const Route = createFileRoute("/telegram")({
  head: () => ({
    meta: [
      { title: "VETO ONE — проверка торгового риска" },
      { name: "description", content: "Прозрачная проверка торгового риска по данным пользователя. Без сигналов, кошелька и исполнения ордеров." },
      { name: "theme-color", content: "#090b0f" },
    ],
  }),
  component: VetoOneMiniApp,
});
