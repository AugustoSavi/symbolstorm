/**
 * @vitest
 * Progression domain tests — deterministic, no browser dependencies.
 */
import { describe, it, expect } from 'vitest';
import {
  ProgressionState,
  xpForLevel,
  generateUpgradeOffers,
} from '../../src/domain/progression/Progression.js';

describe('Progression Domain', () => {
  describe('xpForLevel', () => {
    it('returns 0 for level 1', () => {
      expect(xpForLevel(1)).toBe(0);
    });

    it('returns baseXp for level 2', () => {
      expect(xpForLevel(2)).toBe(100);
    });

    it('grows with growth factor', () => {
      expect(xpForLevel(3, 100, 2)).toBe(200);
    });
  });

  describe('ProgressionState', () => {
    it('starts at level 1 with 0 xp', () => {
      const p = new ProgressionState();
      expect(p.level).toBe(1);
      expect(p.xp).toBe(0);
      expect(p.pendingLevelUps).toBe(0);
    });

    it('levels up when XP exceeds threshold', () => {
      const p = new ProgressionState();
      p.addXp(150);
      expect(p.level).toBe(2);
      expect(p.pendingLevelUps).toBe(1);
      expect(p.xp).toBe(50);
    });

    it('levels up multiple times', () => {
      const p = new ProgressionState();
      p.addXp(300);
      expect(p.level).toBe(3);
      expect(p.pendingLevelUps).toBe(2);
    });

    it('consumes level ups', () => {
      const p = new ProgressionState();
      p.addXp(150);
      expect(p.pendingLevelUps).toBe(1);
      expect(p.consumeLevelUp()).toBe(true);
      expect(p.pendingLevelUps).toBe(0);
      expect(p.consumeLevelUp()).toBe(false);
    });
  });

  describe('generateUpgradeOffers', () => {
    it('returns eligible offers', () => {
      const random = {
        pick: (arr) => arr[0],
        int: () => 0,
      };
      const progression = new ProgressionState();
      const offers = generateUpgradeOffers({ random, progression });
      expect(offers.length).toBeGreaterThan(0);
    });

    it('excludes upgrades at stack cap', () => {
      const random = { pick: () => ({}), int: () => 0 };
      const progression = new ProgressionState();
      progression.upgrades.set('damage-up', 5);
      const offers = generateUpgradeOffers({ random, progression });
      expect(offers.some((o) => o.id === 'damage-up')).toBe(false);
    });
  });
});
