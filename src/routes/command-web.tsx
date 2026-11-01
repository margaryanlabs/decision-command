import { createFileRoute } from "@tanstack/react-router";
import { VetoCommandMini } from "@/components/mini/veto-command-mini";
import "@/components/mini/veto-command-mini.css";

/** Dedicated mobile web/PWA experience using the original VETO read models.
 * No exchange order transport or Telegram credentials are added here.
 */
export const Route = createFileRoute("/command-web")({
  head: () => ({
    meta: [
      { title: "VETO COMMAND — Mobile Web" },
      { name: "description", content: "VETO mobile decision feed, original VETO Eye and grounded VETO AI." },
      { name: "theme-color", content: "#08090c" },
    ],
  }),
  component: () => <VetoCommandMini surface="WEB" />,
});
