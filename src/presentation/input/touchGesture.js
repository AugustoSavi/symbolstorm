/**
 * Converts a screen-space displacement to a normalized world-space direction.
 * This inverts the renderer's projection: screen X = world X - world Y,
 * screen Y = world X + world Y. Within the dead zone there is no movement.
 * @param {number} dx - Horizontal displacement in CSS pixels
 * @param {number} dy - Vertical displacement in CSS pixels
 * @param {number} [deadZone=10] - Dead-zone radius in CSS pixels
 * @returns {{x: number, y: number}}
 */
export function screenDeltaToWorldDirection(dx, dy, deadZone = 10) {
  if (!Number.isFinite(deadZone) || deadZone < 0) {
    throw new RangeError('Touch dead zone must be finite and non-negative');
  }
  if (Math.hypot(dx, dy) <= deadZone) return { x: 0, y: 0 };

  const x = dx + dy;
  const y = dy - dx;
  const length = Math.hypot(x, y);
  return { x: x / length, y: y / length };
}

/** Tracks one finger relative to its initial position without accessing the DOM. */
export class TouchGesture {
  /** @param {{deadZone?: number}} [options] */
  constructor({ deadZone = 10 } = {}) {
    if (!Number.isFinite(deadZone) || deadZone < 0) {
      throw new RangeError('Touch dead zone must be finite and non-negative');
    }
    this.deadZone = deadZone;
    this.activeIdentifier = null;
    this.origin = null;
    this.direction = { x: 0, y: 0 };
  }

  /**
   * Start tracking a finger. Additional fingers are ignored until it ends.
   * Coordinates must use the same CSS-pixel coordinate system as move().
   * @param {number} identifier - Touch identifier
   * @param {number} x - Horizontal finger position
   * @param {number} y - Vertical finger position
   * @returns {boolean} Whether this finger was accepted
   */
  start(identifier, x, y) {
    if (this.activeIdentifier !== null) return false;
    this.activeIdentifier = identifier;
    this.origin = { x, y };
    this.direction = { x: 0, y: 0 };
    return true;
  }

  /**
   * Move the tracked finger; other fingers leave the direction unchanged.
   * @param {number} identifier - Touch identifier
   * @param {number} x - Horizontal finger position
   * @param {number} y - Vertical finger position
   * @returns {{x: number, y: number}} Current world-space direction
   */
  move(identifier, x, y) {
    if (identifier === this.activeIdentifier && this.origin) {
      this.direction = screenDeltaToWorldDirection(
        x - this.origin.x,
        y - this.origin.y,
        this.deadZone,
      );
    }
    return { ...this.direction };
  }

  /**
   * End the tracked finger, returning the current direction (zero if ended).
   * @param {number} identifier - Touch identifier
   * @returns {{x: number, y: number}}
   */
  end(identifier) {
    if (identifier === this.activeIdentifier) return this.cancel();
    return { ...this.direction };
  }

  /** Cancel any active gesture, e.g. on touchcancel, pause, or loss of focus. */
  cancel() {
    this.activeIdentifier = null;
    this.origin = null;
    this.direction = { x: 0, y: 0 };
    return { ...this.direction };
  }
}
