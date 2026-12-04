import { createFileRoute } from "@tanstack/react-router";
import { verifySupabaseUser } from "@/lib/supabase-auth.server";
import { getUserPaymentOrderStatus } from "@/lib/commerce.server";
import {vetoPaymentsEnabled} from "@/lib/nowpayments.server";

/** Read-only status scoped by the verified session on each poll. This route
 * cannot acknowledge funds or grant a subscription by itself. */
export const Route = createFileRoute("/api/payments/now/status")({
  server: {
    handlers: {
      GET: async ({request}) => {
        if (!vetoPaymentsEnabled()) {
          return Response.json({ok:false,code:"PAYMENTS_DISABLED"}, {status:503,headers:{"cache-control":"no-store"}});
        }
        const user = await verifySupabaseUser(request);
        if (!user) return Response.json({ok:false,code:"AUTH_REQUIRED"},{status:401,headers:{"cache-control":"private, no-store"}});
        const orderId = new URL(request.url).searchParams.get("orderId") || "";
        if (!/^veto_pro_monthly_[0-9a-f-]{36}$/i.test(orderId)) {
          return Response.json({ok:false,code:"INVALID_ORDER_ID"},{status:400,headers:{"cache-control":"private, no-store"}});
        }
        try {
          const order = await getUserPaymentOrderStatus(user.id,orderId);
          if (!order) return Response.json({ok:false,code:"ORDER_NOT_FOUND"},{status:404,headers:{"cache-control":"private, no-store"}});
          return Response.json({ok:true,order},{headers:{"cache-control":"private, no-store"}});
        } catch {
          return Response.json({ok:false,code:"PAYMENT_STATUS_TEMPORARILY_UNAVAILABLE"},{status:503,headers:{"cache-control":"private, no-store"}});
        }
      },
    },
  },
});
