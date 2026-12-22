/**
 * @vitest
 * Enemy catalog domain tests — catalog invariants and factory behavior.
 */
import { describe, it, expect } from 'vitest';
import { ENEMY_CATALOG, createEnemyFromType } from '../../src/domain/character/EnemyCatalog.js';
import { Character } from '../../src/domain/character/Character.js';
import {
  GlyphCategory,
  GlyphEncoding,
  calculateEffectiveWeight,
  getGlyphMetrics,
} from '../../src/domain/glyph/index.js';

const BASE_ARCHETYPES = ['swarm', 'runner', 'tank', 'shooter', 'corruptor', 'elite', 'boss'];
const ASCII_GLYPH_SYMBOLS = ['.', ',', ':', '+', '#', '%', '&', '@', '*', '~', '$', 'o'];
const ARCHETYPE_GLYPH_CATEGORY = {
  swarm: GlyphCategory.SWARM,
  runner: GlyphCategory.RUNNER,
  tank: GlyphCategory.TANK,
  shooter: GlyphCategory.SHOOTER,
  corruptor: GlyphCategory.CORRUPTOR,
  elite: GlyphCategory.ELITE,
  boss: GlyphCategory.BOSS,
};

describe('EnemyCatalog domain', () => {
  it('contains 256 entries: 200 ASCII and 56 Unicode', () => {
    expect(ENEMY_CATALOG).toHaveLength(256);
    const ascii = ENEMY_CATALOG.filter(
      (entry) => getGlyphMetrics(entry.symbol).encoding === GlyphEncoding.ASCII,
    );
    const unicode = ENEMY_CATALOG.filter(
      (entry) => getGlyphMetrics(entry.symbol).encoding === GlyphEncoding.UNICODE,
    );
    expect(ascii).toHaveLength(200);
    expect(unicode).toHaveLength(56);
    for (const entry of ascii) {
      expect(ASCII_GLYPH_SYMBOLS).toContain(entry.symbol);
    }
    for (const entry of unicode) {
      expect(ASCII_GLYPH_SYMBOLS).not.toContain(entry.symbol);
      expect(getGlyphMetrics(entry.symbol).cellWidth).toBe(1);
    }
  });

  it('has unique ids and names', () => {
    const ids = ENEMY_CATALOG.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    const names = ENEMY_CATALOG.map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('gives every archetype eight distinct Unicode glyph variants', () => {
    for (const archetype of BASE_ARCHETYPES) {
      const unicode = ENEMY_CATALOG.filter(
        (entry) =>
          entry.archetype === archetype &&
          getGlyphMetrics(entry.symbol).encoding === GlyphEncoding.UNICODE,
      );
      expect(unicode).toHaveLength(8);
      expect(new Set(unicode.map((entry) => entry.symbol)).size).toBe(8);
      expect(new Set(unicode.map((entry) => `${entry.archetype}/${entry.symbol}`)).size).toBe(8);
      for (const entry of unicode) {
        expect(entry.id).toMatch(/^enemy-\d{3}$/);
        expect(entry.name).toBeTruthy();
      }
    }
  });

  it('validates required fields and glyph definitions for every entry', () => {
    for (const entry of ENEMY_CATALOG) {
      expect(typeof entry.id).toBe('string');
      expect(entry.id.length).toBeGreaterThan(0);
      expect(typeof entry.name).toBe('string');
      expect(BASE_ARCHETYPES).toContain(entry.archetype);
      const metrics = getGlyphMetrics(entry.symbol);
      expect(['ascii', 'unicode']).toContain(metrics.encoding);
      expect(Number.isInteger(entry.baseWeight) && entry.baseWeight >= 1).toBe(true);
      expect(entry.visualDensity >= 1).toBe(true);
      expect(entry.hp >= 1).toBe(true);
      expect(entry.maxHp >= 1).toBe(true);
      expect(entry.baseSpeed >= 0).toBe(true);
      expect(entry.baseDamage >= 0).toBe(true);
      expect(entry.spawnRate >= 0).toBe(true);
      expect(entry.availableAtSeconds >= 0).toBe(true);
      expect(entry.hp).toBe(entry.maxHp);
    }
  });

  it('creates a Character from a catalog entry', () => {
    const def = ENEMY_CATALOG.find((entry) => entry.id === 'enemy-001');
    const enemy = createEnemyFromType({ id: 'enemy-1', enemyType: 'enemy-001', x: 3, y: 4 });
    expect(enemy).toBeInstanceOf(Character);
    expect(enemy.id).toBe('enemy-1');
    expect(enemy.x).toBe(3);
    expect(enemy.y).toBe(4);
    expect(enemy.hp).toBe(def.hp);
    expect(enemy.maxHp).toBe(def.maxHp);
    expect(enemy.baseSpeed).toBe(def.baseSpeed);
    expect(enemy.baseDamage).toBe(def.baseDamage);
    expect(enemy.archetype).toBe(def.archetype);
    expect(enemy.glyph.symbol).toBe(def.symbol);
    expect(enemy.glyph.baseWeight).toBe(def.baseWeight);
    expect(enemy.glyph.visualDensity).toBe(def.visualDensity);
  });

  it('defaults coordinates to 0', () => {
    const enemy = createEnemyFromType({ id: 'enemy-1', enemyType: 'enemy-002' });
    expect(enemy.x).toBe(0);
    expect(enemy.y).toBe(0);
  });

  it('creates Unicode enemies with archetype glyph categories and explicit weights', () => {
    const def = ENEMY_CATALOG.find(
      (entry) => entry.id === 'enemy-201' && getGlyphMetrics(entry.symbol).encoding === 'unicode',
    );
    expect(def).toBeDefined();
    const enemy = createEnemyFromType({ id: 'unicode-1', enemyType: def.id, x: 2, y: 5 });
    expect(enemy).toBeInstanceOf(Character);
    expect(enemy.glyph.symbol).toBe(def.symbol);
    expect(enemy.glyph.encoding).toBe(GlyphEncoding.UNICODE);
    expect(enemy.glyph.category).toBe(ARCHETYPE_GLYPH_CATEGORY[def.archetype]);
    expect(enemy.glyph.cellWidth).toBe(1);
    expect(calculateEffectiveWeight(enemy.glyph)).toBe(def.baseWeight + def.visualDensity);
    expect(enemy.hp).toBe(def.hp);
    expect(enemy.archetype).toBe(def.archetype);
  });

  it('throws on missing id', () => {
    expect(() => createEnemyFromType({ enemyType: 'enemy-001' })).toThrow(TypeError);
  });

  it('throws on unknown enemy type', () => {
    expect(() => createEnemyFromType({ id: 'e1', enemyType: 'enemy-999' })).toThrow(
      /Unknown enemy type/,
    );
  });

  it('throws on non-numeric coordinates', () => {
    expect(() => createEnemyFromType({ id: 'e1', enemyType: 'enemy-001', x: 'a' })).toThrow(
      TypeError,
    );
    expect(() => createEnemyFromType({ id: 'e1', enemyType: 'enemy-001', y: null })).toThrow(
      TypeError,
    );
  });
});
