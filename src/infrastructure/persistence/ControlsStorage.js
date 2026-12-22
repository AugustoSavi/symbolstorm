/**
 * @fileoverview Persists keyboard and gamepad control bindings.
 */
export const CONTROLS_STORAGE_KEY = 'symbolstorm:controls';

export class ControlsStorage {
  /**
   * @param {Object} [options]
   * @param {Storage|null} [options.storage]
   * @param {string} [options.key]
   * @param {(value: any) => Object} [options.normalize] Validates loaded/saved data.
   * @param {() => Object} [options.createDefault] Builds fresh defaults.
   */
  constructor({
    storage = globalThis.localStorage ?? null,
    key = CONTROLS_STORAGE_KEY,
    normalize = (value) => value,
    createDefault = () => ({}),
  } = {}) {
    this.storage = storage;
    this.key = key;
    this.normalize = normalize;
    this.createDefault = createDefault;
  }

  /**
   * Loads saved bindings or returns fresh defaults when missing/invalid.
   * @returns {Object}
   */
  load() {
    if (!this.storage) return this.createDefault();
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return this.createDefault();
      return this.normalize(JSON.parse(raw));
    } catch {
      return this.createDefault();
    }
  }

  /**
   * Validates and stores bindings.
   * @param {Object} bindings
   * @returns {boolean} True when storage succeeded.
   */
  save(bindings) {
    if (!this.storage) return false;
    try {
      const normalized = this.normalize(bindings);
      this.storage.setItem(this.key, JSON.stringify(normalized));
      return true;
    } catch {
      return false;
    }
  }
}
