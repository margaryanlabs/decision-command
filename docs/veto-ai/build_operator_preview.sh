#!/usr/bin/env bash
# Operator QA only; full shared release gate remains HOLD.
set -euo pipefail
test "${VITE_DEPLOY_ENV:-}" = "ai-operator-preview"
test "${VITE_VETO_CHARTS_PRODUCT_SITE:-}" = "true"
test "${VITE_VETO_CHARTS_SUPABASE_URL:-}" = "https://zomtqhwbkzvgbaxfzxvs.supabase.co"
[[ "${VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:-}" =~ ^sb_publishable_[A-Za-z0-9_-]+$ ]]
test "$(git rev-parse HEAD)" = "$RENDER_GIT_COMMIT"
qa_home=$(mktemp -d)
trap 'rm -rf "$qa_home"' EXIT
safe() { env -i PATH="$PATH" HOME="$qa_home" CI=true "$@"; }
safe npm ci --no-audit --no-fund
safe npm run typecheck
safe npm run typecheck:charts
safe npm run test:synapse-gateway
safe node --experimental-strip-types --test tests/veto-ai-rc-gateway.integration.mjs tests/veto-ai-dialogue.test.mjs tests/veto-ai-dialogue-history.test.mjs tests/veto-ai-verified-candles.test.mjs tests/veto-ai-research-visuals.test.mjs tests/veto-ai-memory-checkpoint.test.mjs
# Build only with browser-safe public configuration, never the internal token.
safe VITE_VETO_CHARTS_PRODUCT_SITE=true VITE_DEPLOY_ENV=ai-operator-preview VITE_GIT_SHA="$RENDER_GIT_COMMIT" VITE_VETO_CHARTS_SUPABASE_URL="$VITE_VETO_CHARTS_SUPABASE_URL" VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY="$VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY" npm --ignore-scripts run build
test -f .output/server/index.mjs
safe node --test docs/veto-ai/operator-preview-server.test.mjs
# Exercise the actual compiled SSR and gateway with a fixture identity only.
safe VITE_VETO_CHARTS_SUPABASE_URL="$VITE_VETO_CHARTS_SUPABASE_URL" VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY="$VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY" node docs/veto-ai/operator-preview-built-smoke.mjs
printf 'VETO_AI_OPERATOR_PREVIEW_BUILD_PASS sha=%s shared_release_gate=HOLD\n' "$RENDER_GIT_COMMIT"
