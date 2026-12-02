import type { NormalizedOrderDraft, OrderLifecycleEvent, OrderLifecycleStatus, ReconciliationFinding } from "@/domain/execution-infra";
import { createIdempotencyKey, transitionAllowed } from "@/domain/execution-infra";

const KEY = "veto.order.lifecycle.v1";
const IDEMPOTENCY_KEY = "veto.order.idempotency.v1";

type StoredOrder = { draft: NormalizedOrderDraft; events: OrderLifecycleEvent[]; idempotencyKey: string; venueOrderId?: string };

function read(): StoredOrder[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as StoredOrder[]; } catch { return []; }
}
function write(rows: StoredOrder[]) { if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(rows.slice(-500))); }
function usedKeys(): string[] { if (typeof window === "undefined") return []; try { return JSON.parse(localStorage.getItem(IDEMPOTENCY_KEY) ?? "[]") as string[]; } catch { return []; } }
function saveKey(key: string) { if (typeof window !== "undefined") localStorage.setItem(IDEMPOTENCY_KEY, JSON.stringify([...new Set([...usedKeys(), key])].slice(-1000))); }

export function createOrderRecord(draft: NormalizedOrderDraft) {
  const rows = read();
  const existing = rows.find((row) => row.draft.clientOrderId === draft.clientOrderId);
  if (existing) return existing;
  const idempotencyKey = createIdempotencyKey(draft);
  const record: StoredOrder = { draft, idempotencyKey, events: [{ id: crypto.randomUUID(), clientOrderId: draft.clientOrderId, status: "DRAFT", at: Date.now(), source: "VETO" }] };
  write([...rows, record]);
  return record;
}

export function appendOrderEvent(clientOrderId: string, status: OrderLifecycleStatus, source: OrderLifecycleEvent["source"], detail?: string, venueOrderId?: string) {
  const rows = read();
  const index = rows.findIndex((row) => row.draft.clientOrderId === clientOrderId);
  if (index < 0) throw new Error("Order record not found");
  const row = rows[index];
  if (!row) throw new Error("Order record not found");
  const current = row.events.at(-1)?.status ?? "DRAFT";
  if (!transitionAllowed(current, status)) throw new Error(`Illegal order transition ${current} → ${status}`);
  row.events.push({
    id: crypto.randomUUID(),
    clientOrderId,
    status,
    at: Date.now(),
    source,
    ...(venueOrderId ? { venueOrderId } : {}),
    ...(detail ? { detail } : {}),
  });
  if (venueOrderId) row.venueOrderId = venueOrderId;
  rows[index] = row;
  write(rows);
  return row;
}

export function reserveSubmission(clientOrderId: string) {
  const rows = read(); const row = rows.find((item) => item.draft.clientOrderId === clientOrderId);
  if (!row) throw new Error("Order record not found");
  if (usedKeys().includes(row.idempotencyKey)) return { duplicate: true, idempotencyKey: row.idempotencyKey };
  saveKey(row.idempotencyKey);
  appendOrderEvent(clientOrderId, "SUBMITTING", "VETO", "Idempotency key reserved before venue submission.");
  return { duplicate: false, idempotencyKey: row.idempotencyKey };
}

export function listOrderRecords() { return read().sort((a,b)=>b.draft.createdAt-a.draft.createdAt); }

export function reconcileOrders(venueOpenOrderIds: string[], venueFillOrderIds: string[]): ReconciliationFinding[] {
  const findings: ReconciliationFinding[] = [];
  for (const row of read()) {
    const status = row.events.at(-1)?.status;
    if (!row.venueOrderId) {
      if (status === "SUBMITTING" && Date.now() - (row.events.at(-1)?.at ?? 0) > 15_000) findings.push({ clientOrderId: row.draft.clientOrderId, severity: "CRITICAL", code: "STALE_ACK", detail: "Submission has no venue acknowledgement after 15 seconds." });
      continue;
    }
    const open = venueOpenOrderIds.includes(row.venueOrderId); const filled = venueFillOrderIds.includes(row.venueOrderId);
    if (["ACKNOWLEDGED","PARTIALLY_FILLED","CANCEL_PENDING"].includes(status ?? "") && !open && !filled) findings.push({ clientOrderId: row.draft.clientOrderId, severity: "CRITICAL", code: "MISSING_AT_VENUE", detail: "Local order expects venue state, but venue reports neither open order nor fill." });
    if (status === "FILLED" && open) findings.push({ clientOrderId: row.draft.clientOrderId, severity: "WARNING", code: "STATUS_DIVERGENCE", detail: "Local order is filled while venue still reports it open." });
  }
  return findings;
}
