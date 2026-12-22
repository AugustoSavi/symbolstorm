/**
 * @fileoverview Lightweight WebAudio adapter for synthesized UI/game sounds.
 *
 * The adapter takes an injected AudioContext factory so it can be unit tested
 * without a browser. Failures are isolated: audio is optional feedback and
 * must never break gameplay or throw during autoplay restrictions.
 */

const DEFAULT_TONES = {
  select: { frequency: 440, duration: 0.08, type: 'square' },
  hit: { frequency: 180, duration: 0.05, type: 'sawtooth' },
  pickup: { frequency: 880, duration: 0.06, type: 'sine' },
  dash: { frequency: 600, duration: 0.09, type: 'triangle' },
  special: { frequency: 260, duration: 0.18, type: 'sawtooth' },
  levelup: { frequency: 720, duration: 0.2, type: 'square' },
  gameover: { frequency: 120, duration: 0.35, type: 'sawtooth' },
  victory: { frequency: 980, duration: 0.3, type: 'triangle' },
};

export class AudioAdapter {
  /**
   * @param {Object} [options]
   * @param {Function|null} [options.createContext] Factory returning an AudioContext-like object.
   * @param {boolean} [options.enabled=true]
   * @param {number} [options.volume=0.25]
   */
  constructor({ createContext = null, enabled = true, volume = 0.25 } = {}) {
    this.createContext = createContext;
    this.enabled = Boolean(enabled);
    this.volume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.25;
    this.context = null;
  }

  /**
   * Lazily creates and resumes the audio context.
   * @returns {Object|null}
   */
  ensureContext() {
    if (!this.enabled || typeof this.createContext !== 'function') return null;
    if (!this.context) {
      try {
        this.context = this.createContext();
      } catch {
        this.context = null;
      }
    }
    if (
      this.context &&
      this.context.state === 'suspended' &&
      typeof this.context.resume === 'function'
    ) {
      try {
        this.context.resume();
      } catch {
        // Autoplay restrictions can reject resume; ignore.
      }
    }
    return this.context;
  }

  /**
   * Plays a named tone.
   * @param {string} name
   * @returns {boolean} True when a tone was scheduled.
   */
  play(name) {
    const tone = DEFAULT_TONES[name];
    if (!tone || !this.enabled) return false;
    const context = this.ensureContext();
    if (!context || typeof context.createOscillator !== 'function') return false;
    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      if (
        !oscillator ||
        !gain ||
        typeof context.destination === 'undefined' ||
        typeof oscillator.connect !== 'function' ||
        typeof gain.connect !== 'function'
      ) {
        return false;
      }
      oscillator.type = tone.type;
      oscillator.frequency.value = tone.frequency;
      gain.gain.value = this.volume;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop((context.currentTime ?? 0) + tone.duration);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Updates runtime settings.
   * @param {{enabled?:boolean, volume?:number}} settings
   */
  configure({ enabled, volume } = {}) {
    if (typeof enabled === 'boolean') this.enabled = enabled;
    if (Number.isFinite(volume)) this.volume = Math.min(1, Math.max(0, volume));
  }
}

export { DEFAULT_TONES };
