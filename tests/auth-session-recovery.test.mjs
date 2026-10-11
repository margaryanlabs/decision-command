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
