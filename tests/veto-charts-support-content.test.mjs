import test from "node:test";
import assert from "node:assert/strict";
import { searchSupportArticles, supportArticles } from "../src/components/charts/support/veto-support-content.ts";
import { safeAuthReturn } from "../src/domain/veto-charts-account-route.ts";

test("the support library has stable article links and bilingual answers", () => {
  assert.equal(new Set(supportArticles.map(article => article.id)).size, supportArticles.length);
  for (const article of supportArticles) {
    assert.ok(article.title.en && article.title.ru && article.answer.en && article.answer.ru);
    if (article.action) assert.match(article.action.href, /^\/(?!\/)/);
  }
});

test("support search retrieves answers in both languages with an honest empty state", () => {
  assert.equal(searchSupportArticles("WAIT", "en")[0].id, "wait-evidence");
  assert.equal(searchSupportArticles("оплатил счёт", "ru")[0].id, "pending-payment");
  assert.equal(searchSupportArticles("код подтверждения", "ru")[0].id, "email-code");
  assert.deepEqual(searchSupportArticles("x0mukqhzz", "en"), []);
  assert.equal(searchSupportArticles("", "en").length, supportArticles.length);
});

test("post-auth navigation permits only the support inbox and preserves valid billing returns", () => {
  const target = path => safeAuthReturn("/login", "?" + new URLSearchParams({ returnTo: path }));
  assert.equal(target("/support?view=requests"), "/support?view=requests");
  assert.equal(target("/support?view=queue"), "/account");
  assert.equal(target("/support?view=requests&next=%2F%2Fother.test"), "/account");
  assert.equal(target("//other.test/support?view=requests"), "/account");
  assert.equal(target("/billing?plan=PRO&cycle=annual"), "/billing?plan=PRO&cycle=annual");
});
