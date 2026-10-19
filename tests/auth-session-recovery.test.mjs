import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const file = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("private auth restoration cannot trap the user in an endless spinner", () => {
  const auth = file("src/data/auth/use-veto-session.ts");
  const shell = file("src/routes/_shell.tsx");
  assert.match(auth, /setTimeout\(\(\) => \{/);
  assert.match(auth, /12_000/);
  assert.match(auth, /RESTORE_TIMEOUT/);
  assert.match(auth, /RESTORE_FAILED/);
  assert.match(auth, /\.catch\(\(\) => \{/);
  assert.match(auth, /TOKEN_REFRESHED/);
  assert.match(auth, /SIGNED_OUT/);
  assert.match(shell, /if \(auth\.issue\)/);
  assert.match(shell, /onClick=\{auth\.retry\}/);
  assert.match(shell, /safePrivateDestination\(pathname\)/);
  assert.ok(shell.indexOf("if (auth.issue)") < shell.indexOf("if (!auth.authenticated)"),
    "Failed session recovery must have an actionable state before the guest gateway");
});

test("session errors do not grant access or clear stored credentials automatically", () => {
  const auth = file("src/data/auth/use-veto-session.ts");
  assert.match(auth, /setSession\(null\)/);
  assert.match(auth, /authenticated: Boolean\(session\?\.user\)/);
  assert.doesNotMatch(auth, /localStorage\.clear|removeItem\(|auth\.signOut\(\).*catch/);
});

test("VETO private shell uses ONE Supabase session restoration for its navigation and access gate", () => {
  const shell = file("src/routes/_shell.tsx");
  const app = file("src/components/shell/app-shell.tsx");
  const provider = file("src/components/system/veto-shell-session.tsx");
  const auth = file("src/data/auth/use-veto-session.ts");
  assert.match(shell, /<VetoShellSessionProvider><AppShell><PrivateWorkspaceBoundary/);
  assert.match(shell, /const auth = useVetoShellSession\(\)/);
  assert.match(app, /const auth = useVetoShellSession\(\)/);
  assert.doesNotMatch(app, /useVetoSession\(\)/);
  assert.match(provider, /const session = useVetoSession\(\)/);
  assert.equal((provider.match(/const session = useVetoSession\(\)/g) || []).length, 1);
  assert.ok(auth.indexOf("client.auth.getSession()") < auth.indexOf("client.auth.onAuthStateChange("),
    "avoid registering onAuthStateChange concurrently with Supabase token initialization");
  assert.match(auth, /event === "INITIAL_SESSION"/);
  assert.match(auth, /clearTimeout\(timeout\)/);
  assert.match(auth, /listener\?\.unsubscribe\(\)/);
});

test("a stalled private session offers immediate sign-in and never bypasses authorization", () => {
  const shell = file("src/routes/_shell.tsx");
  const auth = file("src/data/auth/use-veto-session.ts");
  assert.match(shell, /if \(auth.loading\)/);
  assert.match(shell, /"Перейти ко входу"/);
  assert.match(shell, /search=\{\{ mode: "signin", next: safePrivateDestination\(pathname\) \}\}/);
  assert.match(shell, /"Публичные рынки"/);
  assert.match(shell, /if \(auth.issue\)/);
  assert.match(shell, /if \(!auth.authenticated\)/);
  assert.match(auth, /setIssue\("RESTORE_TIMEOUT"\)/);
  assert.doesNotMatch(auth, /localStorage\.clear\(\)|removeItem\(/);
});

test("ordinary password sign-in never invokes a second stale-session refresh", () => {
  const page = file("src/routes/auth.tsx");
  const effect = page.slice(page.indexOf("const callbackIntent ="),
    page.indexOf("const authRedirectUrl ="));
  assert.match(effect, /callbackIntent !== "confirm" && callbackIntent !== "recovery"/);
  assert.ok(effect.indexOf('if (callbackIntent !== "confirm"') <
    effect.indexOf("supabase.auth.getSession()"),
    "only confirmation and password-recovery callbacks may restore prior sessions");
  assert.match(page, /await supabase\.auth\.signInWithPassword\(\{ email, password \}\)/);
  assert.match(page, /if \(code === "request_timeout" \|\| code === "unexpected_failure" \|\| status >= 500\)/);
  assert.match(page, /next \? safePrivateDestination\(next\)/);
});
