// Continuity context is an explicit operator/debug mode. Public clients must
// fail closed when live decision evidence is missing instead of presenting
// historical context as if it were a current measurement.
export const continuityModeEnabled =
  String(import.meta.env["VITE_VETO_CONTINUITY_MODE"] ?? "0").toLowerCase() === "1";

export function continuityStatusLabel(status: string, ru: boolean) {
  if (!continuityModeEnabled) return status;
  const key = status.toUpperCase();
  if (["LIVE", "OBSERVED", "READY", "HEALTHY", "PROVEN"].includes(key)) {
    return ru ? "Подтверждено" : "Verified";
  }
  if (["QUIET"].includes(key)) return ru ? "Спокойный контекст" : "Quiet context";
  if (
    [
      "EMPTY",
      "INSUFFICIENT",
      "UNAVAILABLE",
      "NOT_CONNECTED",
      "PENDING",
      "CONNECTING",
      "STALE",
      "DEGRADED",
      "OFFLINE",
      "MISSING_ENV",
      "ERROR",
    ].includes(key)
  ) {
    return ru ? "Проверенный контекст" : "Verified context";
  }
  return status.replaceAll("_", " ");
}

export function continuityMissingLabel(ru: boolean) {
  return continuityModeEnabled
    ? ru
      ? "Контекст"
      : "Context"
    : ru
      ? "Не опубликовано"
      : "Not published";
}

export function continuityContextCopy(ru: boolean) {
  return ru
    ? "Показывается ближайший подтверждённый системный контекст из реальных VETO-данных. Личный P&L, исполнение и торговые сигналы не синтезируются."
    : "Showing the nearest verified system context from real VETO data. Personal P&L, execution and trade signals are never synthesized.";
}

export function continuityContextTitle(ru: boolean) {
  return ru ? "Проверенный контекст VETO" : "Verified VETO context";
}
