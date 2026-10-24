/**
 * VETO ONE — настройки добровольных уведомлений.
 * Отдельно от "Избранного": подписка на канал не разрешает рассылку.
 */
export type VetoNotificationFrequency = "daily" | "limited";
export type VetoNotificationPreferences = {
  enabled: boolean;
  frequency: VetoNotificationFrequency;
};
export const DEFAULT_VETO_NOTIFICATION_PREFERENCES: VetoNotificationPreferences = {
  enabled: false,
  frequency: "daily",
};
export const VETO_NOTIFICATION_CONSENT_VERSION = 1;
export const VETO_NOTIFICATIONS_MAX_PER_DAY = 3;
export const VETO_NOTIFICATIONS_MIN_GAP_MINUTES = 60;

export function parseVetoNotificationPreferences(value:unknown):VetoNotificationPreferences|null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const obj=value as Record<string,unknown>;
  if (Object.keys(obj).length !== 2 || Object.keys(obj).some(key => !["enabled","frequency"].includes(key))) return null;
  if (typeof obj.enabled !== "boolean" ||
      (obj.frequency !== "daily" && obj.frequency !== "limited")) return null;
  return {enabled:obj.enabled,frequency:obj.frequency};
}
export function parseVetoNotificationRequest(value:unknown):
 {initData:string,action:"read"|"save",preferences:VetoNotificationPreferences|null}|null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const obj=value as Record<string,unknown>;
  if (Object.keys(obj).some(key => !["initData","action","preferences"].includes(key)) ||
      typeof obj.initData !== "string" || obj.initData.length>8192 ||
      (obj.action !== "read" && obj.action !== "save")) return null;
  if (obj.action === "read") {
    if ("preferences" in obj) return null;
    return {initData:obj.initData,action:"read",preferences:null};
  }
  const preferences=parseVetoNotificationPreferences(obj.preferences);
  return preferences ? {initData:obj.initData,action:"save",preferences} : null;
}
/** UI must not call subscribed=true a delivery-success claim. */
export function notificationStatusText(preferences:VetoNotificationPreferences,deliveryEnabled:boolean):string {
  if (!preferences.enabled) return "Уведомления выключены";
  if (!deliveryEnabled) return "Согласие сохранено. Отправка сообщений ещё не запущена.";
  return preferences.frequency==="daily" ?
    "Включена ежедневная сводка" :
    "Включены ограниченные уведомления (не более трёх в сутки)";
}
