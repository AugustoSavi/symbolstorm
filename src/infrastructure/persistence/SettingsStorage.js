/**
 * @fileoverview Persists user settings (sound toggle/volume) in injected storage.
 */

export const DEFAULT_SETTINGS = { soundEnabled: true, volume: 0.25 };
export const SETTINGS_KEY = 'symbolstorm:settings';
export const LEGACY_SETTINGS_KEY = 'ascii-survivors:settings';

/**
 * @param {*} raw
 * @returns {{soundEnabled:boolean, volume:number}}
 */
export function normalizeSettings(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  return {
    soundEnabled:
      typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    volume: Number.isFinite(raw.volume)
      ? Math.min(1, Math.max(0, raw.volume))
      : DEFAULT_SETTINGS.volume,
  };
}

export class SettingsStorage {
  /**
   * @param {Object} [options]
   * @param {Storage|null} [options.storage]
   * @param {string} [options.key]
   * @param {string} [options.legacyKey] Legacy key read once for migration.
   */
  constructor({
    storage = globalThis.localStorage ?? null,
    key = SETTINGS_KEY,
    legacyKey = LEGACY_SETTINGS_KEY,
  } = {}) {
    this.storage = storage;
    this.key = key;
    this.legacyKey = legacyKey;
  }

  load() {
    if (!this.storage) return { ...DEFAULT_SETTINGS };
    try {
      const raw = this.storage.getItem(this.key);
      if (raw) return normalizeSettings(JSON.parse(raw));
      if (this.legacyKey && this.legacyKey !== this.key) {
        const legacyRaw = this.storage.getItem(this.legacyKey);
        if (legacyRaw) {
          const migrated = normalizeSettings(JSON.parse(legacyRaw));
          this.save(migrated);
          return migrated;
        }
      }
      return { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  save(settings) {
    if (!this.storage) return false;
    try {
      this.storage.setItem(this.key, JSON.stringify(normalizeSettings(settings)));
      return true;
    } catch {
      return false;
    }
  }
}
