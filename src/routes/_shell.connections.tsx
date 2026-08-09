import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { DemoBadge, Panel, Stat, Tag } from "@/components/shared/primitives";
import { listConnections } from "@/lib/providers";

export const Route = createFileRoute("/_shell/connections")({
  head: () => ({
    meta: [
      { title: "Connections — Moneyset.pro" },
      { name: "description", content: "Connect exchanges and wallets with read-only or trading permissions." },
      { property: "og:title", content: "Connections — Moneyset.pro" },
      { property: "og:description", content: "Connect exchanges and wallets with read-only or trading permissions." },
    ],
  }),
  component: ConnectionsPage,
});

const STATUS_TONE = {
  connected: "pos",
  trading: "pos",
  "read-only": "info",
  disconnected: "neutral",
} as const;

function ConnectionsPage() {
  const connections = listConnections();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Connections</h1>
          <p className="text-xs text-muted-foreground">Exchanges, wallets and data sources</p>
        </div>
        <DemoBadge label="No real credentials stored" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Panel bodyClassName="p-4"><Stat label="Sources" value={connections.length} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Trading enabled" value={connections.filter((c) => c.status === "trading").length} tone="text-pos" /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Read-only" value={connections.filter((c) => c.status === "read-only").length} tone="text-info" /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Disconnected" value={connections.filter((c) => c.status === "disconnected").length} tone="text-muted-foreground" /></Panel>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {connections.map((c) => (
          <Panel key={c.id} title={c.name} action={<Tag tone={STATUS_TONE[c.status]}>{c.status}</Tag>}>
            <p className="text-sm text-muted-foreground">{c.note}</p>
            <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
              <span className="label-xs">{c.kind}</span>
              <button
                onClick={() =>
                  toast(c.status === "disconnected" ? "Connect flow" : "Manage connection", {
                    description: "Credential handling is disabled in the demo environment.",
                  })
                }
                className="rounded-md border border-hairline px-3 py-1.5 text-xs hover:bg-surface-2"
              >
                {c.status === "disconnected" ? "Connect" : "Manage"}
              </button>
            </div>
          </Panel>
        ))}
      </div>

      <Panel title="Security model">
        <ul className="space-y-2 text-sm text-muted-foreground">
          <li>• API keys are scoped: read-only by default, trading permission is explicit and per-venue.</li>
          <li>• Withdrawal permissions are never requested.</li>
          <li>• Wallet connections are read-only address tracking.</li>
          <li>• This demo stores no credentials of any kind.</li>
        </ul>
      </Panel>
    </div>
  );
}