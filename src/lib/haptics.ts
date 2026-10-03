/**
 * A short tap of vibration for confirming actions on phones. Android browsers
 * support it; iOS Safari ignores it; reduced-motion users are left alone.
 */
export function haptic(pattern: number | number[] = 10): void {
  try {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate(pattern);
  } catch {
    // Never let feedback break the action itself.
  }
}
