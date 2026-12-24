/**
 * @vitest
 * Weapon domain tests — deterministic, no browser dependencies.
 */
import { describe, it, expect } from 'vitest';
import Weapon, {
  WeaponCategory,
  WEAPON_BASE_DEFS,
  createWeapon,
  createWeaponFromDef,
  fuseWeapons,
  FUSION_RECIPES,
} from '../../src/domain/weapon/Weapon.js';
import { createGlyph } from '../../src/domain/glyph/index.js';

describe('Weapon Domain', () => {
  const glyph = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });

  describe('Weapon class', () => {
    it('starts with lastAttackTime null and can attack immediately', () => {
      const w = new Weapon({
        id: 'w1',
        name: 'Test',
        glyph,
        baseDamage: 5,
        cooldown: 1.0,
        category: WeaponCategory.PROJECTILE,
      });
      expect(w.lastAttackTime).toBeNull();
      expect(w.canAttack(0)).toBe(true);
    });

    it('tryAttack returns intent and updates lastAttackTime', () => {
      const w = new Weapon({
        id: 'w1',
        name: 'Test',
        glyph,
        baseDamage: 5,
        cooldown: 1.0,
        category: WeaponCategory.PROJECTILE,
      });
      const intent = w.tryAttack(10);
      expect(intent).not.toBeNull();
      expect(intent.kind).toBe(WeaponCategory.PROJECTILE);
      expect(intent.weaponId).toBe('w1');
      expect(intent.baseDamage).toBe(5);
      expect(w.lastAttackTime).toBe(10);
    });

    it('respects cooldown', () => {
      const w = new Weapon({
        id: 'w1',
        name: 'Test',
        glyph,
        baseDamage: 5,
        cooldown: 1.0,
        category: WeaponCategory.PROJECTILE,
      });
      w.tryAttack(10);
      const intent = w.tryAttack(10.5);
      expect(intent).toBeNull();
      const intent2 = w.tryAttack(11.1);
      expect(intent2).not.toBeNull();
    });
  });

  describe('createWeapon / createWeaponFromDef', () => {
    it('creates a weapon from config', () => {
      const w = createWeapon({
        id: 'w1',
        name: 'Test',
        glyph,
        baseDamage: 7,
        cooldown: 0.5,
        category: WeaponCategory.MELEE,
      });
      expect(w.baseDamage).toBe(7);
      expect(w.cooldown).toBe(0.5);
      expect(w.category).toBe(WeaponCategory.MELEE);
    });

    it('creates a weapon from a base def + glyph', () => {
      const def = WEAPON_BASE_DEFS[0];
      const w = createWeaponFromDef(def, glyph);
      expect(w.id).toBe(def.id);
      expect(w.baseDamage).toBe(def.baseDamage);
      expect(w.cooldown).toBe(def.cooldown);
    });
  });

  describe('fuseWeapons', () => {
    it('fuses particle + particle2 -> wave', () => {
      const result = fuseWeapons(['particle', 'particle2']);
      expect(result.ok).toBe(true);
      expect(result.result).toBe('wave');
    });

    it('fuses blade + blade2 -> slash', () => {
      const result = fuseWeapons(['blade', 'blade2']);
      expect(result.ok).toBe(true);
      expect(result.result).toBe('slash');
    });

    it('rejects the old duplicate blade + blade combination', () => {
      const result = fuseWeapons(['blade', 'blade']);
      expect(result.ok).toBe(false);
    });

    it('includes Blade2 as a distinct melee weapon in the catalog', () => {
      const blade = WEAPON_BASE_DEFS.find((def) => def.id === 'blade');
      const blade2 = WEAPON_BASE_DEFS.find((def) => def.id === 'blade2');
      expect(blade).toBeTruthy();
      expect(blade2).toBeTruthy();
      expect(blade2.name).toBe('Blade2');
      expect(blade2.symbol).toBe('\\');
      expect(blade2.category).toBe(WeaponCategory.MELEE);
      expect(blade2.baseDamage).toBeGreaterThan(0);
      expect(blade2.cooldown).toBeGreaterThan(0);
    });

    it('fuses star + wave -> corruptor', () => {
      const result = fuseWeapons(['star', 'wave']);
      expect(result.ok).toBe(true);
      expect(result.result).toBe('corruptor');
    });

    it('rejects unknown component combination', () => {
      const result = fuseWeapons(['particle', 'blade']);
      expect(result.ok).toBe(false);
    });

    it('requires at least two components', () => {
      const result = fuseWeapons(['particle']);
      expect(result.ok).toBe(false);
    });

    it('is order-insensitive', () => {
      const a = fuseWeapons(['particle2', 'particle']);
      const b = fuseWeapons(['particle', 'particle2']);
      expect(a.result).toBe(b.result);
    });
  });

  describe('getEffectiveWeight', () => {
    it('delegates to Glyph policy', () => {
      const heavy = createGlyph({ symbol: '#', baseWeight: 8, visualDensity: 8 });
      const w = new Weapon({
        id: 'w',
        name: 'Test',
        glyph: heavy,
        baseDamage: 0,
        cooldown: 1,
        category: WeaponCategory.MELEE,
      });
      expect(w.getEffectiveWeight()).toBe(16);
    });
  });
});
