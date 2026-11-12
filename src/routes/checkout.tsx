import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { CheckCircle2, Copy, Loader2, ShieldCheck } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { PlanAccessBadge, usePlanAccess } from "@/components/system/plan-access-badge";

export const Route = createFileRoute("/checkout")({
  head: () => ({ meta: [{ title: "VETO PRO — Crypto checkout" }] }),
  component: CheckoutByProduct,
});

type PaymentResponse = {
  ok: boolean;
  code?: string;
  orderId?: string;
  plan?: { priceUsd: number; label: string };
  payment?: { payment_id: string | number; payment_status: string; pay_address?: string; pay_amount?: number; pay_currency?: string };
};

function CheckoutByProduct() {
  if (import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true") {
    return <Navigate to="/pricing" replace />;
  }
  return <CheckoutPage />;
}

function CheckoutPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const access=usePlanAccess();
  const gateway=useQuery({queryKey:["veto-checkout-readiness"],staleTime:30_000,retry:1,queryFn:async({signal})=>{
    const response=await fetch("/api/payments/now/create",{signal});
    if(!response.ok)throw new Error("PAYMENT_GATEWAY_UNAVAILABLE");
    return await response.json() as {ok:boolean;ready:boolean};
  }});
  const checkoutReady=gateway.data?.ok===true&&gateway.data.ready===true;
  const alreadyPro=access.level==="PRO";
  const canCreatePayment=checkoutReady && access.level === "PUBLIC";
  const customerSignedOut=access.level === "SIGNED_OUT";
  const planUnknown=access.level === "UNKNOWN" || access.level === "CHECKING";
  const [currency, setCurrency] = useState("usdttrc20");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<PaymentResponse>();
  // Poll only our own JWT-scoped stored order. This never creates payments,
  // and does not confuse a provider "finished" message with paid access.
  const paymentStatus=useQuery<{ok:true;order:{orderId:string;status:string;proVerified:boolean;expiresAt:string|null}}>({
    queryKey:["veto-customer-order-status",result?.orderId],
    enabled:Boolean(result?.orderId && supabase),
    retry:1,
    refetchInterval:(query)=>{
      const order=query.state.data?.order;
      return order?.proVerified || ["failed","expired","refunded"].includes(order?.status ?? "") ? false : 15_000;
    },
    queryFn:async({signal})=>{
      const session=await supabase?.auth.getSession();
      const token=session?.data.session?.access_token;
      if(!token)throw new Error("AUTH_REQUIRED");
      const response=await fetch("/api/payments/now/status?"+new URLSearchParams({orderId:result!.orderId!}),{
        signal,headers:{authorization:`Bearer ${token}`},
      });
      const data=await response.json() as {ok:boolean;order?:{orderId:string;status:string;proVerified:boolean;expiresAt:string|null};code?:string};
      if(!response.ok||!data.ok||!data.order)throw new Error(data.code??"PAYMENT_STATUS_NOT_VERIFIED");
      return data as {ok:true;order:{orderId:string;status:string;proVerified:boolean;expiresAt:string|null}};
    },
  });


  async function createPayment() {
    if (!canCreatePayment || alreadyPro) return;
    setLoading(true); setError(undefined);
    try {
      const session = await supabase?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (!token) { window.location.href = "/auth"; return; }
      const response = await fetch("/api/payments/now/create", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ planId: "pro_monthly", payCurrency: currency }),
      });
      const data = await response.json() as PaymentResponse;
      if (!response.ok || !data.ok) throw new Error(data.code || "PAYMENT_CREATE_FAILED");
      setResult(data);
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : String(cause);
      setError(code === "NOWPAYMENTS_NOT_CONFIGURED" ? (ru ? "Оплата сейчас недоступна. Платёжный шлюз не настроен; не отправляйте деньги по сторонним реквизитам." : "Checkout is unavailable. The verified payment gateway is not configured; do not transfer funds to external addresses.") : code);
    } finally { setLoading(false); }
  }

  const p = result?.payment;
  return <main className="veto-checkout-page min-h-screen bg-[#050608] text-foreground"><PublicNav/><section className="mx-auto max-w-3xl px-5 py-16 sm:px-8">
    <div className="veto-eyebrow">VETO / VERIFIED COMMERCIAL ACCESS</div>
    <div className="mt-4"><PlanAccessBadge/></div>
    <h1 className="mt-5 text-4xl font-semibold tracking-[-.05em] sm:text-6xl">{ru ? "Откройте полный контур VETO PRO." : "Unlock the full VETO PRO decision loop."}</h1>
    <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground">{ru ? "VETO PRO: $99 за 30 дней. После подтверждённого finished IPN открывается приватный decision workspace с deep evidence, portfolio context, Decision Memory и VETO Agent paper execution." : "VETO PRO: $99 for 30 days. A verified finished IPN unlocks the private decision workspace with deep evidence, portfolio context, Decision Memory and VETO Agent paper execution."}</p>

    <div className="mt-7 grid gap-3 sm:grid-cols-3" aria-label={ru ? "Этапы подключения" : "Enrollment steps"}>
      <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><span className="text-[10px] font-bold tracking-[.12em] text-[#ffb39f]">01 / ACCOUNT</span><p className="mt-2 text-xs leading-5 text-[#c4cdd5]">{ru ? "Регистрация и подтверждение почты" : "Register and verify your email"}</p></div>
      <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><span className="text-[10px] font-bold tracking-[.12em] text-[#ffb39f]">02 / PAYMENT</span><p className="mt-2 text-xs leading-5 text-[#c4cdd5]">{ru ? "Оплата только через подтверждённый шлюз" : "Pay only through the verified gateway"}</p></div>
      <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><span className="text-[10px] font-bold tracking-[.12em] text-[#ffb39f]">03 / ACCESS</span><p className="mt-2 text-xs leading-5 text-[#c4cdd5]">{ru ? "PRO включается после серверной проверки" : "PRO opens after server verification"}</p></div>
    </div>

    <div role="note" className="mt-8 rounded-xl border border-[#f2b27c]/25 bg-[#f2b27c]/[.04] p-4 text-sm leading-6 text-[#e7c6a4]">
      {ru?"Оформление PRO зависит от подключения NOWPayments, защищённого подтверждения платежа и сохранения подписки в базе. Регистрация аккаунта сама по себе не открывает PRO. Если платёжный шлюз ещё не готов, VETO не должен предлагать перевод денег.":"PRO requires a configured payment provider, signed payment confirmation and database entitlement. Registering an account is not a paid subscription. If the gateway is not ready, no funds should be sent."}
    </div>
    <div className="mt-10 rounded-3xl border border-white/[.08] bg-white/[.025] p-6 sm:p-8">
      {!p ? <>
        <div className="flex items-center justify-between gap-4"><div><div className="text-xs text-muted-foreground">VETO PRO · 30 DAYS</div><div className="mt-2 text-4xl font-semibold">$99</div></div><ShieldCheck className="size-8 text-primary"/></div>
        <div className="mt-6">
          <div className="text-[10px] font-bold uppercase tracking-[.14em] text-muted-foreground">{ru ? "Что открывается" : "What you unlock"}</div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {(ru
              ? ["Deep Evidence + Kronos", "Private risk policy", "Portfolio-aware admission", "Decision Memory + Replay", "Decision Alerts", "VETO Agent · paper execution"]
              : ["Deep Evidence + Kronos", "Private risk policy", "Portfolio-aware admission", "Decision Memory + Replay", "Decision Alerts", "VETO Agent · paper execution"]
            ).map((item) => (
              <div key={item} className="flex items-center gap-2 rounded-xl border border-white/[.07] bg-black/15 px-3 py-2.5 text-xs">
                <CheckCircle2 className="size-3.5 shrink-0 text-pos" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
        <label className="mt-7 block text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">{ru ? "Валюта оплаты" : "Pay currency"}</label>
        <select value={currency} onChange={(e)=>setCurrency(e.target.value)} className="mt-2 w-full rounded-xl border border-white/[.09] bg-[#0b0d10] px-4 py-3 text-sm">
          <option value="usdttrc20">USDT · TRC20</option><option value="usdterc20">USDT · ERC20</option><option value="usdc">USDC</option><option value="btc">BTC</option><option value="eth">ETH</option>
        </select>
        {error ? <div className="mt-4 rounded-xl border border-neg/20 bg-neg/[.05] p-3 text-xs text-neg">{error}</div> : null}
        {!canCreatePayment ? <div role="status" aria-live="polite" className="mt-4 rounded-xl border border-[#f3b38b]/25 bg-[#f3b38b]/[.04] p-4 text-sm leading-6 text-[#f0c0a1]">
          {alreadyPro ? (ru ? "Ваша подписка PRO подтверждена. Не оплачивайте повторно." : "Your PRO subscription is verified. Do not pay again.")
            : !checkoutReady ? (ru ? "Продажи PRO ещё не активированы: платёжный провайдер, IPN и защищённая запись подписки должны быть готовы. Пожалуйста, не отправляйте средства по сторонним реквизитам." : "PRO payments are not accepting funds yet. Merchant processing, signed IPN and durable entitlements must be ready first. Never send funds to third-party addresses.")
            : customerSignedOut ? (ru ? "Сначала создайте аккаунт или войдите, чтобы платёж был привязан именно к вам." : "Create an account or sign in before paying so the order belongs to you.")
            : planUnknown ? (ru ? "Не удалось подтвердить ваш текущий тариф. Мы не позволим оплатить повторно, пока проверка недоступна." : "Your current plan cannot be verified. Checkout stays locked to prevent accidental duplicate charges.")
            : (ru ? "Проверяем возможность безопасной оплаты." : "Verifying safe checkout availability.")}
        </div> : null}
        {customerSignedOut ? <Link to="/auth" className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#ff9c81]/30 px-4 text-sm font-semibold text-[#ffad98]">{ru ? "Создать бесплатный аккаунт" : "Create a free account"}</Link> : null}
        {!checkoutReady ? <Link to="/live" className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-white/15 px-4 text-sm font-semibold text-[#c4cdd7]">{ru ? "Смотреть рынки бесплатно" : "Explore free market intelligence"}</Link> : null}
        <button type="button" onClick={createPayment} disabled={loading||!canCreatePayment} className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-45">{loading ? <Loader2 className="size-4 animate-spin"/> : null}{ru ? "Создать защищённый крипто-платёж" : "Create verified crypto payment"}</button>
      </> : <>
        <div className="flex items-center gap-2 text-pos"><CheckCircle2 className="size-5"/><span className="text-sm font-semibold">{ru ? "Платёж создан" : "Payment created"}</span></div>
        <div className="mt-7 grid gap-4 sm:grid-cols-2"><Info label={ru?"Отправить":"Send"} value={`${p.pay_amount ?? "—"} ${(p.pay_currency || "").toUpperCase()}`}/><Info label={ru?"Статус":"Status"} value={p.payment_status}/></div>
        <div className="mt-4 rounded-2xl border border-white/[.08] bg-black/20 p-4"><div className="text-[10px] uppercase tracking-[.12em] text-muted-foreground">{ru?"Адрес оплаты":"Payment address"}</div><div className="mt-2 break-all font-mono text-xs">{p.pay_address || "—"}</div>{p.pay_address ? <button onClick={()=>navigator.clipboard.writeText(p.pay_address!)} className="mt-3 inline-flex items-center gap-2 text-xs text-primary"><Copy className="size-3"/>{ru?"Скопировать":"Copy"}</button> : null}</div>
        <div className="mt-5 rounded-xl border border-white/[.12] bg-black/20 p-4" role="status" aria-live="polite">
          <div className="text-[10px] font-bold tracking-[.12em] text-[#ffb29a]">{ru ? "ПОДТВЕРЖДЕНИЕ ПОДПИСКИ" : "VERIFIED SUBSCRIPTION STATUS"}</div>
          <strong className="mt-2 block text-sm text-white">{paymentStatus.data?.order.proVerified
            ? (ru ? "PRO активирован — подтверждено сервером" : "PRO enabled — server verified")
            : paymentStatus.isError ? (ru ? "Статус временно недоступен — не платите повторно" : "Status temporarily unavailable — do not pay again")
            : ["failed","expired","refunded"].includes(paymentStatus.data?.order.status??"")
              ? (ru ? "Платёж не завершён — повторная отправка запрещена" : "Payment not completed — do not resend funds")
              : (ru ? "Ожидание подтверждения NOWPayments и записи доступа" : "Waiting for NOWPayments and durable entitlement")}</strong>
          <p className="mt-2 text-xs text-[#aab7c0]">
            {ru ? "Номер заказа" : "Order"}: {result?.orderId || "—"}
            {paymentStatus.data?.order.status ? " · " + paymentStatus.data.order.status.toUpperCase() : ""}
          </p>
          {paymentStatus.data?.order.proVerified ? <Link to="/app" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground">{ru ? "Открыть Мой VETO" : "Open My VETO"}</Link> : null}
        </div>
        <p className="mt-4 text-xs leading-6 text-muted-foreground">{ru ? "Подписка активируется только после подписанного уведомления провайдера и успешной проверки заказа. Не отправляйте средства повторно без подтверждения." : "Your subscription activates only after a signed provider notification and confirmed durable order. Never resend funds without verification."}</p>
      </>}
    </div>
    <Link to="/live" className="mt-6 inline-flex text-sm font-semibold text-primary">← VETO LIVE</Link>
  </section></main>;
}

function Info({label,value}:{label:string;value:string}) { return <div className="rounded-xl border border-white/[.07] bg-black/15 p-4"><div className="text-[10px] uppercase tracking-[.12em] text-muted-foreground">{label}</div><div className="mt-2 text-lg font-semibold">{value}</div></div>; }
