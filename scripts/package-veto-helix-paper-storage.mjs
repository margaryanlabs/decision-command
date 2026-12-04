import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const paperBaseline = Object.freeze([
  "qa-migration-20261115115126.sql",
  "qa-financial-invariants-v2-20261115124105.sql",
  "qa-operator-pilot-v3.sql",
  "qa-worker-admission-v4.sql",
  "qa-funding-ledger-v5.sql",
  "qa-funding-idempotence-v6.sql",
  "qa-chain-integrity-v7.sql",
  "qa-chain-run-head-v8.sql",
  "qa-risk-drafts-v9.sql",
  "qa-bound-risk-mandate-v10.sql",
  "qa-risk-draft-stamp-v11.sql",
  "qa-risk-accounting-head-v12.sql",
  "qa-null-safe-protocol-v12.sql",
  "qa-risk-accounting-open-equity-v13.sql",
  "qa-independent-tick-protocol-trigger-v14.sql",
  "qa-exact-paper-idempotence-v14.sql",
]);

const preflight = `BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF public.vc_billing_helix_checkout_ready() IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'HELIX_BILLING_SCHEMA_NOT_READY';
  END IF;
  IF to_regnamespace('vc_helix_private') IS NOT NULL OR EXISTS (
    SELECT 1 FROM pg_catalog.pg_class relation
    WHERE relation.relnamespace = 'public'::regnamespace
      AND left(relation.relname, 9) = 'vc_helix_'
      AND relation.relkind IN ('r', 'p', 'v', 'm')
  ) THEN
    RAISE EXCEPTION 'HELIX_PAPER_SCHEMA_ALREADY_PRESENT';
  END IF;
END $$;`;

const postflight = `DO $$
BEGIN
  IF (SELECT count(*) FROM public.vc_helix_qa_pilot_gate WHERE id AND NOT enabled) <> 1
     OR EXISTS (SELECT 1 FROM public.vc_helix_qa_pilot_invites)
     OR EXISTS (SELECT 1 FROM public.vc_helix_paper_runs) THEN
    RAISE EXCEPTION 'HELIX_PAPER_STORAGE_MUST_START_DISABLED';
  END IF;
END $$;
COMMIT;`;

export async function packageHelixPaperStorage() {
  const files = [...paperBaseline, "qa-portfolio-entry-budget-v15.sql", "production-paper-access.sql"];
  const sources = await Promise.all(files.map(async (file) => {
    const contents = await readFile(new URL(`../review/helix/${file}`, import.meta.url), "utf8");
    const body = file === "qa-portfolio-entry-budget-v15.sql"
      ? contents.replace(/^BEGIN;$/m, "").replace(/\nCOMMIT;\s*$/i, "")
      : contents;
    assert.doesNotMatch(body, /^\s*(?:begin|commit|rollback);/im, `Unexpected transaction boundary in ${file}`);
    return `-- Source: review/helix/${file}\n${body.trim()}`;
  }));

  return [preflight, ...sources, postflight].join("\n\n") + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(await packageHelixPaperStorage());
}
