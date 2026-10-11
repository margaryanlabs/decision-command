import {useQuery} from "@tanstack/react-query";
import {Link} from "@tanstack/react-router";
import {Crown, LockKeyhole, ShieldCheck, ShieldQuestion} from "lucide-react";
import {useVetoSession} from "@/data/auth/use-veto-session";
import {useI18n} from "@/lib/i18n";
import "./plan-access-badge.css";

type ActiveEntitlement={plan_id:string;expires_at:string;source_provider:string};
type AccessResponse={ok?:boolean;entitlements?:ActiveEntitlement[];code?:string};
export type AccessLevel="SIGNED_OUT"|"CHECKING"|"PUBLIC"|"PRO"|"UNKNOWN";
/** A private login is not proof of a paid subscription. The authoritative
 * source is the existing server endpoint backed by confirmed entitlements.
 * Errors must never be interpreted as either PRO or a verifiable FREE tier.
 */
export function usePlanAccess():{level:AccessLevel;expiresAt:string|null}{
  const auth=useVetoSession();
  const token=auth.session?.access_token;
  const status=useQuery({
    queryKey:["veto-access-entitlements",auth.user?.id,Boolean(token)],
    enabled:Boolean(token)&&!auth.loading,
    staleTime:30_000,
    refetchInterval:60_000,
    retry:1,
    queryFn:async({signal})=>{
      const r=await fetch("/api/entitlements",{signal,headers:{authorization:`Bearer ${token}`}});
      const payload=await r.json() as AccessResponse;
      if(!r.ok||!payload.ok||!Array.isArray(payload.entitlements))throw Error(payload.code??"ENTITLEMENTS_UNAVAILABLE");
      return payload.entitlements;
    },
  });
  if(auth.loading)return {level:"CHECKING",expiresAt:null};
  if(!auth.authenticated)return {level:"SIGNED_OUT",expiresAt:null};
  if(status.isPending)return {level:"CHECKING",expiresAt:null};
  if(status.isError||!status.data)return {level:"UNKNOWN",expiresAt:null};
  const pro=status.data.find(e=>e.plan_id==="pro_monthly"&&Date.parse(e.expires_at)>Date.now());
  return pro?{level:"PRO",expiresAt:pro.expires_at}:{level:"PUBLIC",expiresAt:null};
}
export function PlanAccessBadge({compact=false}:{compact?:boolean}){
  const {locale}=useI18n(),ru=locale==="ru";
  const {level}=usePlanAccess();
  const Icon=level==="PRO"?Crown:
    level==="PUBLIC"?ShieldCheck:
    level==="SIGNED_OUT"?LockKeyhole:ShieldQuestion;
  const label=level==="PRO"?(ru?"PRO подтверждён":"PRO verified"):
    level==="PUBLIC"?(ru?"Бесплатный доступ":"Public access"):
    level==="SIGNED_OUT"?(ru?"Войти":"Sign in"):
    level==="UNKNOWN"?(ru?"Не удалось проверить тариф":"Plan not verified"):
    ru?"Проверка тарифа":"Checking plan";
  const to=level==="SIGNED_OUT"?"/auth":"/pricing";
  return <Link to={to} title={ru?"Подписка подтверждается только сервером":"Paid access must be verified by the server"} className={"veto-access-badge"+(compact?" veto-access-badge--compact":"")} data-level={level}>
    <Icon size={14}/><span>{label}</span>
  </Link>;
}
