import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, Copy, Share2, Sparkles } from "lucide-react";
import { useVetoLive } from "@/data/intelligence/use-veto-live";
import { useMultimodelLive } from "@/data/intelligence/use-multimodel-live";
import { useI18n } from "@/lib/i18n";

const stateLabel: Record<string, string> = {
  ENTER_LONG: "ENTER LONG",
  ENTER_SHORT: "ENTER SHORT",
  WAIT: "WAIT",
  VETO: "VETO",
  UNAVAILABLE: "AWAITING DATA",
};

export function LiveViralLayer() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { snapshot } = useVetoLive("BTC");
  const models = useMultimodelLive("BTC");
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const kronosText = useMemo(() => {
    const k = models.kronos;
    if (!k || !k.fresh) return ru ? "Kronos: ждём модель" : "Kronos: awaiting model";
    const score = k.direction_score ?? 0;
    const direction = score > 0.12
      ? ru ? "бычий" : "bullish"
      : score < -0.12
        ? ru ? "медвежий" : "bearish"
        : ru ? "нейтральный" : "neutral";
    const confidence = k.confidencePoints == null ? "N/A" : `${Math.round(k.confidencePoints)}%`;
    return `Kronos: ${direction} · ${confidence}`;
  }, [models.kronos, ru]);

  const shareText = `${ru ? "VETO LIVE сейчас" : "VETO LIVE now"}: BTC ${stateLabel[snapshot.state] || snapshot.state}${snapshot.confidence != null ? ` · ${Math.round(snapshot.confidence)}%` : ""}. ${ru ? "Смотри решение и evidence в реальном времени." : "Watch the decision and evidence in real time."}`;

  async function share() {
    if (typeof navigator === "undefined") return;
    const url = typeof window !== "undefined" ? window.location.href.split("?")[0] ?? "" : "";
    try {
      if (canShare) await navigator.share({ title: "VETO LIVE", text: shareText, url });
      else await navigator.clipboard.writeText(`${shareText} ${url}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // User cancellation is not an error condition for the live surface.
    }
  }

  return (
    <aside className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-5xl rounded-2xl border border-white/[.11] bg-black/94 p-3 shadow-[0_24px_80px_rgba(0,0,0,.6)] backdrop-blur-2xl sm:inset-x-6 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[.13em] text-white/55">
            <span className="inline-flex items-center gap-1.5 text-primary"><Sparkles className="size-3"/> LIVE PROOF</span>
            <span>•</span><span>{kronosText}</span><span>•</span>
            <span>{models.providerCount} {ru ? "моделей live" : "models live"}</span><span>•</span>
            <span>{ru ? "согласие" : "agreement"}: {models.agreement}</span>
          </div>
          <div className="mt-1 truncate text-xs text-white/88 sm:text-sm">{shareText}</div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={share} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/[.11] bg-black px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/[.05]">
            {copied ? <Check className="size-4"/> : canShare ? <Share2 className="size-4"/> : <Copy className="size-4"/>}
            {copied ? (ru ? "Скопировано" : "Copied") : (ru ? "Поделиться" : "Share")}
          </button>
          <Link to="/auth" className="inline-flex items-center justify-center gap-2 rounded-xl border border-primary/35 bg-primary/[.09] px-4 py-2.5 text-xs font-semibold text-primary transition hover:bg-primary/[.14]">
            {ru ? "Открыть My VETO" : "Open My VETO"}<ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </aside>
  );
}
