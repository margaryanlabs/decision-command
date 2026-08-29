export type BotMode = "SIGNAL_ONLY" | "ALGORITHMIC_PAPER" | "EXECUTION_AGENT" | "GUARDED_LIVE";
export type BotState = "OBSERVE" | "READY" | "WAIT" | "LOCKED";
export type TradingRiskProfile = "STANDARD" | "AGGRESSIVE";

export type BotModeDefinition = {
  id: BotMode;
  title: string;
  short: string;
  authority: string;
  adaptive: boolean;
};

export type TradingRiskProfileDefinition = {
  id: TradingRiskProfile;
  title: string;
  short: string;
  orderLimit: string;
  dailyLimit: string;
  confidence: string;
  maxCost: string;
  minFill: string;
};

export const BOT_MODES: BotModeDefinition[] = [
  {
    id: "SIGNAL_ONLY",
    title: "Signal",
    short: "Observe validated directional admission without creating an order.",
    authority: "NO ORDER AUTHORITY",
    adaptive: false,
  },
  {
    id: "ALGORITHMIC_PAPER",
    title: "Algorithmic Paper Bot",
    short: "Convert clean VETO admission into deterministic paper actions under fixed risk limits.",
    authority: "PAPER ONLY",
    adaptive: false,
  },
  {
    id: "EXECUTION_AGENT",
    title: "Execution Agent",
    short: "Use routing, cost, liquidity, sizing and reconciliation intelligence to plan execution adaptively.",
    authority: "SHADOW / PAPER",
    adaptive: true,
  },
  {
    id: "GUARDED_LIVE",
    title: "Guarded Live",
    short: "Real-money authority only after server policy, live adapter, arm session and every evidence gate pass.",
    authority: "PHYSICALLY LOCKED",
    adaptive: true,
  },
];

export const TRADING_RISK_PROFILES: TradingRiskProfileDefinition[] = [
  {
    id: "STANDARD",
    title: "Standard",
    short: "Default capital velocity and strict execution-quality thresholds.",
    orderLimit: "$1,000",
    dailyLimit: "$5,000",
    confidence: "≥70",
    maxCost: "≤15 bps",
    minFill: "≥99%",
  },
  {
    id: "AGGRESSIVE",
    title: "Aggressive",
    short: "Reasonably aggressive: more capital velocity and slightly wider execution tolerance, with every VETO gate intact.",
    orderLimit: "$2,000",
    dailyLimit: "$15,000",
    confidence: "≥68",
    maxCost: "≤20 bps",
    minFill: "≥97%",
  },
];

const MODE_KEY = "veto:bot-mode:v1";
const KILL_KEY = "veto:bot-kill-switch:v1";

export function loadBotMode(): BotMode {
  if (typeof window === "undefined") return "SIGNAL_ONLY";
  const value = window.localStorage.getItem(MODE_KEY) as BotMode | null;
  return BOT_MODES.some((mode) => mode.id === value) ? (value as BotMode) : "SIGNAL_ONLY";
}

export function saveBotMode(mode: BotMode) {
  if (typeof window !== "undefined") window.localStorage.setItem(MODE_KEY, mode);
}

export function loadBotKillSwitch() {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(KILL_KEY) !== "off";
}

export function saveBotKillSwitch(engaged: boolean) {
  if (typeof window !== "undefined") window.localStorage.setItem(KILL_KEY, engaged ? "on" : "off");
}

export type BotReadinessInput = {
  mode: BotMode;
  killSwitch: boolean;
  marketObserved: boolean;
  safetyTrusted: boolean;
  safetyClean: boolean;
  admissionTrusted: boolean;
  admissionAction?: string | undefined;
  accountObserved: boolean;
  routeHealthy: boolean;
  modelEligible: boolean;
  reconciliationHealthy: boolean;
  adapterTradingEnabled: boolean;
  liveTransportAvailable: boolean;
  liveServerEnabled: boolean;
  liveArmed: boolean;
};

export type BotReadinessResult = {
  state: BotState;
  signal: "LONG" | "SHORT" | "WAIT" | "VETO";
  reasons: string[];
  canSignal: boolean;
  canPaperExecute: boolean;
  canLiveExecute: boolean;
};

function signalFor(action?: string): BotReadinessResult["signal"] {
  if (action === "ENTER_LONG") return "LONG";
  if (action === "ENTER_SHORT") return "SHORT";
  if (action === "VETO") return "VETO";
  return "WAIT";
}

export function deriveBotReadiness(input: BotReadinessInput): BotReadinessResult {
  const signal = signalFor(input.admissionAction);
  const canSignal = input.marketObserved && input.admissionTrusted;
  if (input.mode === "SIGNAL_ONLY") {
    return {
      state: canSignal ? "OBSERVE" : "WAIT",
      signal,
      reasons: canSignal ? [] : ["Fresh observed market and admission evidence are required."],
      canSignal,
      canPaperExecute: false,
      canLiveExecute: false,
    };
  }

  const reasons: string[] = [];
  if (input.killSwitch) reasons.push("Operator kill switch is engaged.");
  if (!input.marketObserved) reasons.push("Observed market context is unavailable.");
  if (!input.safetyTrusted) reasons.push("Market Safety is stale or untrusted.");
  else if (!input.safetyClean) reasons.push("Market Safety is not CLEAN.");
  if (!input.admissionTrusted) reasons.push("Trade Admission is stale or untrusted.");
  if (signal !== "LONG" && signal !== "SHORT") reasons.push("Admission does not authorize a directional entry.");
  if (!input.accountObserved) reasons.push("Observed portfolio equity and exposure are required.");
  if (!input.routeHealthy) reasons.push("Venue routing is degraded.");
  if (!input.modelEligible) reasons.push("Model/playbook is not execution-eligible.");
  if (!input.reconciliationHealthy) reasons.push("Execution reconciliation is not healthy.");

  if (input.mode === "GUARDED_LIVE") {
    if (!input.liveServerEnabled) reasons.push("Server live-execution policy is disabled.");
    if (!input.adapterTradingEnabled) reasons.push("No exchange adapter has trading authority.");
    if (!input.liveTransportAvailable) reasons.push("Live order transport is not installed.");
    if (!input.liveArmed) reasons.push("No short-lived operator arm session is active.");
    return {
      state: reasons.length ? "LOCKED" : "READY",
      signal,
      reasons,
      canSignal,
      canPaperExecute: false,
      canLiveExecute: reasons.length === 0,
    };
  }

  return {
    state: reasons.length ? "WAIT" : "READY",
    signal,
    reasons,
    canSignal,
    canPaperExecute: reasons.length === 0,
    canLiveExecute: false,
  };
}
