/**
 * Screen Wake Lock manager — keeps the device screen awake while a run is active.
 *
 * Uses the Screen Wake Lock API when available and silently degrades on browsers or
 * devices that do not support it. The wake lock is automatically re-acquired when the
 * page becomes visible again after being hidden (the browser releases it on tab switch).
 *
 * @param {{ navigatorRef?: Navigator, documentRef?: Document }} [deps]
 */
export class WakeLockManager {
  constructor({ navigatorRef = globalThis.navigator, documentRef = globalThis.document } = {}) {
    this.navigatorRef = navigatorRef;
    this.documentRef = documentRef;
    this.sentinel = null;
    this.active = false;
    this.requestPending = false;
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.documentRef?.addEventListener?.('visibilitychange', this.handleVisibilityChange);
  }

  /** @returns {boolean} Whether the Screen Wake Lock API is available. */
  isSupported() {
    return Boolean(
      this.navigatorRef && this.navigatorRef.wakeLock && this.navigatorRef.wakeLock.request,
    );
  }

  /** Request a screen wake lock if one is not already held. */
  async request() {
    this.active = true;
    if (!this.isSupported()) return false;
    if (this.sentinel || this.requestPending) return true;
    this.requestPending = true;
    try {
      const sentinel = await this.navigatorRef.wakeLock.request('screen');
      // The run may have ended while the request was pending.
      if (!this.active) {
        await sentinel.release?.();
        return false;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (this.sentinel === sentinel) this.sentinel = null;
      });
      return true;
    } catch {
      this.sentinel = null;
      return false;
    } finally {
      this.requestPending = false;
    }
  }

  /** Release the wake lock if currently held. */
  async release() {
    this.active = false;
    const sentinel = this.sentinel;
    this.sentinel = null;
    if (!sentinel) return;
    try {
      await sentinel.release?.();
    } catch {
      // Ignore release errors — the browser may already have released it.
    }
  }

  /** Re-acquire the wake lock when the page becomes visible again. */
  async handleVisibilityChange() {
    if (this.active && this.documentRef?.visibilityState === 'visible' && !this.sentinel) {
      await this.request();
    }
  }
}
