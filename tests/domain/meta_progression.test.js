/**
 * @vitest
 * Domain tests: permanent progression currencies, rewards, unlocks, sanitization.
 */
import { describe, it, expect } from 'vitest';
import {
  META_CATALOG,
  createMetaState,
  computeRunRewards,
  applyRunRewards,
  purchaseUnlock,
  normalizeMetaState,
} from '../../src/domain/progression/MetaProgression.js';

describe('Permanent progression domain', () => {
  it('starts with the default Wanderer, deepest circle, Normal, and nine weapons', () => {
    const state = createMetaState();
    expect(state.unlockedCharacters).toEqual(['wanderer']);
    expect(state.unlockedBiomes).toEqual(['circle-9-treachery']);
    expect(state.unlockedDifficulties).toEqual(['normal']);
    expect(state.unlockedWeapons).toHaveLength(9);
    expect(state.unlockedWeapons).toEqual(expect.arrayContaining(['blade', 'blade2']));
    expect(state.unlockedWeapons).not.toContain('fortress');
    expect(state.unlockedFusions).toEqual(['particle+particle2', 'blade+blade2']);
    expect(state.gold).toBe(0);
    expect(state.fragments).toBe(0);
    expect(state.runs).toBe(0);
  });

  it('computes run rewards from kills, level, time, victory, and collected resources', () => {
    const rewards = computeRunRewards({
      kills: 26,
      level: 4,
      time: 250,
      victory: false,
      resources: { fragments: 3, cores: 1, essence: 1 },
      gold: 12,
    });
    // 26/5=5 + (4-1)=3 + resources 3 = 11 fragments
    expect(rewards.fragments).toBe(11);
    // floor(250/120)=2 + resources 1 = 3 cores
    expect(rewards.cores).toBe(3);
    // resources essence 1
    expect(rewards.essence).toBe(1);
    expect(rewards.gold).toBe(12);

    const victory = computeRunRewards({ kills: 0, level: 1, time: 1200, victory: true });
    expect(victory).toEqual({ fragments: 25, cores: 12, essence: 1, gold: 0 });
  });

  it('clamps malformed or negative reward inputs', () => {
    const rewards = computeRunRewards({
      kills: -50,
      level: NaN,
      time: -10,
      resources: { fragments: -2 },
      gold: -5,
    });
    expect(rewards).toEqual({ fragments: 0, cores: 0, essence: 0, gold: 0 });
  });

  it('applies rewards immutably', () => {
    const state = createMetaState();
    const next = applyRunRewards(state, { fragments: 5, cores: 2, essence: 1, gold: 4 });
    expect(state.fragments).toBe(0);
    expect(next.fragments).toBe(5);
    expect(next.cores).toBe(2);
    expect(next.essence).toBe(1);
    expect(next.gold).toBe(4);
  });

  it('rejects purchases with insufficient funds, unknown items, or already unlocked', () => {
    const state = createMetaState();
    expect(purchaseUnlock(state, 'missing').ok).toBe(false);
    expect(purchaseUnlock(state, 'character-warden').reason).toContain('Not enough');
    const rich = { ...state, fragments: 100, cores: 100, essence: 100 };
    const first = purchaseUnlock(rich, 'character-warden');
    expect(first.ok).toBe(true);
    expect(first.state.fragments).toBe(80);
    expect(first.state.unlockedCharacters).toContain('warden');
    const duplicate = purchaseUnlock(first.state, 'character-warden');
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toContain('Already');
  });

  it('unlocks characters, circle maps, difficulties, weapons, and fusions from the catalog', () => {
    let state = {
      ...createMetaState(),
      fragments: 500,
      cores: 50,
      essence: 50,
      gold: 10000,
    };
    for (const item of META_CATALOG) {
      const result = purchaseUnlock(state, item.id);
      expect(result.ok, `unlock ${item.id}`).toBe(true);
      expect(result.state.unlocks).toContain(item.id);
      state = result.state;
    }
    expect(state.unlockedCharacters).toEqual(
      expect.arrayContaining([
        'wanderer',
        'warden',
        'caster',
        'medic',
        'oracle',
        'templar',
        'ranger',
        'mystic',
      ]),
    );
    expect(state.unlockedBiomes).toEqual([
      'circle-9-treachery',
      'circle-8-fraud',
      'circle-7-violence',
      'circle-6-heresy',
      'circle-5-anger',
      'circle-4-greed',
      'circle-3-gluttony',
      'circle-2-lust',
      'circle-1-limbo',
    ]);
    expect(state.unlockedDifficulties).toEqual(
      expect.arrayContaining(['normal', 'veteran', 'nightmare']),
    );
    expect(state.unlockedWeapons).toContain('fortress');
    expect(state.unlockedFusions).toContain('star+wave');
    // Each currency was deducted exactly once.
    const spentFragments = META_CATALOG.reduce((sum, item) => sum + (item.cost.fragments ?? 0), 0);
    const spentGold = META_CATALOG.reduce((sum, item) => sum + (item.cost.gold ?? 0), 0);
    expect(state.fragments).toBe(500 - spentFragments);
    expect(state.gold).toBe(10000 - spentGold);
  });

  it('locks Unicode characters behind permanent progression purchases', () => {
    let state = { ...createMetaState(), fragments: 500, cores: 50 };
    for (const characterId of ['oracle', 'templar', 'ranger', 'mystic']) {
      expect(state.unlockedCharacters).not.toContain(characterId);
      const unlock = META_CATALOG.find(
        (item) => item.type === 'character' && item.unlock?.characters?.includes(characterId),
      );
      expect(unlock, `unlock entry for ${characterId}`).toBeDefined();
      const result = purchaseUnlock(state, unlock.id);
      expect(result.ok, unlock.id).toBe(true);
      expect(result.state.unlockedCharacters).toContain(characterId);
      state = result.state;
    }
  });

  it('buys circle maps with gold and keeps the deepest circle free', () => {
    const state = { ...createMetaState(), gold: 100 };
    const purchased = purchaseUnlock(state, 'map-circle-8-fraud');
    expect(purchased.ok).toBe(true);
    expect(purchased.state.gold).toBe(0);
    expect(purchased.state.unlockedBiomes).toEqual(['circle-9-treachery', 'circle-8-fraud']);
    const duplicate = purchaseUnlock(purchased.state, 'map-circle-8-fraud');
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toContain('Already');
    const poor = purchaseUnlock(createMetaState(), 'map-circle-8-fraud');
    expect(poor.ok).toBe(false);
    expect(poor.reason).toContain('Not enough gold');
  });

  it('normalizes malformed persisted state without losing defaults', () => {
    expect(normalizeMetaState(null)).toEqual(createMetaState());
    expect(normalizeMetaState('bad')).toEqual(createMetaState());
    const normalized = normalizeMetaState({
      fragments: -5,
      cores: 2.9,
      unlockedCharacters: ['warden', 42],
      unlockedBiomes: 'not-an-array',
      unlockedWeapons: ['fortress'],
      unlocks: ['character-warden', null],
    });
    expect(normalized.fragments).toBe(0);
    expect(normalized.cores).toBe(2);
    expect(normalized.unlockedCharacters).toEqual(['wanderer', 'warden']);
    expect(normalized.unlockedBiomes).toEqual(['circle-9-treachery']);
    expect(normalized.unlockedWeapons).toEqual(expect.arrayContaining(['particle', 'fortress']));
    expect(normalized.unlocks).toEqual(['character-warden']);

    const mapped = normalizeMetaState({ unlockedBiomes: ['circle-8-fraud'] });
    expect(mapped.unlockedBiomes).toEqual(['circle-9-treachery', 'circle-8-fraud']);
  });
});
