import { createFileRoute } from "@tanstack/react-router";
import { attemptVetoOneDelivery, verifyVetoDispatchSecret } from "@/lib/veto-one-delivery.server";
const h={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
/**
 * INTERNAL one-job dispatch hook. No schedule, no public bulk endpoint, no
 * Telegram messages until independently gated future launch approval.
 */
export const Route=createFileRoute("/api/telegram/delivery")({
  server:{handlers:{
    POST:async({request})=>{
      if(process.env.VETO_ONE_DELIVERY_ENABLED!=="true")
        return Response.json({ok:false,code:"DELIVERY_DISABLED"},{status:503,headers:h});
      if(!verifyVetoDispatchSecret(
        request.headers.get("x-veto-delivery-secret"),
        process.env.VETO_ONE_DELIVERY_DISPATCH_SECRET,
      ))return Response.json({ok:false,code:"UNAUTHORIZED"},{status:403,headers:h});
      if(request.headers.get("content-length") && Number(request.headers.get("content-length"))>0)
        return Response.json({ok:false,code:"BODY_NOT_ACCEPTED"},{status:400,headers:h});
      const response=await attemptVetoOneDelivery();
      return Response.json({ok:response.dispatched,code:response.code},{
        status:response.code==="DELIVERY_UNAVAILABLE"?503:200,headers:h,
      });
    },
  }},
});
