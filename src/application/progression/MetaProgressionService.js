/**
 * @fileoverview Application use cases for permanent progression.
 *
 * Coordinates domain rules (MetaProgression) with a storage port
 * (MetaStorage-like adapter with load/save). Presentation calls this service
 * to load currencies/unlocks, record finished runs, and buy unlocks.
 */
import {
  applyRunRewards,
  computeRunRewards,
  purchaseUnlock,
} from '../../domain/progression/MetaProgression.js';

export class MetaProgressionService {
  /**
   * @param {Object} params
   * @param {{load: () => Object, save: (state: Object) => boolean}} params.storage
   */
  constructor({ storage }) {
    if (!storage || typeof storage.load !== 'function' || typeof storage.save !== 'function') {
      throw new TypeError('MetaProgressionService requires a storage port with load/save');
    }
    this.storage = storage;
    this.state = storage.load();
  }

  /** Reloads state from storage. */
  reload() {
    this.state = this.storage.load();
    return this.state;
  }

  /**
   * Computes rewards and records a completed run (once per call).
   * @param {Object} run Summary of the run.
   * @returns {{rewards: Object, state: Object}}
   */
  recordRun(run) {
    const rewards = computeRunRewards(run);
    const next = applyRunRewards(this.state, rewards);
    next.runs = (next.runs ?? 0) + 1;
    if (run?.victory) next.wins = (next.wins ?? 0) + 1;
    this.state = next;
    this.storage.save(this.state);
    return { rewards, state: this.state };
  }

  /**
   * Attempts to purchase a permanent unlock and persists the result.
   * @param {string} itemId
   * @returns {{ok: boolean, state: Object, reason?: string}}
   */
  purchase(itemId) {
    const result = purchaseUnlock(this.state, itemId);
    if (result.ok) {
      this.state = result.state;
      this.storage.save(this.state);
    }
    return result;
  }
}
