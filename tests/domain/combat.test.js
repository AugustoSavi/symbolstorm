/**
 * @vitest
 * Combat domain tests — deterministic, no browser dependencies.
 */
import { describe, it, expect } from 'vitest';
import {
  resolveAttack,
  charactersCollide,
  CombatEventType,
  resolveProjectileHit,
} from '../../src/domain/combat/Combat.js';
import { createGlyph } from '../../src/domain/glyph/index.js';
import {
  createEnemy,
  createPlayer,
  CharacterArchetype,
} from '../../src/domain/character/Character.js';

function makeTarget(id = 't', hp = 100, maxHp = 100, archetype = CharacterArchetype.SWARM) {
  const glyph = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });
  const target = createEnemy({ id, glyph, archetype });
  target.hp = hp;
  target.maxHp = maxHp;
  return target;
}

describe('Combat Domain', () => {
  describe('resolveAttack', () => {
    it('applies damage and emits DamageApplied event', () => {
      const attacker = {
        id: 'a',
        getDerivedStats: () => ({ knockbackResistance: 1, collisionImpact: 1 }),
      };
      const target = makeTarget();
      const { events, target: t } = resolveAttack({ attacker, target, amount: 10 });
      // mitigation = 1/(1+1.2*0.1)≈0.893; finalDamage=Math.round(10*0.893)=9
      expect(t.hp).toBe(91);
      expect(events[0].type).toBe(CombatEventType.DAMAGE_APPLIED);
      expect(events[0].payload.amount).toBe(9);
    });

    it('emits CharacterDefeated when target dies', () => {
      const attacker = {
        id: 'a',
        getDerivedStats: () => ({ knockbackResistance: 1, collisionImpact: 1 }),
      };
      const target = makeTarget('t', 5, 100);
      const { events, target: t } = resolveAttack({ attacker, target, amount: 10 });
      expect(t.hp).toBe(0);
      expect(events.some((e) => e.type === CombatEventType.CHARACTER_DEFEATED)).toBe(true);
    });

    it('applies knockback reduced by target resistance', () => {
      const attacker = {
        id: 'a',
        getDerivedStats: () => ({ knockbackResistance: 1, collisionImpact: 1 }),
      };
      const target = makeTarget();
      const { events } = resolveAttack({ attacker, target, amount: 1, knockback: 10 });
      // target has weight 2 -> knockbackResistance = 1.2 -> capped at 1 -> no knockback
      expect(events.some((e) => e.type === CombatEventType.KNOCKBACK_APPLIED)).toBe(false);
    });
  });

  describe('charactersCollide', () => {
    it('detects overlap', () => {
      const glyph = createGlyph({ symbol: '@', baseWeight: 1, visualDensity: 1 });
      const a = createPlayer({ id: 'a', glyph, x: 0, y: 0 });
      const b = createPlayer({ id: 'b', glyph, x: 1, y: 0 });
      expect(charactersCollide(a, b)).toBe(true);
    });

    it('detects no overlap when far', () => {
      const glyph = createGlyph({ symbol: '@', baseWeight: 1, visualDensity: 1 });
      const a = createPlayer({ id: 'a', glyph, x: 0, y: 0 });
      const b = createPlayer({ id: 'b', glyph, x: 50, y: 50 });
      expect(charactersCollide(a, b)).toBe(false);
    });

    it('does not collide when distance exceeds the fixed base radius sum', () => {
      // Both characters have effective weight 1, so the contact radius
      // sum is 1.0 (baseRadius 0.5 + 0.5); distance 2 is too far.
      const glyph = createGlyph({ symbol: '@', baseWeight: 1, visualDensity: 1 });
      const a = createPlayer({ id: 'a', glyph, x: 0, y: 0 });
      const b = createPlayer({ id: 'b', glyph, x: 2, y: 0 });
      expect(charactersCollide(a, b)).toBe(false);
    });

    it('collides only when distance is within the base radius sum', () => {
      const glyph = createGlyph({ symbol: '@', baseWeight: 1, visualDensity: 1 });
      const a = createPlayer({ id: 'a', glyph, x: 0, y: 0 });
      const b = createPlayer({ id: 'b', glyph, x: 0.5, y: 0 });
      expect(charactersCollide(a, b)).toBe(true);
    });
  });

  describe('resolveProjectileHit', () => {
    it('applies projectile damage to target', () => {
      const projectile = { id: 'proj', baseDamage: 8 };
      const target = makeTarget();
      const { events, target: t } = resolveProjectileHit({ projectile, target });
      // mitigation = 1/(1+1.2*0.1)≈0.893; finalDamage=Math.round(8*0.893)=7
      expect(t.hp).toBe(93);
      expect(events[0].type).toBe(CombatEventType.DAMAGE_APPLIED);
    });
  });
});
