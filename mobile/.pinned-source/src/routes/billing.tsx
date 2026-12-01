import {createFileRoute,Navigate} from "@tanstack/react-router";
import {VetoChartsBillingCheckout} from "@/components/charts/veto-charts-billing-checkout";
export const Route=createFileRoute("/billing")({
 head:()=>({meta:[
  {title:"VETO Charts · Secure Membership Checkout"},
  {name:"robots",content:"noindex,nofollow"},
 ]}),
 component:BillingByProduct,
});
function BillingByProduct(){
 return import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true"
  ?<VetoChartsBillingCheckout/>:<Navigate to="/pricing" replace/>;
}
