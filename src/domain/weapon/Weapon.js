/**
 * @fileoverview Weapon bounded context.
 *
 * Owns: weapon definitions, attack scheduling, targeting policies, projectiles,
 * upgrades, and Glyph Fusion. Weapons emit attack intents; Combat resolves hits.
 */

import { calculateEffectiveWeight } from '../glyph/';

// ---------------------------------------------------------------------------
// Weapon categories
// ---------------------------------------------------------------------------

export const WeaponCategory = {
  PROJECTILE: 'projectile',
  MELEE: 'melee',
  AREA: 'area',
  SUPPORT: 'support',
};

// ---------------------------------------------------------------------------
// Initial weapon catalog (configuration data)
// ---------------------------------------------------------------------------

export const WEAPON_BASE_DEFS = [
  {
    id: 'particle',
    name: 'Particle',
    symbol: '.',
    baseDamage: 5,
    cooldown: 0.5,
    category: WeaponCategory.PROJECTILE,
  },
  {
    id: 'particle2',
    name: 'Particle2',
    symbol: '-',
    baseDamage: 7,
    cooldown: 0.8,
    category: WeaponCategory.PROJECTILE,
  },
  {
    id: 'blade',
    name: 'Blade',
    symbol: '/',
    baseDamage: 12,
    cooldown: 0.4,
    category: WeaponCategory.MELEE,
  },
  {
    id: 'blade2',
    name: 'Blade2',
    symbol: '\\',
    baseDamage: 14,
    cooldown: 0.5,
    category: WeaponCategory.MELEE,
  },
  {
    id: 'slash',
    name: 'Slash',
    symbol: 'X',
    baseDamage: 10,
    cooldown: 0.6,
    category: WeaponCategory.MELEE,
  },
  {
    id: 'star',
    name: 'Star',
    symbol: '*',
    baseDamage: 15,
    cooldown: 1.0,
    category: WeaponCategory.AREA,
  },
  {
    id: 'wave',
    name: 'Wave',
    symbol: '~',
    baseDamage: 18,
    cooldown: 1.2,
    category: WeaponCategory.AREA,
  },
  {
    id: 'magnet',
    name: 'Magnet',
    symbol: '+',
    baseDamage: 0,
    cooldown: 0.5,
    category: WeaponCategory.SUPPORT,
  },
  {
    id: 'corruptor',
    name: 'Corruptor',
    symbol: '%',
    baseDamage: 0,
    cooldown: 0.5,
    category: WeaponCategory.SUPPORT,
  },
  {
    id: 'fortress',
    name: 'Fortress',
    symbol: '#',
    baseDamage: 0,
    cooldown: 1.0,
    category: WeaponCategory.SUPPORT,
  },
];

/**
 * Looks up a base weapon definition by id.
 * @param {string} id
 * @returns {Object|undefined}
 */
export function getWeaponDef(id) {
  return WEAPON_BASE_DEFS.find((def) => def.id === id);
}

// ---------------------------------------------------------------------------
// Weapon class
// ---------------------------------------------------------------------------

export default class Weapon {
  constructor({ id, name, glyph, baseDamage, cooldown, category }) {
    this.id = id;
    this.name = name;
    this.glyph = glyph;
    this.baseDamage = baseDamage;
    this.cooldown = cooldown;
    this.category = category;
    this.lastAttackTime = null;
  }

  canAttack(currentTime) {
    if (this.lastAttackTime === null) return true;
    return currentTime - this.lastAttackTime >= this.cooldown;
  }

  tryAttack(currentTime) {
    if (!this.canAttack(currentTime)) return null;
    this.lastAttackTime = currentTime;
    return this.emitAttackIntent();
  }

  emitAttackIntent() {
    return { kind: this.category, weaponId: this.id, baseDamage: this.baseDamage };
  }

  getEffectiveWeight() {
    return calculateEffectiveWeight(this.glyph);
  }
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export function createWeapon(config) {
  return new Weapon(config);
}

export function createWeaponFromDef(def, glyph) {
  return new Weapon({ ...def, glyph });
}

// ---------------------------------------------------------------------------
// Glyph Fusion (data-driven)
// ---------------------------------------------------------------------------

/**
 * Fusion recipes: component ids -> result id.
 */
export const FUSION_RECIPES = [
  { components: ['particle', 'particle2'], result: 'wave' },
  { components: ['blade', 'blade2'], result: 'slash' },
  { components: ['star', 'wave'], result: 'corruptor' },
];

export function fuseWeapons(componentIds) {
  if (!Array.isArray(componentIds) || componentIds.length < 2) {
    return { ok: false, error: 'Fusion requires at least two components' };
  }
  const sorted = [...componentIds].sort();
  for (const recipe of FUSION_RECIPES) {
    const recipeSorted = [...recipe.components].sort();
    if (recipeSorted.length === sorted.length && recipeSorted.every((id, i) => id === sorted[i])) {
      return { ok: true, result: recipe.result };
    }
  }
  return { ok: false, error: 'No fusion recipe matches the given components' };
}
