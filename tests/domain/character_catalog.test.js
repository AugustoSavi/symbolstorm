/**
 * @vitest
 * Domain tests: playable character catalog and character movement/intent rules.
 */
import { describe, it, expect } from 'vitest';
import {
  CHARACTER_CATALOG,
  getCharacterDef,
  getAvailableCharacters,
} from '../../src/domain/character/CharacterCatalog.js';
import {
  createEnemy,
  calculateEnemyIntent,
  createPlayer,
} from '../../src/domain/character/Character.js';
import { createGlyph, getGlyphEncoding, getGlyphMetrics } from '../../src/domain/glyph/index.js';

const glyph = createGlyph({ symbol: '@', baseWeight: 1, visualDensity: 1 });

describe('Character catalog', () => {
  it('exposes eight unique playable characters (ASCII + Unicode) with sane configurable stats', () => {
    expect(CHARACTER_CATALOG).toHaveLength(8);
    const ids = new Set(CHARACTER_CATALOG.map((character) => character.id));
    expect(ids.size).toBe(8);
    for (const character of CHARACTER_CATALOG) {
      expect(character.name).toBeTruthy();
      expect(character.description).toBeTruthy();
      expect(['ascii', 'unicode']).toContain(getGlyphEncoding(character.symbol));
      expect(getGlyphMetrics(character.symbol).cellWidth).toBe(1);
      expect(character.stats.hp).toBeGreaterThan(0);
      expect(character.stats.maxHp).toBeGreaterThanOrEqual(character.stats.hp);
      expect(character.stats.baseSpeed).toBeGreaterThan(0);
      expect(character.stats.baseDamage).toBeGreaterThan(0);
      expect(character.glyph.symbol).toBe(character.symbol);
    }
  });

  it('keeps the original four ASCII characters in catalog order', () => {
    expect(
      CHARACTER_CATALOG.slice(0, 4).map((character) => [character.id, character.symbol]),
    ).toEqual([
      ['wanderer', '@'],
      ['warden', '#'],
      ['caster', '*'],
      ['medic', '+'],
    ]);
  });

  it('adds four Unicode characters with explicit glyph weights', () => {
    const unicode = CHARACTER_CATALOG.slice(4);
    expect(unicode.map((character) => [character.id, character.symbol])).toEqual([
      ['oracle', 'Ω'],
      ['templar', '☥'],
      ['ranger', '♞'],
      ['mystic', '✦'],
    ]);
    for (const character of unicode) {
      expect(getGlyphEncoding(character.symbol)).toBe('unicode');
      expect(character.glyph.baseWeight).toBeGreaterThan(0);
      expect(character.glyph.visualDensity).toBeGreaterThan(0);
    }
    expect(getCharacterDef('oracle').name).toBe('Oracle');
    expect(getCharacterDef('mystic').stats.baseDamage).toBeGreaterThan(
      getCharacterDef('wanderer').stats.baseDamage,
    );
  });

  it('keeps the default Wanderer glyph as @', () => {
    expect(getCharacterDef('wanderer').symbol).toBe('@');
    expect(getCharacterDef('wanderer').stats).toEqual({
      hp: 100,
      maxHp: 100,
      baseSpeed: 5,
      baseDamage: 10,
    });
  });

  it('falls back to Wanderer for unknown ids', () => {
    expect(getCharacterDef('missing').id).toBe('wanderer');
    expect(getCharacterDef(undefined).id).toBe('wanderer');
  });

  it('filters available characters by unlocked ids and keeps catalog order', () => {
    const unlocked = getAvailableCharacters(['medic', 'wanderer']);
    expect(unlocked.map((entry) => entry.id)).toEqual(['wanderer', 'medic']);
    expect(getAvailableCharacters().map((entry) => entry.id)).toEqual(
      CHARACTER_CATALOG.map((entry) => entry.id),
    );
  });
});

describe('Character behaviors', () => {
  it('slides along an obstacle on the free axis', () => {
    const player = createPlayer({ id: 'p', glyph, x: 0, y: 0, baseSpeed: 10 });
    // Block movement when nextY >= 0.5 (a horizontal wall below the player).
    player.isBlocked = (_x, y) => y >= 0.5;
    player.setIntent(1, 1);
    player.updatePosition(0.1);
    expect(player.x).toBeGreaterThan(0);
    expect(player.y).toBe(0);
  });

  it('spreads nearby enemies apart for collective crowding', () => {
    const enemy = createEnemy({
      id: 'e1',
      glyph,
      archetype: 'swarm',
      x: 0,
      y: 0,
    });
    const target = createPlayer({ id: 'p', glyph, x: 5, y: 0, baseSpeed: 1 });
    const neighbor = createEnemy({
      id: 'e2',
      glyph,
      archetype: 'swarm',
      x: 0.1,
      y: 0.2,
    });
    const alone = calculateEnemyIntent(enemy, target, []);
    const crowded = calculateEnemyIntent(enemy, target, [neighbor]);
    expect(alone.x).toBeCloseTo(1, 5);
    expect(alone.y).toBeCloseTo(0, 5);
    // The neighbor pushes the enemy away on the y axis and reduces forward push.
    expect(crowded.x).toBeLessThan(alone.x);
    expect(crowded.y).toBeLessThan(0);
    expect(Math.hypot(crowded.x, crowded.y)).toBeCloseTo(1, 5);
  });

  it('keeps shooter enemies at ranged distance', () => {
    const shooter = createEnemy({ id: 's', glyph, archetype: 'shooter', x: 0, y: 0 });
    const target = createPlayer({ id: 'p', glyph, x: 2, y: 0, baseSpeed: 1 });
    const intent = calculateEnemyIntent(shooter, target, []);
    expect(intent.x).toBeLessThan(0);
    expect(intent.y).toBeCloseTo(0, 5);
  });
});
