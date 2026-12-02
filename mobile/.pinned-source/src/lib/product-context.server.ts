import { parseProductContext } from "../domain/product-intelligence.ts";

/** The operator-configured endpoint must contain approved PUBLIC market context only. */
export async function readProductContext() {
  const configured = process.env["VETO_PUBLIC_CONTEXT_URL"]?.trim();
  if (!configured) return { status: "NOT_CONFIGURED", context: null };
  const url = new URL(configured);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("INVALID_CONTEXT_SOURCE");
  const response = await fetch(url, {
    signal: AbortSignal.timeout(5000),
    redirect: "error",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok || !response.body) throw new Error("CONTEXT_UNAVAILABLE");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > 512_000) throw new Error("CONTEXT_TOO_LARGE");
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel();
  }
  const buffer = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  const context = parseProductContext(
    JSON.parse(new TextDecoder().decode(buffer)),
    Date.now(),
  );
  return { status: context ? "OBSERVED" : "INVALID_OR_STALE", context };
}
