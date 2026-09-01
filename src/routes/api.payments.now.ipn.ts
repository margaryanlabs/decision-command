import { createFileRoute } from "@tanstack/react-router";
import { persistPaymentIpn, verifyNowPaymentWithProvider, verifyNowPaymentsIpn } from "@/lib/nowpayments.server";
import { grantFinishedNowPaymentEntitlement, revokeNowPaymentEntitlement } from "@/lib/commerce.server";

const MAX_IPN_BODY_BYTES = 65_536;

export const Route = createFileRoute("/api/payments/now/ipn")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const contentLength = Number(request.headers.get("content-length") || "0");
        if (Number.isFinite(contentLength) && contentLength > MAX_IPN_BODY_BYTES) {
          return Response.json({ ok: false, code: "REQUEST_TOO_LARGE" }, { status: 413 });
        }

        let payload: Record<string, unknown>;
        try { payload = await request.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
        const signature = request.headers.get("x-nowpayments-sig");
        if (!verifyNowPaymentsIpn(payload, signature)) {
          console.warn("Rejected NOWPayments IPN with invalid signature");
          return Response.json({ ok: false, code: "INVALID_SIGNATURE" }, { status: 401 });
        }

        try {
          // A valid signature authenticates the callback, but entitlement authority comes
          // from a fresh server-to-server read of the payment from NOWPayments.
          const verifiedPayment = await verifyNowPaymentWithProvider(payload);
          const event = await persistPaymentIpn(verifiedPayment);

          let entitlement: { granted?: false; revoked?: true; reason?: string; expiresAt?: string } = {
            granted: false,
            reason: "PAYMENT_NOT_FINISHED",
          };
          if (event.status === "finished") {
            entitlement = await grantFinishedNowPaymentEntitlement(verifiedPayment);
          } else if (event.status === "refunded") {
            entitlement = await revokeNowPaymentEntitlement(event.orderId);
          }

          return Response.json({ ok: true, status: event.status, entitlement });
        } catch (error) {
          console.error("NOWPayments IPN verification/persistence failed", error);
          return Response.json({ ok: false, code: "IPN_VERIFICATION_FAILED" }, { status: 500 });
        }
      },
    },
  },
});
