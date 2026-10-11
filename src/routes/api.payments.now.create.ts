import { createFileRoute } from "@tanstack/react-router";
import { createNowPayment, nowPaymentsConfigured, nowPaymentsIpnConfigured, persistPaymentCreated, VETO_PLANS, type VetoPlanId } from "@/lib/nowpayments.server";
import { verifySupabaseUser } from "@/lib/supabase-auth.server";
import { commercePersistenceConfigured } from "@/lib/commerce.server";

const ALLOWED_PAY_CURRENCIES = new Set(["usdttrc20", "usdterc20", "usdc", "btc", "eth"]);

export const Route = createFileRoute("/api/payments/now/create")({
  server: {
    handlers: {
      GET: async () => Response.json({ok:true,ready:nowPaymentsConfigured() && nowPaymentsIpnConfigured() && commercePersistenceConfigured()},{headers:{"cache-control":"no-store"}}),
      POST: async ({ request }) => {
        if (!nowPaymentsConfigured() || !nowPaymentsIpnConfigured() || !commercePersistenceConfigured()) {
          return Response.json({ ok: false, code: "NOWPAYMENTS_NOT_CONFIGURED" }, { status: 503 });
        }
        const user = await verifySupabaseUser(request);
        if (!user) return Response.json({ ok: false, code: "AUTH_REQUIRED" }, { status: 401 });

        let body: { planId?: string; payCurrency?: string };
        try { body = await request.json(); } catch { return Response.json({ ok: false, code: "INVALID_JSON" }, { status: 400 }); }
        const planId = body.planId as VetoPlanId;
        if (!planId || !(planId in VETO_PLANS)) return Response.json({ ok: false, code: "UNKNOWN_PLAN" }, { status: 400 });
        const payCurrency = (body.payCurrency || "usdttrc20").toLowerCase();
        if (!ALLOWED_PAY_CURRENCIES.has(payCurrency)) return Response.json({ ok: false, code: "UNSUPPORTED_PAY_CURRENCY" }, { status: 400 });

        const origin = new URL(request.url).origin;
        try {
          const created = await createNowPayment({
            planId,
            payCurrency,
            callbackUrl: `${origin}/api/payments/now/ipn`,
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
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.error("NOWPayments create failed", message);
          return Response.json({ ok: false, code: message.startsWith("NOWPAYMENTS_API_ERROR") ? "PROVIDER_ERROR" : "PAYMENT_CREATE_FAILED" }, { status: 502 });
        }
      },
    },
  },
});
