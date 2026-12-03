import "@tanstack/react-start/server-only";

export function secUserAgent(): string | null {
  const value = process.env["VETO_CHARTS_SEC_USER_AGENT"]?.trim();
  return value && /\S+@\S+\.\S+/.test(value) ? value : null;
}

export async function readSecText(
  source: string, userAgent: string, accept: string, maxBytes: number, deadline?: AbortSignal,
): Promise<string | null> {
  const timeout = AbortSignal.timeout(9_000);
  const response = await fetch(source, {
    headers: { Accept: accept, "User-Agent": userAgent },
    redirect: "error", signal: deadline ? AbortSignal.any([deadline, timeout]) : timeout,
  });
  if (response.status === 404) {
    await response.body?.cancel();
    return null;
  }
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    throw new Error("SEC_SOURCE_UNAVAILABLE");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: accept === "application/json" });
  let bytes = 0;
  let content = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return content + decoder.decode();
      bytes += chunk.value.length;
      if (bytes > maxBytes) throw new Error("SEC_PAYLOAD_OVERSIZED");
      content += decoder.decode(chunk.value, { stream: true });
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}
