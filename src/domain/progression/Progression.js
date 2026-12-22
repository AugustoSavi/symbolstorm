/**
 * @fileoverview Progression bounded context.
 *
 * Owns: XP award and level threshold policies, level-up choice generation,
 * upgrade eligibility/stacking/caps, and run rewards.
 *
 * Run-local progression is separate from permanent progression.
 * Reward generation is deterministic through injected randomness.
 */

// ---------------------------------------------------------------------------
// XP and levels
// ---------------------------------------------------------------------------

/**
 * XP required for a level: thresholds grow geometrically (configurable).
 * @param {number} level - The target level (1-based).
 * @param {number} [baseXp=100] - XP needed for level 2.
 * @param {number} [growth=1.25] - Threshold growth per level.
 * @returns {number} XP required to go from (level-1) to level.
 */
export function xpForLevel(level, baseXp = 100, growth = 1.25) {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`Level must be a positive integer, got ${level}`);
  }
  if (!Number.isFinite(baseXp) || baseXp < 1 || !Number.isFinite(growth) || growth < 1) {
    throw new RangeError('XP thresholds require baseXp >= 1 and growth >= 1');
  }
  if (level === 1) return 0;
  return Math.round(baseXp * Math.pow(growth, level - 2));
}

/**
 * Upgrade catalog: data-driven definitions.
 * @enum {Object}
 */
export const UPGRADE_CATALOG = [
  {
    id: 'damage-up',
    name: 'Damage +',
    maxStacks: 5,
    effect: { stat: 'damage', type: 'percent', value: 0.1 },
  },
  {
    id: 'speed-up',
    name: 'Speed +',
    maxStacks: 5,
    effect: { stat: 'speed', type: 'percent', value: 0.08 },
  },
  {
    id: 'hp-up',
    name: 'Max HP +',
    maxStacks: 5,
    effect: { stat: 'maxHp', type: 'flat', value: 20 },
  },
  {
    id: 'cooldown-down',
    name: 'Cooldown -',
    maxStacks: 3,
    effect: { stat: 'cooldown', type: 'percent', value: -0.1 },
  },
  {
    id: 'range-up',
    name: 'Attack Range +',
    description: 'Attacks can target enemies farther away (+4 tiles per stack).',
    maxStacks: 5,
    effect: { stat: 'attackRange', type: 'flat', value: 4 },
  },
  {
    id: 'double-hit',
    name: 'Double Hit',
    description: 'Each attack hits one additional nearby enemy.',
    maxStacks: 2,
    effect: { stat: 'extraTargets', type: 'flat', value: 1 },
  },
  {
    id: 'crit-chance',
    name: 'Critical Chance +',
    description: '10% chance per stack to deal a critical hit.',
    maxStacks: 5,
    effect: { stat: 'critChance', type: 'flat', value: 0.1 },
  },
  {
    id: 'crit-damage',
    name: 'Critical Damage +',
    description: 'Critical hits deal an extra +50% damage per stack.',
    maxStacks: 3,
    effect: { stat: 'critDamage', type: 'flat', value: 0.5 },
  },
  {
    id: 'lifesteal',
    name: 'Life Steal',
    description: 'Heal 1 HP for every enemy hit.',
    maxStacks: 5,
    effect: { stat: 'lifesteal', type: 'flat', value: 1 },
  },
  {
    id: 'armor',
    name: 'Armor',
    description: 'Take 8% less contact damage per stack.',
    maxStacks: 5,
    effect: { stat: 'damageReduction', type: 'flat', value: 0.08 },
  },
  {
    id: 'regen',
    name: 'Regeneration',
    description: 'Regenerate 0.5 HP per second per stack.',
    maxStacks: 5,
    effect: { stat: 'regen', type: 'flat', value: 0.5 },
  },
  {
    id: 'execute',
    name: 'Execute',
    description: 'Deal +50% damage to enemies below 30% HP.',
    maxStacks: 3,
    effect: { stat: 'executeBonus', type: 'flat', value: 0.5 },
  },
  {
    id: 'first-strike',
    name: 'First Strike',
    description: 'Deal +100% damage to enemies at full HP.',
    maxStacks: 1,
    effect: { stat: 'firstStrikeBonus', type: 'flat', value: 1 },
  },
  {
    id: 'giant-slayer',
    name: 'Giant Slayer',
    description: 'Deal +25% damage to tank, elite, and boss enemies.',
    maxStacks: 3,
    effect: { stat: 'giantSlayer', type: 'flat', value: 0.25 },
  },
  {
    id: 'swarm-slayer',
    name: 'Swarm Slayer',
    description: 'Deal +25% damage to swarm and runner enemies.',
    maxStacks: 3,
    effect: { stat: 'swarmSlayer', type: 'flat', value: 0.25 },
  },
  {
    id: 'xp-gain',
    name: 'XP Gain +',
    description: 'Gain 15% more XP from every defeated enemy.',
    maxStacks: 5,
    effect: { stat: 'xpGain', type: 'flat', value: 0.15 },
  },
  {
    id: 'thorns',
    name: 'Thorns',
    description: 'Enemies that hit you take 10 damage.',
    maxStacks: 5,
    effect: { stat: 'thorns', type: 'flat', value: 10 },
  },
  {
    id: 'dodge',
    name: 'Dodge',
    description: '5% chance per stack to avoid contact damage.',
    maxStacks: 5,
    effect: { stat: 'dodge', type: 'flat', value: 0.05 },
  },
  {
    id: 'bloodlust',
    name: 'Bloodlust',
    description: 'Heal 5 HP whenever you defeat an enemy.',
    maxStacks: 5,
    effect: { stat: 'healOnKill', type: 'flat', value: 5 },
  },
];

/**
 * Passive ability catalog (data-driven, configurable). A run may hold up to
 * MAX_PASSIVES passive abilities; each can be taken once.
 */
export const MAX_PASSIVES = 6;

export const PASSIVE_CATALOG = [
  {
    id: 'swift',
    name: 'Swift',
    symbol: '>',
    description: '+8% movement speed.',
    effect: { stat: 'speed', type: 'percent', value: 0.08 },
  },
  {
    id: 'tough',
    name: 'Toughness',
    symbol: '#',
    description: '+25 max HP.',
    effect: { stat: 'maxHp', type: 'flat', value: 25 },
  },
  {
    id: 'focused',
    name: 'Focused',
    symbol: '*',
    description: '+10% weapon damage.',
    effect: { stat: 'damage', type: 'percent', value: 0.1 },
  },
  {
    id: 'aegis',
    name: 'Aegis',
    symbol: '+',
    description: 'Take 8% less damage from attacks.',
    effect: { stat: 'armor', type: 'flat', value: 0.08 },
  },
  {
    id: 'vital',
    name: 'Vitality',
    symbol: 'o',
    description: 'Regenerate 0.4 HP per second.',
    effect: { stat: 'regen', type: 'flat', value: 0.4 },
  },
  {
    id: 'greed',
    name: 'Greed',
    symbol: '$',
    description: 'Pickup collection radius +2 tiles.',
    effect: { stat: 'pickupRadius', type: 'flat', value: 2 },
  },
  {
    id: 'charged',
    name: 'Charged',
    symbol: '!',
    description: '+20 max energy and refill 20 energy.',
    effect: { stat: 'energy', type: 'flat', value: 20 },
  },
  {
    id: 'keen',
    name: 'Keen Eye',
    symbol: '%',
    description: '+5% critical hit chance.',
    effect: { stat: 'critChance', type: 'flat', value: 0.05 },
  },
];

/**
 * Looks up a passive ability definition by id.
 * @param {string} id
 * @returns {Object|undefined}
 */
export function getPassiveDef(id) {
  return PASSIVE_CATALOG.find((def) => def.id === id);
}

/**
 * Computes a single upgrade stack against a non-negative stat. Percent effects
 * compound, while flat effects are added. Stack caps are enforced separately.
 * @param {number} currentValue
 * @param {{type: string, value: number}} effect
 * @returns {number}
 */
export function calculateUpgradeValue(currentValue, effect) {
  if (!Number.isFinite(currentValue) || currentValue < 0 || !Number.isFinite(effect?.value)) {
    throw new RangeError('Upgrade values must be finite, with a non-negative current stat');
  }
  let result;
  if (effect.type === 'percent') {
    result = currentValue * (1 + effect.value);
  } else if (effect.type === 'flat') {
    result = currentValue + effect.value;
  } else {
    throw new TypeError(`Unknown upgrade effect type: ${effect.type}`);
  }
  if (!Number.isFinite(result) || result < 0) {
    throw new RangeError('An upgrade cannot produce a negative or non-finite stat');
  }
  return result;
}

/**
 * Run-local progression state.
 */
export class ProgressionState {
  constructor() {
    this.level = 1;
    this.xp = 0;
    /** Levels gained but not yet spent (pending level-up choices). */
    this.pendingLevelUps = 0;
    /** Applied upgrades: {id, stacks}. */
    this.upgrades = new Map();
  }

  /**
   * Adds XP; accumulates pending level-ups when thresholds are crossed.
   * @param {number} amount - Finite XP to add (>= 0).
   * @param {{baseXp?: number, growth?: number}} [config] - Both values must be finite and >= 1.
   * @returns {number} Number of level-ups triggered.
   */
  addXp(amount, config = {}) {
    if (!Number.isFinite(amount) || amount < 0) {
      throw new RangeError('XP amount must be finite and >= 0');
    }
    // Validate threshold configuration before changing state.
    xpForLevel(this.level + 1, config.baseXp, config.growth);
    this.xp += amount;
    let levelUps = 0;
    // Level up while XP meets the next threshold.
    while (this.xp >= xpForLevel(this.level + 1, config.baseXp, config.growth)) {
      this.xp -= xpForLevel(this.level + 1, config.baseXp, config.growth);
      this.level += 1;
      this.pendingLevelUps += 1;
      levelUps += 1;
    }
    return levelUps;
  }

  /**
   * Consumes one pending level-up (called when the player picks an upgrade).
   * @returns {boolean} True if a pending level-up was available.
   */
  consumeLevelUp() {
    if (this.pendingLevelUps <= 0) return false;
    this.pendingLevelUps -= 1;
    return true;
  }

  /**
   * Checks whether an upgrade is eligible (exists and under its stack cap).
   * @param {string} upgradeId
   * @returns {{eligible: boolean, reason?: string}}
   */
  checkUpgradeEligibility(upgradeId) {
    return checkUpgradeEligibility(this, upgradeId);
  }

  /**
   * Applies an upgrade to the progression state (increments stacks).
   * @param {string} upgradeId
   * @returns {{applied: boolean, reason?: string, stacks?: number}}
   */
  applyUpgrade(upgradeId) {
    return applyUpgrade(this, upgradeId);
  }
}

/**
 * Checks whether an upgrade is eligible (exists and under its stack cap).
 * @param {ProgressionState} progression
 * @param {string} upgradeId
 * @returns {{eligible: boolean, reason?: string}}
 */
export function checkUpgradeEligibility(progression, upgradeId) {
  const def = UPGRADE_CATALOG.find((u) => u.id === upgradeId);
  if (!def) {
    return { eligible: false, reason: `Unknown upgrade: ${upgradeId}` };
  }
  const stacks = progression.upgrades.get(upgradeId) ?? 0;
  if (stacks >= def.maxStacks) {
    return {
      eligible: false,
      reason: `Upgrade ${upgradeId} reached its stack cap (${def.maxStacks})`,
    };
  }
  return { eligible: true };
}

/**
 * Applies an upgrade to the progression state (increments stacks).
 * @param {ProgressionState} progression
 * @param {string} upgradeId
 * @returns {{applied: boolean, reason?: string, stacks?: number}}
 */
export function applyUpgrade(progression, upgradeId) {
  const eligibility = checkUpgradeEligibility(progression, upgradeId);
  if (!eligibility.eligible) {
    return { applied: false, reason: eligibility.reason };
  }
  const stacks = (progression.upgrades.get(upgradeId) ?? 0) + 1;
  progression.upgrades.set(upgradeId, stacks);
  return { applied: true, stacks };
}

/**
 * Generates level-up upgrade offers (deterministic via injected randomness).
 * @param {Object} params
 * @param {import('../../application/ports/random.js').RandomProviderLike} params.random
 * @param {ProgressionState} params.progression
 * @param {number} [params.count=3] - Number of offers to generate.
 * @returns {Array<Object>} Offered upgrade definitions.
 */
export function generateUpgradeOffers({ random, progression, count = 3 }) {
  if (!random || typeof random.int !== 'function') {
    throw new TypeError('generateUpgradeOffers requires a RandomProvider with int()');
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError('Offer count must be a non-negative integer');
  }
  // Eligible upgrades only (under stack caps).
  const eligible = UPGRADE_CATALOG.filter(
    (u) => checkUpgradeEligibility(progression, u.id).eligible,
  );
  const offers = [];
  const pool = [...eligible];
  while (offers.length < count && pool.length > 0) {
    const index = random.int(0, pool.length - 1);
    offers.push(pool[index]);
    pool.splice(index, 1);
  }
  return offers;
}
