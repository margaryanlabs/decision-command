import { createHash } from "node:crypto";

const isVercelProduction = process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production";

if (!isVercelProduction) {
  console.log("VERCEL_PRODUCTION_ENV_CHECK_SKIPPED: not a Vercel production build");
  process.exit(0);
}

const expectedUrl = "https://iabqsmenoiksrnyoxabz.supabase.co";
const expectedPublishableKeySha256 = "0e6812e1b230f694869274d90827b43f351c07d6a401327a0e8e5cf9aa1a9228";

const fail = (message) => {
  console.error(`VERCEL_PRODUCTION_ENV_FAIL: ${message}`);
  process.exit(1);
};

const normalizeUrl = (value) => String(value ?? "").trim().replace(/\/+$/, "");
const normalizeKey = (value) => String(value ?? "").trim();

for (const [name, rawValue] of [
  ["VITE_SUPABASE_URL", process.env.VITE_SUPABASE_URL],
  ["SUPABASE_URL", process.env.SUPABASE_URL],
]) {
  const value = normalizeUrl(rawValue);
  if (value && value !== expectedUrl) {
    fail(`${name} must target the verified VETO Supabase Pro project (${expectedUrl})`);
  }
}

for (const [name, rawValue] of [
  ["VITE_SUPABASE_PUBLISHABLE_KEY", process.env.VITE_SUPABASE_PUBLISHABLE_KEY],
  ["SUPABASE_PUBLISHABLE_KEY", process.env.SUPABASE_PUBLISHABLE_KEY],
]) {
  const value = normalizeKey(rawValue);
  if (!value) continue;
  if (!value.startsWith("sb_publishable_")) {
    fail(`${name} must be a modern browser-safe Supabase publishable key`);
  }
  const actualSha256 = createHash("sha256").update(value).digest("hex");
  if (actualSha256 !== expectedPublishableKeySha256) {
    fail(`${name} does not match the verified VETO Supabase Pro project key`);
  }
}

for (const forbidden of [
  "VITE_SUPABASE_SECRET_KEY",
  "VITE_SUPABASE_SERVICE_ROLE_KEY",
  "VITE_SERVICE_ROLE_KEY",
]) {
  if (process.env[forbidden]) fail(`${forbidden} must never be exposed to a browser build`);
}

const hasUrlOverride = Boolean(normalizeUrl(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL));
const hasKeyOverride = Boolean(
  normalizeKey(process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY),
);

console.log(
  `VERCEL_PRODUCTION_ENV_OK: verified public Supabase config; url=${hasUrlOverride ? "env-override" : "built-in-fallback"} key=${hasKeyOverride ? "env-override" : "built-in-fallback"}`,
);
