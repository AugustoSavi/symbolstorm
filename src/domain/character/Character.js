/**
 * @fileoverview Character bounded context.
 *
 * Owns: Player, enemy archetypes, character stats, movement intent/state,
 * health, and enemy behavior models.
 * Consumes Glyph public contracts for effective weight.
 */

import { calculateEffectiveWeight } from '../glyph/';
import enemyConfig from '../../../config/enemies.json';

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

/**
 * Character archetypes (data-driven).
 * @enum {string}
 */
export const CharacterArchetype = {
  SWARM: 'swarm',
  RUNNER: 'runner',
  TANK: 'tank',
  SHOOTER: 'shooter',
  CORRUPTOR: 'corruptor',
  ELITE: 'elite',
  BOSS: 'boss',
  PLAYER: 'player',
};

/**
 * Character states.
 * @enum {string}
 */
export const CharacterState = {
  ALIVE: 'ALIVE',
  DEAD: 'DEAD',
};

// Derive base stats from config JSON
const ARCHETYPE_BASE_STATS = enemyConfig.archetypes;

// Player stats (separate from enemy config)
const PLAYER_BASE_STATS = enemyConfig.player;

// ---------------------------------------------------------------------------
// Character class
// ---------------------------------------------------------------------------

/**
 * @param {Object} config - Character configuration.
 * @param {string} config.id - Unique character ID.
 * @param {import('../glyph/index.js').Glyph} config.glyph - Glyph/symbol.
 * @param {number} [config.x=0] - World X position.
 * @param {number} [config.y=0] - World Y position.
 * @param {number} [config.hp=10] - Current HP.
 * @param {number} [config.maxHp=10] - Maximum HP.
 * @param {number} [config.baseSpeed=4] - Base movement speed.
 * @param {number} [config.baseDamage=3] - Base damage per attack.
 * @param {string} config.archetype - Archetype name.
 */
export class Character {
  constructor({
    id,
    glyph,
    x = 0,
    y = 0,
    hp = 10,
    maxHp = 10,
    baseSpeed = 4,
    baseDamage = 3,
    archetype,
  }) {
    this.id = id;
    this.glyph = glyph;
    this.x = x;
    this.y = y;
    this.hp = Math.max(0, hp);
    this.maxHp = maxHp;
    this.baseSpeed = baseSpeed;
    this.baseDamage = baseDamage;
    this.archetype = archetype;
    this.state = CharacterState.ALIVE;
    this.intent = { x: 0, y: 0 };
    /** Optional collision predicate set by the application layer. Returns true when blocked. */
    this.isBlocked = null;
    /** Movement speed multiplier from temporary effects (dash, slow, terrain). */
    this.speedMultiplier = 1;
    /** Temporary damage multiplier from buffs/corruption. */
    this.damageMultiplier = 1;
  }

  /**
   * Applies damage. Sets state to DEAD if hp reaches 0.
   * @param {number} amount
   * @returns {boolean} True if this damage was lethal.
   */
  takeDamage(amount) {
    const damage = Math.max(0, amount);
    this.hp = Math.max(0, this.hp - damage);
    if (this.hp <= 0) {
      this.state = CharacterState.DEAD;
      return true;
    }
    return false;
  }

  /**
   * Heals the character (capped at maxHp).
   * @param {number} amount
   */
  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + Math.max(0, amount));
  }

  /**
   * Whether the character is alive.
   * @returns {boolean}
   */
  isAlive() {
    return this.state === CharacterState.ALIVE && this.hp > 0;
  }

  /**
   * Sets a movement intent (direction vector).
   * @param {number} x
   * @param {number} y
   */
  setIntent(x, y) {
    this.intent = { x, y };
  }

  /**
   * Updates position based on intent and speed (world coordinates).
   * @param {number} dt - Delta time in seconds.
   */
  updatePosition(dt) {
    if (!this.isAlive()) return;
    const derived = this.getDerivedStats();
    const dx = this.intent.x * derived.speed * dt;
    const dy = this.intent.y * derived.speed * dt;
    if (typeof this.isBlocked === 'function') {
      // Resolve each axis independently so characters can slide along obstacles.
      const nextX = this.x + dx;
      if (!this.isBlocked(nextX, this.y)) this.x = nextX;
      const nextY = this.y + dy;
      if (!this.isBlocked(this.x, nextY)) this.y = nextY;
      return;
    }
    this.x += dx;
    this.y += dy;
  }

  /**
   * Gets derived stats including speed modified by weight.
   * @returns {{hp:number, speed:number, damage:number}}
   */
  getDerivedStats() {
    const weight = calculateEffectiveWeight(this.glyph);
    const hp = this.maxHp * (1 + 0.25 * weight);
    const baseSpeed = Math.max(0.1, this.baseSpeed / (1 + 0.08 * weight));
    const speed = baseSpeed * (this.speedMultiplier ?? 1);
    const damage = this.baseDamage * (1 + 0.15 * weight) * (this.damageMultiplier ?? 1);
    const knockbackResistance = 1 + weight * 0.1;
    const collisionImpact = weight * 0.5;
    return { hp, speed, damage, knockbackResistance, collisionImpact };
  }

  /**
   * Returns the effective weight from the character's glyph.
   * @returns {number} Effective weight.
   */
  getEffectiveWeight() {
    return calculateEffectiveWeight(this.glyph);
  }
}

/**
 * Creates a player character.
 * @param {Object} config
 * @param {string} config.id
 * @param {import('../glyph/index.js').Glyph} config.glyph
 * @param {number} [config.x=0]
 * @param {number} [config.y=0]
 * @returns {Character}
 */
export function createPlayer({
  id,
  glyph,
  x = 0,
  y = 0,
  hp = PLAYER_BASE_STATS.hp,
  maxHp = PLAYER_BASE_STATS.maxHp,
  baseSpeed = PLAYER_BASE_STATS.baseSpeed,
  baseDamage = PLAYER_BASE_STATS.baseDamage,
}) {
  return new Character({
    id,
    glyph,
    x,
    y,
    hp,
    maxHp,
    baseSpeed,
    baseDamage,
    archetype: CharacterArchetype.PLAYER,
  });
}

/**
 * Creates an enemy character from an archetype and glyph.
 * @param {Object} config
 * @param {string} config.id
 * @param {import('../glyph/index.js').Glyph} config.glyph
 * @param {string} config.archetype
 * @param {number} [config.x=0]
 * @param {number} [config.y=0]
 * @returns {Character}
 * @throws {Error} If archetype has no base stats.
 */
export function createEnemy({ id, glyph, archetype, x = 0, y = 0 }) {
  const base = ARCHETYPE_BASE_STATS[archetype];
  if (!base) {
    throw new Error(`Unknown archetype: ${archetype}`);
  }
  return new Character({
    id,
    glyph,
    x,
    y,
    ...base,
    archetype,
  });
}

// ---------------------------------------------------------------------------
// Enemy behavior model (simple intent policy)
// ---------------------------------------------------------------------------

/**
 * Calculates movement intent for an enemy toward/away from a target.
 * Returns normalized values (-1 to 1).
 * Intent.x > 0 means move toward target.x direction.
 * Intent.x < 0 means move opposite direction.
 *
 * @param {Character} enemy
 * @param {Character} target
 * @returns {{x: number, y: number}}
 */
export function calculateEnemyIntent(enemy, target, neighbors = []) {
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;

  // desiredDistance per archetype; 0 means close in on target
  let desiredDistance = 0;
  switch (enemy.archetype) {
    case CharacterArchetype.SWARM:
    case CharacterArchetype.RUNNER:
      desiredDistance = 0;
      break;
    case CharacterArchetype.TANK:
      desiredDistance = 2;
      break;
    case CharacterArchetype.SHOOTER:
      desiredDistance = 4;
      break;
    case CharacterArchetype.CORRUPTOR:
      desiredDistance = 1;
      break;
    case CharacterArchetype.ELITE:
    case CharacterArchetype.BOSS:
      desiredDistance = 0;
      break;
    default:
      desiredDistance = 0;
  }

  const dxNorm = dx / dist;
  const dyNorm = dy / dist;

  // If desired distance > 0 and we're closer than desired, move away
  if (desiredDistance > 0 && dist < desiredDistance) {
    return { x: -dxNorm, y: -dyNorm };
  }

  // Collective behavior: light enemies spread out from nearby allies so groups
  // surround rather than stack on a single point.
  let separationX = 0;
  let separationY = 0;
  if (Array.isArray(neighbors)) {
    for (const other of neighbors) {
      if (!other || other.id === enemy.id) continue;
      const ox = enemy.x - other.x;
      const oy = enemy.y - other.y;
      const od = Math.hypot(ox, oy);
      if (od > 0 && od < 1.2) {
        separationX += ox / od;
        separationY += oy / od;
      }
    }
  }
  const mixNorm = 0.35;
  const sx = dxNorm + separationX * mixNorm;
  const sy = dyNorm + separationY * mixNorm;
  const length = Math.hypot(sx, sy) || 1;
  return { x: sx / length, y: sy / length };
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export const { SWARM, RUNNER, TANK, SHOOTER, CORRUPTOR, ELITE, BOSS, PLAYER } = CharacterArchetype;

export { ARCHETYPE_BASE_STATS, PLAYER_BASE_STATS };
