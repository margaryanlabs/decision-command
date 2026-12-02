import {createFileRoute,Navigate} from "@tanstack/react-router";
import {VetoChartsAccountPage} from "@/components/charts/veto-charts-account";
export const Route=createFileRoute("/login")({
 head:()=>({meta:[{title:"VETO Charts — Email Login"}]}),
 component:Login,
});
function Login(){
 if(import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]!=="true")
   return <Navigate to="/auth" replace/>;
 return <VetoChartsAccountPage initialMode="login"/>;
}
