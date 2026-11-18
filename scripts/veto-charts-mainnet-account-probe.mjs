#!/usr/bin/env node
import { probeMainnetReadOnlyAccount } from "../src/lib/veto-charts-spot-venues.server.ts";

const [venue, ...extra] = process.argv.slice(2);
const MAX_INPUT = 4096;

function reply(report, exitCode) {
  process.stdout.write(JSON.stringify(report) + "\n");
  process.exitCode = exitCode;
}

if (!["binance", "bybit", "okx"].includes(venue) || extra.length || process.stdin.isTTY) {
  reply({ ok: false, code: "USAGE", command: "node scripts/veto-charts-mainnet-account-probe.mjs <binance|bybit|okx> < protected.json" }, 2);
} else {
  try {
    let size = 0;
    const chunks = [];
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > MAX_INPUT) throw new Error("invalid input");
      chunks.push(chunk);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const { apiKey, apiSecret, passphrase, expectedAccountId } = input;
    if (typeof expectedAccountId !== "string") throw new Error("invalid input");
    const result = await probeMainnetReadOnlyAccount(venue, { apiKey, apiSecret, passphrase }, expectedAccountId);
    reply(result, result.ok ? 0 : 2);
  } catch {
    // Never print an exception, raw provider response or input.
    reply({ ok: false, code: "INVALID_INPUT" }, 2);
  }
}
