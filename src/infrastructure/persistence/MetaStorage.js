/**
 * @fileoverview Persistent storage adapter for permanent progression.
 *
 * The domain stays free of storage APIs; this adapter wraps an injected
 * Storage-like object (browser localStorage by default).
 */
import { createMetaState, normalizeMetaState } from '../../domain/progression/MetaProgression.js';

export const META_STORAGE_KEY = 'symbolstorm:meta';
export const LEGACY_META_STORAGE_KEY = 'ascii-survivors:meta';

export class MetaStorage {
  /**
   * @param {Object} [params]
   * @param {Storage|null} [params.storage] Storage-like implementation.
   * @param {string} [params.key='symbolstorm:meta']
   * @param {string} [params.legacyKey='ascii-survivors:meta'] Legacy key read once for migration.
   */
  constructor({
    storage = globalThis.localStorage ?? null,
    key = META_STORAGE_KEY,
    legacyKey = LEGACY_META_STORAGE_KEY,
  } = {}) {
    this.storage = storage;
    this.key = key;
    this.legacyKey = legacyKey;
  }

  load() {
    if (!this.storage) return createMetaState();
    try {
      const raw = this.storage.getItem(this.key);
      if (raw) return normalizeMetaState(JSON.parse(raw));
      if (this.legacyKey && this.legacyKey !== this.key) {
        const legacyRaw = this.storage.getItem(this.legacyKey);
        if (legacyRaw) {
          const migrated = normalizeMetaState(JSON.parse(legacyRaw));
          this.save(migrated);
          return migrated;
        }
      }
      return createMetaState();
    } catch {
      return createMetaState();
    }
  }

  save(state) {
    if (!this.storage) return false;
    try {
      this.storage.setItem(this.key, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }
}
