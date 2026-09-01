import { createFileRoute } from "@tanstack/react-router";
import { createNowPayment, nowPaymentsConfigured, paymentCallbackUrl, persistPaymentCreated, VETO_PLANS, type VetoPlanId } from "@/lib/nowpayments.server";
import { verifySupabaseUser } from "@/lib/supabase-auth.server";

const ALLOWED_PAY_CURRENCIES = new Set(["usdttrc20", "usdterc20", "usdc", "btc", "eth"]);
const MAX_CHECKOUT_BODY_BYTES = 8_192;

export const Route = createFileRoute("/api/payments/now/create")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!nowPaymentsConfigured()) {
          return Response.json({ ok: false, code: "NOWPAYMENTS_NOT_CONFIGURED" }, { status: 503 });
        }
        const contentLength = Number(request.headers.get("content-length") || "0");
        if (Number.isFinite(contentLength) && contentLength > MAX_CHECKOUT_BODY_BYTES) {
          return Response.json({ ok: false, code: "REQUEST_TOO_LARGE" }, { status: 413 });
        }

        const user = await verifySupabaseUser(request);
        if (!user) return Response.json({ ok: false, code: "AUTH_REQUIRED" }, { status: 401 });

        let body: { planId?: string; payCurrency?: string };
        try { body = await request.json(); } catch { return Response.json({ ok: false, code: "INVALID_JSON" }, { status: 400 }); }
        const planId = body.planId as VetoPlanId;
        if (!planId || !(planId in VETO_PLANS)) return Response.json({ ok: false, code: "UNKNOWN_PLAN" }, { status: 400 });
        const payCurrency = (body.payCurrency || "usdttrc20").toLowerCase();
        if (!ALLOWED_PAY_CURRENCIES.has(payCurrency)) return Response.json({ ok: false, code: "UNSUPPORTED_PAY_CURRENCY" }, { status: 400 });

        try {
          const created = await createNowPayment({
            planId,
            payCurrency,
            callbackUrl: paymentCallbackUrl(),
          });
          const persistence = await persistPaymentCreated({
            orderId: created.orderId,
            planId,
            payment: created.payment,
            userId: user.id,
          });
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
