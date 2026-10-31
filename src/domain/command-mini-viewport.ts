/** Telegram-only visual viewport keyboard gate.
 * UI presentation only: does not infer identity, data freshness or trade authority.
 * Handles both resize modes: layout viewport shrink (Android) and
 * visualViewport-only shrink (iOS WebKit).
 */
export type MiniKeyboardGeometry = {
  editing: boolean;
  layoutHeight: number;
  visualHeight: number;
  offsetTop: number;
  baselineHeight: number;
};

export function isMiniKeyboardOccluding({
  editing, layoutHeight, visualHeight, offsetTop, baselineHeight,
}: MiniKeyboardGeometry): boolean {
  if (!editing || ![layoutHeight, visualHeight, offsetTop, baselineHeight].every(Number.isFinite)) return false;
  if (layoutHeight <= 0 || visualHeight <= 0 || baselineHeight <= 0 || offsetTop < 0) return false;
  const visibleBottom = visualHeight + offsetTop;
  const occluded = Math.max(layoutHeight, baselineHeight) - visibleBottom;
  // Small address-bar/Telegram chrome changes must never hide navigation.
  return occluded >= 145 && visibleBottom < baselineHeight * 0.83;
}
