import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Copy, Loader2, ShieldCheck } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { PlanAccessBadge, usePlanAccess } from "@/components/system/plan-access-badge";

export const Route = createFileRoute("/checkout")({
  head: () => ({ meta: [{ title: "VETO PRO — Crypto checkout" }] }),
  component: CheckoutPage,
});

type PaymentResponse = {
  ok: boolean;
  code?: string;
  orderId?: string;
  plan?: { priceUsd: number; label: string };
  payment?: { payment_id: string | number; payment_status: string; pay_address?: string; pay_amount?: number; pay_currency?: string };
};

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
  const [currency, setCurrency] = useState("usdttrc20");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<PaymentResponse>();

  async function createPayment() {
    if (!checkoutReady || alreadyPro) return;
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
    <div className="veto-eyebrow">VETO / NOWPAYMENTS</div>
    <div className="mt-4"><PlanAccessBadge/></div>
    <h1 className="mt-5 text-4xl font-semibold tracking-[-.05em] sm:text-6xl">{ru ? "Откройте полный контур VETO PRO." : "Unlock the full VETO PRO decision loop."}</h1>
    <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground">{ru ? "VETO PRO: $99 за 30 дней. После подтверждённого finished IPN открывается приватный decision workspace с deep evidence, portfolio context, Decision Memory и VETO Agent paper execution." : "VETO PRO: $99 for 30 days. A verified finished IPN unlocks the private decision workspace with deep evidence, portfolio context, Decision Memory and VETO Agent paper execution."}</p>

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
        {!checkoutReady||alreadyPro?<div role="status" className="mt-4 rounded-xl border border-[#f3b38b]/25 bg-[#f3b38b]/[.04] p-4 text-sm leading-6 text-[#f0c0a1]">{alreadyPro?(ru?"Ваша подписка PRO уже подтверждена. Повторная оплата не нужна.":"Your PRO subscription is already verified; no new payment is necessary."):(ru?"Приём платежей пока недоступен: требуется проверить платёжный шлюз и сохранение подписки. Не отправляйте средства по сторонним адресам.":"Checkout is disabled until the payment provider and entitlement persistence are verified. Do not transfer funds to third-party addresses.")}</div>:null}
        <button onClick={createPayment} disabled={loading||!checkoutReady||alreadyPro} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{loading ? <Loader2 className="size-4 animate-spin"/> : null}{ru ? "Создать крипто-платёж" : "Create crypto payment"}</button>
      </> : <>
        <div className="flex items-center gap-2 text-pos"><CheckCircle2 className="size-5"/><span className="text-sm font-semibold">{ru ? "Платёж создан" : "Payment created"}</span></div>
        <div className="mt-7 grid gap-4 sm:grid-cols-2"><Info label={ru?"Отправить":"Send"} value={`${p.pay_amount ?? "—"} ${(p.pay_currency || "").toUpperCase()}`}/><Info label={ru?"Статус":"Status"} value={p.payment_status}/></div>
        <div className="mt-4 rounded-2xl border border-white/[.08] bg-black/20 p-4"><div className="text-[10px] uppercase tracking-[.12em] text-muted-foreground">{ru?"Адрес оплаты":"Payment address"}</div><div className="mt-2 break-all font-mono text-xs">{p.pay_address || "—"}</div>{p.pay_address ? <button onClick={()=>navigator.clipboard.writeText(p.pay_address!)} className="mt-3 inline-flex items-center gap-2 text-xs text-primary"><Copy className="size-3"/>{ru?"Скопировать":"Copy"}</button> : null}</div>
        <p className="mt-5 text-xs leading-6 text-muted-foreground">{ru ? "Не закрывайте этот экран до отправки платежа. После подтверждения сети NOWPayments пришлёт подписанный IPN, и VETO выдаст entitlement автоматически." : "Keep this page until you send the payment. After network confirmation, NOWPayments sends a signed IPN and VETO grants the entitlement automatically."}</p>
      </>}
    </div>
    <Link to="/live" className="mt-6 inline-flex text-sm font-semibold text-primary">← VETO LIVE</Link>
  </section></main>;
}

function Info({label,value}:{label:string;value:string}) { return <div className="rounded-xl border border-white/[.07] bg-black/15 p-4"><div className="text-[10px] uppercase tracking-[.12em] text-muted-foreground">{label}</div><div className="mt-2 text-lg font-semibold">{value}</div></div>; }
