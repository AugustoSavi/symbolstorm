/**
 * @fileoverview Glyph port definition (contract only).
 *
 * The Glyph bounded context owns: identity, symbol metadata, visual density,
 * base weight, modifiers, and effective-weight rules. Consumers (Character,
 * Weapon, World) must not infer power from ASCII/Unicode code points.
 * Glyph symbols may be ASCII or a single Unicode grapheme cluster; the domain
 * exposes encoding and cellWidth so presentation can render both correctly.
 *
 * This file documents the public contract. The Glyph domain module implements
 * the behaviour; application coordinates through these contracts.
 */

/**
 * Glyph categories (from the bounded context).
 * @enum {string}
 */
export const GlyphCategory = {
  /** Swarm-style enemies (`.`, `,`) */
  SWARM: 'swarm',
  /** Fast enemies (`,`) */
  RUNNER: 'runner',
  /** Tank-style enemies (`#`) */
  TANK: 'tank',
  /** Shooter enemies (`*`) */
  SHOOTER: 'shooter',
  /** Corruptor enemies (`%`) */
  CORRUPTOR: 'corruptor',
  /** Elite enemies (`&`) */
  ELITE: 'elite',
  /** Boss enemies (`@`) */
  BOSS: 'boss',
  /** Player glyph */
  PLAYER: 'player',
  /** Projectile */
  PROJECTILE: 'projectile',
  /** Area effect */
  AREA: 'area',
  /** Support */
  SUPPORT: 'support',
};

/**
 * Glyph metadata returned by the Glyph domain port.
 *
 * @typedef {Object} GlyphInfo
 * @property {string} symbol - The character symbol (ASCII or single Unicode grapheme).
 * @property {string} encoding - Derived encoding: `ascii` or `unicode`.
 * @property {number} cellWidth - Monospace cell width: 1 narrow, 2 wide.
 * @property {number} baseWeight - The glyph's base weight (B in W = B + D + M).
 * @property {number} visualDensity - The glyph's visual density (D in W = B + D + M).
 * @property {number} effectiveWeight - The computed effective weight after modifiers.
 * @property {Array<{type: string, value: number, duration?: number}>} modifiers - Active modifiers (M in W = B + D + M).
 * @property {string} category - The glyph category.
 * @property {string|null} elementalAffinity - Optional elemental affinity.
 * @property {string|null} rarity - Optional rarity.
 */

/**
 * Glyph weight modifier structure.
 *
 * @typedef {Object} GlyphModifier
 * @property {string} type - The modifier type (e.g. 'temporary', 'permanent', 'corruption').
 * @property {number} value - The modifier value (can be positive or negative).
 * @property {number} duration - Number of simulation steps remaining; 0 or undefined if permanent.
 */

/**
 * Glyph definition input for creating a glyph.
 *
 * @typedef {Object} GlyphDefinition
 * @property {string} symbol - The glyph's character symbol.
 * @property {number} baseWeight - The base weight (B component). Must be >= 0.
 * @property {number} visualDensity - The visual density (D component). Must be >= 0.
 * @property {Array<{type: string, value: number, duration?: number}>} [modifiers] - Initial modifiers.
 * @property {string} [category] - The glyph category.
 * @property {string|null} [elementalAffinity] - Optional elemental affinity.
 * @property {string|null} [rarity] - Optional rarity.
 */

/**
 * GlyphWeightCalculation is the result of effective-weight computation.
 *
 * @typedef {Object} GlyphWeightCalculation
 * @property {number} baseWeight
 * @property {number} visualDensity
 * @property {number} modifiersSum
 * @property {number} effectiveWeight
 */
