import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildVetoAuthRedirectUrl } from "../src/domain/veto-auth-redirect.ts";

const auth = readFileSync(new URL("../src/routes/auth.tsx", import.meta.url), "utf8");
const canonical = "https://veto-decision-command.vercel.app";

test("production signup and password recovery never redirect to localhost", () => {
  for (const intent of ["confirm", "recovery"]) {
    assert.equal(buildVetoAuthRedirectUrl(intent, "http://localhost:3000", "", false), `${canonical}/auth?intent=${intent}`);
    assert.equal(buildVetoAuthRedirectUrl(intent, "https://127.0.0.1:3000", "", false), `${canonical}/auth?intent=${intent}`);
    assert.equal(buildVetoAuthRedirectUrl(intent, "", "http://localhost:5173", false), `${canonical}/auth?intent=${intent}`);
    assert.equal(buildVetoAuthRedirectUrl(intent, "https://veto-decision-command.vercel.app/", "", false), `${canonical}/auth?intent=${intent}`);
  }
});

test("development allows local preview but external/insecure redirects are rejected", () => {
  assert.equal(buildVetoAuthRedirectUrl("confirm", "", "http://localhost:5173", true), "http://localhost:5173/auth?intent=confirm");
  assert.equal(buildVetoAuthRedirectUrl("confirm", "javascript:alert(1)", "", false), `${canonical}/auth?intent=confirm`);
  assert.equal(buildVetoAuthRedirectUrl("confirm", "http://example.com", "", false), `${canonical}/auth?intent=confirm`);
  assert.equal(buildVetoAuthRedirectUrl("confirm", "https://malicious.example", "", false), `${canonical}/auth?intent=confirm`);
  assert.equal(buildVetoAuthRedirectUrl("recovery", "https://veto-decision-command-git-preview.vercel.app", "", false), `${canonical}/auth?intent=recovery`);
});

test("auth screen handles both restored sessions and auth events after opening email links", () => {
  assert.match(auth, /supabase\.auth\.getSession\(\)/);
  assert.match(auth, /event === "PASSWORD_RECOVERY"/);
  assert.match(auth, /event === "SIGNED_IN"/);
  assert.match(auth, /resolveCallback\(currentIntent\(\)\)/);
  assert.match(auth, /buildVetoAuthRedirectUrl/);
  assert.match(auth, /query.get\("error_code"\)/);
  assert.match(auth, /fragment.get\("error_code"\)/);
  assert.match(auth, /setConfirmationPending\(!isRecovery\)/);
  assert.match(auth, /emailRedirectTo: redirect/);
  assert.match(auth, /redirectTo: redirect/);
});


test("existing users open sign-in and return to My VETO after login", () => {
  assert.match(auth, /const \[mode, setMode\] = useState<Mode>\("signin"\)/);
  assert.match(auth, /next \? safePrivateDestination\(next\) : "\/profile"/);
});

test("upstream Auth outages are reported separately from invalid credentials", () => {
  assert.match(auth, /code === "request_timeout"/);
  assert.match(auth, /code === "unexpected_failure"/);
  assert.match(auth, /status >= 500/);
  assert.match(auth, /code === "invalid_credentials"/);
  assert.match(auth, /Сервер входа VETO временно не отвечает/);
});
