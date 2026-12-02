import { createFileRoute } from "@tanstack/react-router";
import { persistPaymentIpn, verifyNowPaymentsIpn, vetoPaymentsEnabled } from "@/lib/nowpayments.server";
import { grantFinishedNowPaymentEntitlement } from "@/lib/commerce.server";

export const Route = createFileRoute("/api/payments/now/ipn")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!vetoPaymentsEnabled()) {
          return Response.json({ok:false,code:"PAYMENTS_DISABLED"}, {status:503});
        }
        let payload: Record<string, unknown>;
        try { payload = await request.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
        const signature = request.headers.get("x-nowpayments-sig");
        if (!verifyNowPaymentsIpn(payload, signature)) {
          console.warn("Rejected NOWPayments IPN with invalid signature");
          return Response.json({ ok: false, code: "INVALID_SIGNATURE" }, { status: 401 });
        }
        try {
          const event = await persistPaymentIpn(payload);
          const entitlement = event.status === "finished"
            ? await grantFinishedNowPaymentEntitlement(event.orderId)
            : { granted: false as const, reason: "PAYMENT_NOT_FINISHED" };
          return Response.json({ ok: true, status: event.status, entitlement });
        } catch (error) {
          console.error("NOWPayments IPN persistence failed", error);
          return Response.json({ ok: false, code: "IPN_PERSISTENCE_FAILED" }, { status: 500 });
        }
      },
    },
  },
});
