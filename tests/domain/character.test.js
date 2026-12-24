/**
 * @vitest
 * Character domain tests — deterministic, no browser dependencies.
 */
import { describe, it, expect } from 'vitest';
import {
  Character,
  CharacterArchetype,
  CharacterState,
  createPlayer,
  createEnemy,
  calculateEnemyIntent,
} from '../../src/domain/character/Character.js';
import { createGlyph, GlyphCategory } from '../../src/domain/glyph/index.js';

describe('Character Domain', () => {
  describe('createPlayer', () => {
    it('creates a player with correct defaults', () => {
      const glyph = createGlyph({ symbol: '@', baseWeight: 10, visualDensity: 10 });
      const p = createPlayer({ id: 'p1', glyph, x: 5, y: 5 });
      expect(p.id).toBe('p1');
      expect(p.x).toBe(5);
      expect(p.y).toBe(5);
      expect(p.archetype).toBe(CharacterArchetype.PLAYER);
      expect(p.state).toBe(CharacterState.ALIVE);
      expect(p.hp).toBe(100);
      expect(p.maxHp).toBe(100);
    });

    it('has initial zero intent', () => {
      const glyph = createGlyph({ symbol: '@', baseWeight: 10, visualDensity: 10 });
      const p = createPlayer({ id: 'p1', glyph });
      expect(p.intent).toEqual({ x: 0, y: 0 });
    });
  });

  describe('createEnemy', () => {
    it('creates an enemy with archetype-based base stats', () => {
      const glyph = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });
      const e = createEnemy({ id: 'e1', glyph, archetype: CharacterArchetype.SWARM, x: 0, y: 0 });
      expect(e.archetype).toBe(CharacterArchetype.SWARM);
      expect(e.hp).toBe(10);
      expect(e.baseSpeed).toBe(4);
      expect(e.baseDamage).toBe(3);
    });

    it('throws on unknown archetype', () => {
      const glyph = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });
      expect(() => createEnemy({ id: 'e1', glyph, archetype: 'unknown' })).toThrow();
    });
  });

  describe('getEffectiveWeight', () => {
    it('delegates to Glyph policy', () => {
      const glyph = createGlyph({ symbol: '#', baseWeight: 8, visualDensity: 8 });
      const e = createEnemy({ id: 'e1', glyph, archetype: CharacterArchetype.TANK });
      expect(e.getEffectiveWeight()).toBe(16);
    });
  });

  describe('getDerivedStats', () => {
    it('scales HP with weight', () => {
      const glyph = createGlyph({ symbol: '@', baseWeight: 10, visualDensity: 10 }); // weight 20
      const p = createPlayer({ id: 'p1', glyph });
      const stats = p.getDerivedStats();
      // hp = maxHp * (1 + 0.25 * weight) = 100 * (1 + 5) = 600
      expect(stats.hp).toBe(600);
    });

    it('scales damage with weight', () => {
      const glyph = createGlyph({ symbol: '@', baseWeight: 10, visualDensity: 10 });
      const p = createPlayer({ id: 'p1', glyph });
      const stats = p.getDerivedStats();
      // damage = baseDamage * (1 + 0.15 * weight) = 10 * (1 + 3) = 40
      expect(stats.damage).toBe(40);
    });

    it('reduces speed with weight', () => {
      const glyph = createGlyph({ symbol: '@', baseWeight: 10, visualDensity: 10 });
      const p = createPlayer({ id: 'p1', glyph });
      const stats = p.getDerivedStats();
      // speed = baseSpeed / (1 + 0.08 * weight) = 5 / (1 + 1.6) ≈ 1.923
      expect(stats.speed).toBeCloseTo(1.923, 2);
    });

    it('ensures minimum speed of 0.1', () => {
      const heavy = createGlyph({ symbol: '&', baseWeight: 1000, visualDensity: 1000 });
      const e = createEnemy({ id: 'e1', glyph: heavy, archetype: CharacterArchetype.TANK });
      expect(e.getDerivedStats().speed).toBeGreaterThanOrEqual(0.1);
    });
  });

  describe('takeDamage / heal / isAlive', () => {
    it('reduces hp and dies at 0', () => {
      const glyph = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });
      const e = createEnemy({ id: 'e1', glyph, archetype: CharacterArchetype.SWARM });
      const died = e.takeDamage(5);
      expect(e.hp).toBe(5);
      expect(died).toBe(false);
      expect(e.isAlive()).toBe(true);
      const died2 = e.takeDamage(10);
      expect(e.hp).toBe(0);
      expect(died2).toBe(true);
      expect(e.state).toBe(CharacterState.DEAD);
      expect(e.isAlive()).toBe(false);
    });

    it('heals up to maxHp', () => {
      const glyph = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });
      const e = createEnemy({ id: 'e1', glyph, archetype: CharacterArchetype.SWARM });
      e.takeDamage(5);
      e.heal(100);
      expect(e.hp).toBe(e.maxHp);
    });
  });

  describe('updatePosition', () => {
    it('moves based on intent, speed, and dt', () => {
      const glyph = createGlyph({ symbol: '@', baseWeight: 1, visualDensity: 1 }); // weight 2, speed ~4.16
      const p = createPlayer({ id: 'p1', glyph, x: 0, y: 0 });
      p.setIntent(1, 0);
      p.updatePosition(1); // 1 second
      expect(p.x).toBeGreaterThan(0);
      expect(p.y).toBe(0);
    });

    it('does not move when dead', () => {
      const glyph = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });
      const e = createEnemy({ id: 'e1', glyph, archetype: CharacterArchetype.SWARM });
      e.takeDamage(100); // dead
      e.setIntent(1, 0);
      e.updatePosition(1);
      expect(e.x).toBe(0);
    });
  });

  describe('calculateEnemyIntent', () => {
    it('swarm moves toward player when far', () => {
      const glyph = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });
      const player = createPlayer({
        id: 'p',
        glyph: createGlyph({ symbol: '@', baseWeight: 1, visualDensity: 1 }),
        x: 10,
        y: 0,
      });
      const enemy = createEnemy({
        id: 'e',
        glyph,
        archetype: CharacterArchetype.SWARM,
        x: 0,
        y: 0,
      });
      const intent = calculateEnemyIntent(enemy, player);
      expect(intent.x).toBeCloseTo(1, 2);
    });

    it('shooter keeps distance when too close', () => {
      const glyph = createGlyph({ symbol: '*', baseWeight: 5, visualDensity: 5 });
      const player = createPlayer({
        id: 'p',
        glyph: createGlyph({ symbol: '@', baseWeight: 1, visualDensity: 1 }),
        x: 2,
        y: 0,
      });
      const enemy = createEnemy({
        id: 'e',
        glyph,
        archetype: CharacterArchetype.SHOOTER,
        x: 0,
        y: 0,
      });
      const intent = calculateEnemyIntent(enemy, player);
      expect(intent.x).toBeCloseTo(-1, 2); // move away
    });

    it('shooter approaches when too far', () => {
      const glyph = createGlyph({ symbol: '*', baseWeight: 5, visualDensity: 5 });
      const player = createPlayer({
        id: 'p',
        glyph: createGlyph({ symbol: '@', baseWeight: 1, visualDensity: 1 }),
        x: 15,
        y: 0,
      });
      const enemy = createEnemy({
        id: 'e',
        glyph,
        archetype: CharacterArchetype.SHOOTER,
        x: 0,
        y: 0,
      });
      const intent = calculateEnemyIntent(enemy, player);
      expect(intent.x).toBeCloseTo(1, 2); // approach
    });
  });
});
