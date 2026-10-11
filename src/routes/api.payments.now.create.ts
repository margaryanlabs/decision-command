import { createFileRoute } from "@tanstack/react-router";
import { createNowPayment, nowPaymentsCallbackUrl, nowPaymentsConfigured, vetoPaymentsEnabled, nowPaymentsIpnConfigured, persistPaymentCreated, VETO_PLANS, type VetoPlanId } from "@/lib/nowpayments.server";
import { verifySupabaseUser } from "@/lib/supabase-auth.server";
import { commercePersistenceConfigured, getActiveEntitlements, verifyCommerceStorageReady } from "@/lib/commerce.server";

const ALLOWED_PAY_CURRENCIES = new Set(["usdttrc20", "usdterc20", "usdc", "btc", "eth"]);

export const Route = createFileRoute("/api/payments/now/create")({
  server: {
    handlers: {
      GET: async () => { const configured=vetoPaymentsEnabled() && nowPaymentsConfigured() && nowPaymentsIpnConfigured() && commercePersistenceConfigured() && nowPaymentsCallbackUrl() !== null; const ready=configured && await verifyCommerceStorageReady(); return Response.json({ok:true,ready},{headers:{"cache-control":"no-store"}}); },
      POST: async ({ request }) => {
        if (!vetoPaymentsEnabled() || !nowPaymentsConfigured() || !nowPaymentsIpnConfigured() || !commercePersistenceConfigured() || !nowPaymentsCallbackUrl()) {
          return Response.json({ ok: false, code: "NOWPAYMENTS_NOT_CONFIGURED" }, { status: 503 });
        }
        // Real DB probe BEFORE provider invoice creation: no orphan payment
        // addresses if tables, grants or the database itself are unavailable.
        if (!await verifyCommerceStorageReady()) {
          return Response.json({ ok: false, code: "COMMERCE_STORAGE_UNAVAILABLE" }, { status: 503, headers: { "cache-control": "no-store" } });
        }
        const user = await verifySupabaseUser(request);
        if (!user) return Response.json({ ok: false, code: "AUTH_REQUIRED" }, { status: 401 });

        let body: { planId?: string; payCurrency?: string };
        try { body = await request.json(); } catch { return Response.json({ ok: false, code: "INVALID_JSON" }, { status: 400 }); }
        const planId = body.planId as VetoPlanId;
        if (!planId || !(planId in VETO_PLANS)) return Response.json({ ok: false, code: "UNKNOWN_PLAN" }, { status: 400 });
        const payCurrency = (body.payCurrency || "usdttrc20").toLowerCase();
        if (!ALLOWED_PAY_CURRENCIES.has(payCurrency)) return Response.json({ ok: false, code: "UNSUPPORTED_PAY_CURRENCY" }, { status: 400 });

        // An already subscribed account must not be charged again simply
        // because a stale browser or a direct POST bypassed the UI.
        try {
          const entitlements = await getActiveEntitlements(user.id);
          if (entitlements.some((e) => e.plan_id === "pro_monthly" && Date.parse(e.expires_at) > Date.now())) {
            return Response.json({ ok: false, code: "ALREADY_PRO" }, { status: 409, headers: { "cache-control": "no-store" } });
          }
        } catch {
          return Response.json({ ok: false, code: "ENTITLEMENT_VERIFICATION_UNAVAILABLE" }, { status: 503, headers: { "cache-control": "no-store" } });
        }

        try {
          const callbackUrl = nowPaymentsCallbackUrl();
          if (!callbackUrl) return Response.json({ ok: false, code: "PAYMENT_CALLBACK_NOT_CONFIGURED" }, { status: 503 });
          const created = await createNowPayment({
            planId,
            payCurrency,
            callbackUrl,
          });
          const persistence = await persistPaymentCreated({
            orderId: created.orderId,
            planId,
            payment: created.payment,
            userId: user.id,
          });
          // If the order is not retained, never return a payment address to
          // the customer: there is no safe path to the paid entitlement.
          if (!persistence.persisted) throw new Error("PAYMENT_ORDER_NOT_PERSISTED");
          return Response.json({
            ok: true,
            provider: "NOWPAYMENTS",
            orderId: created.orderId,
            plan: created.plan,
            payment: created.payment,
            persistence,
          }, { headers: { "cache-control": "private, no-store" } });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.error("NOWPayments create failed", message);
          return Response.json({ ok: false, code: message.startsWith("NOWPAYMENTS_API_ERROR") ? "PROVIDER_ERROR" : "PAYMENT_CREATE_FAILED" }, { status: 502 });
        }
      },
    },
  },
});
