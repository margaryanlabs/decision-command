import { createHash } from "node:crypto";

const isVercelProduction = process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production";

if (!isVercelProduction) {
  console.log("VERCEL_PRODUCTION_ENV_CHECK_SKIPPED: not a Vercel production build");
  process.exit(0);
}

const expectedUrl = "https://iabqsmenoiksrnyoxabz.supabase.co";
const expectedPublishableKeySha256 = "0e6812e1b230f694869274d90827b43f351c07d6a401327a0e8e5cf9aa1a9228";

const actualUrl = String(process.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
const publishableKey = String(process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "");

const fail = (message) => {
  console.error(`VERCEL_PRODUCTION_ENV_FAIL: ${message}`);
  process.exit(1);
};

if (actualUrl !== expectedUrl) {
  fail(`VITE_SUPABASE_URL must target the verified VETO Supabase Pro project (${expectedUrl})`);
}

if (!publishableKey.startsWith("sb_publishable_")) {
  fail("VITE_SUPABASE_PUBLISHABLE_KEY must be the modern browser-safe publishable key");
}

const actualKeySha256 = createHash("sha256").update(publishableKey).digest("hex");
if (actualKeySha256 !== expectedPublishableKeySha256) {
  fail("VITE_SUPABASE_PUBLISHABLE_KEY does not match the verified VETO Supabase Pro project key");
}

for (const forbidden of [
  "VITE_SUPABASE_SECRET_KEY",
  "VITE_SUPABASE_SERVICE_ROLE_KEY",
  "VITE_SERVICE_ROLE_KEY",
]) {
  if (process.env[forbidden]) fail(`${forbidden} must never be exposed to a browser build`);
}

console.log("VERCEL_PRODUCTION_ENV_OK: verified VETO Supabase Pro URL and publishable-key fingerprint");
