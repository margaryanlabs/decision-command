import { createHash, timingSafeEqual } from "node:crypto";
import type { ProspectiveSnapshot, MemoryCandle } from "../domain/chart-prospective-memory";

/** SHA-256 is an audit checksum, not a cryptographic signature or notarization.
 * Bind the receipt to its owner, source series and exact issued hypothesis.
 * Canonicalize recursively because PostgreSQL JSONB may reorder object keys.
 */
export function canonicalReceiptJSON(input: unknown): string {
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value)
          .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
          .map(([key, item]) => [key, canonical(item)]),
      );
    }
    return value;
  };
  return JSON.stringify(canonical(input));
}

export function shaRecordSource(bars: readonly MemoryCandle[]): string {
  return createHash("sha256").update(canonicalReceiptJSON(bars)).digest("hex");
}
export function shaIssuedReceipt(
  ownerId: string,
  snapshot: ProspectiveSnapshot,
  sourceSha: string,
): string {
  return createHash("sha256").update(canonicalReceiptJSON({
    ownerId,
    snapshot,
    sourceSha,
  })).digest("hex");
}

export function verifyRecordedReceipt(input: {
  ownerId: string;
  snapshot: ProspectiveSnapshot;
  sourceSha: string;
  receiptSha: string;
}): boolean {
  if (!/^[a-f0-9]{64}$/.test(input.sourceSha) ||
      !/^[a-f0-9]{64}$/.test(input.receiptSha) ||
      typeof input.ownerId !== "string" || !input.ownerId)
    return false;
  const expectedSource = shaRecordSource(input.snapshot.sourceBars);
  const expectedReceipt = shaIssuedReceipt(input.ownerId, input.snapshot, expectedSource);
  return timingSafeEqual(Buffer.from(expectedSource, "hex"), Buffer.from(input.sourceSha, "hex")) &&
    timingSafeEqual(Buffer.from(expectedReceipt, "hex"), Buffer.from(input.receiptSha, "hex"));
}
