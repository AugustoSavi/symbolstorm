/**
 * @fileoverview Game orchestration (Application layer).
 *
 * The game loop is an application-level orchestrator. It coordinates domain
 * updates but holds no domain rules itself.
 *
 * Responsibilities:
 * - Fixed-timestep simulation updates.
 * - Coordinating Player, Enemy, Weapon, Combat, World, and Progression.
 * - Producing render snapshots for the Presentation layer.
 */

import {
  generateWorld,
  TerrainType,
  getWorldBiome,
  DEFAULT_BIOME_ID,
} from '../../domain/world/World.js';
import { createPlayer, calculateEnemyIntent } from '../../domain/character/Character.js';
import { getCharacterDef } from '../../domain/character/CharacterCatalog.js';
import { EnemySpawner, MAX_ENEMIES } from './EnemySpawner.js';
import {
  ATTACK_EFFECT_DURATION,
  PROJECTILE_EFFECT_DURATION,
  BLOOD_EFFECT_DURATION,
} from '../effectAnimation.js';
import { resolveAttack, charactersCollide, CombatEventType } from '../../domain/combat/Combat.js';
import { createGlyph, GlyphCategory } from '../../domain/glyph/index.js';
import { createWeapon, WEAPON_BASE_DEFS, FUSION_RECIPES } from '../../domain/weapon/Weapon.js';
import {
  ProgressionState,
  PASSIVE_CATALOG,
  MAX_PASSIVES,
  getPassiveDef,
  calculateUpgradeValue,
  generateUpgradeOffers,
} from '../../domain/progression/Progression.js';
import rawRunConfig from '../../../config/run.json';
import difficulties from '../../../config/difficulties.json';

// ---------------------------------------------------------------------------
// Game constants
// ---------------------------------------------------------------------------

const FIXED_TIMESTEP_SECONDS = 1 / 60;
const XP_PER_DEFEAT_LEVEL_FACTOR = 5;
// Minimum simulation seconds between contact damage applications per enemy.
const CONTACT_ATTACK_COOLDOWN = 0.5;
// Base weapon range in tiles; the Attack Range upgrade extends it.
const BASE_ATTACK_RANGE = 20;
// Maximum simultaneous weapons (before special upgrades; configurable cap).
const MAX_WEAPONS = 6;
// Enemies that are especially vulnerable to Giant Slayer.
const GIANT_ARCHETYPES = new Set(['tank', 'elite', 'boss']);
// Enemies that are especially vulnerable to Swarm Slayer.
const SWARM_ARCHETYPES = new Set(['swarm', 'runner']);
// Upgrade stats handled directly by the game orchestrator instead of a
// property on the player or weapon.
const BEHAVIORAL_UPGRADE_STATS = new Set([
  'attackRange',
  'extraTargets',
  'critChance',
  'critDamage',
  'lifesteal',
  'damageReduction',
  'regen',
  'executeBonus',
  'firstStrikeBonus',
  'giantSlayer',
  'swarmSlayer',
  'xpGain',
  'thorns',
  'dodge',
  'healOnKill',
]);
// Default unlocked weapon catalog (keeps the original base weapons until
// permanent progression unlocks Fortress).
const DEFAULT_UNLOCKED_WEAPONS = [
  'particle',
  'particle2',
  'blade',
  'blade2',
  'slash',
  'star',
  'wave',
  'magnet',
  'corruptor',
];
// Mundo padrão aumentado para permitir exploração sem bordas visíveis
const DEFAULT_WORLD_SIZE = 256;
const WORLD_EVENT_TYPES = [
  'glyph-storm',
  'corruption-wave',
  'mass-invasion',
  'heavy-spawn',
  'data-collapse',
];

function cloneConfig(config) {
  return JSON.parse(JSON.stringify(config));
}

function fusionRecipeKey(recipe) {
  return recipe.components.join('+');
}

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

/**
 * Run-local game state.
 * @typedef {Object} GameSnapshot
 * @property {Object|null} player
 * @property {Array<Object>} enemies
 * @property {Object|null} world
 * @property {number} time
 * @property {number} kills
 * @property {boolean} running
 * @property {boolean} gameOver
 * @property {boolean} victory
 * @property {Array<Object>} effects
 * @property {Array<Object>} pickups
 */

export class GameEngine {
  /**
   * @param {Object} params
   * @param {import('../ports/random.js').RandomProviderLike} params.random - Seeded random port.
   */
  constructor({ random }) {
    if (!random || typeof random.next !== 'function') {
      throw new TypeError('GameEngine requires a RandomProvider port');
    }
    this.random = random;
    this.spawner = new EnemySpawner(random);
    this.player = null;
    this.enemies = [];
    this.weapons = [];
    this.world = null;
    this.time = 0; // Simulation time in seconds.
    this.kills = 0;
    this.running = false;
    this.gameOver = false;
    this.victory = false;
    /** Input intent provided by Presentation; e.g. {x, y} normalized. */
    this.input = { x: 0, y: 0 };
    /** Combat events accumulated during the last update. */
    this.events = [];
    /** Transient attack effects (weapon shot animations). */
    this.attackEffects = [];
    /** Contact/ranged attacks against the player: {enemyId, damage, t}. */
    this.contactAttacks = [];
    /** Simulation time at which each enemy first appeared. */
    this.enemySpawnTimes = new Map();
    /** Distance (tiles) from the player at the time each enemy first appeared. */
    this.enemySpawnDistances = new Map();
    /** True when a bonus weapon selection (offered at every 5th level) is pending. */
    this.pendingBonusWeaponSelection = false;
    /** Last level for which a bonus weapon selection has already been granted. */
    this.bonusWeaponLevel = 0;
    /** Last contact attack time per enemy id. */
    this.lastContactAttack = new Map();
    /** Accumulated run stats from behavioral upgrades (range, crit, etc.). */
    this.upgradeStats = {};
    this.progression = new ProgressionState();
    this.levelUpOffers = [];
    this.levelUpPaused = false;
    /** Chosen passive abilities (max MAX_PASSIVES, unique ids). */
    this.passives = [];
    this.pendingPassiveSelection = false;
    this.passiveSelectionLevel = 0;
    this.passiveDamageMultiplier = 1;
    this.passiveArmor = 0;
    this.passiveRegen = 0;
    this.passiveCritChance = 0;
    this.passiveMagnetBonus = 0;

    // Run configuration / selected content.
    this.runConfig = cloneConfig(rawRunConfig);
    this.characterId = 'wanderer';
    this.characterName = 'Wanderer';
    this.biomeId = DEFAULT_BIOME_ID;
    this.difficultyId = 'normal';
    this.difficultyConfig = difficulties.normal;
    this.unlockedWeapons = [...DEFAULT_UNLOCKED_WEAPONS];
    this.unlockedFusions = FUSION_RECIPES.map(fusionRecipeKey);
    this.runOptions = {};

    // Timeline / world events.
    this.phase = { id: 'survival', name: 'Survival', startSeconds: 0 };
    this.worldEvents = [];
    this.nextWorldEventAt = this.runConfig.eventStartSeconds;
    this.bossSpawned = false;
    this.runBossId = null;
    this.lavaAccumulator = 0;
    this.lastPortalTime = -Infinity;
    this.playerSlowedUntil = -Infinity;

    // Collectibles / resources / abilities.
    this.pickups = [];
    this.nextPickupId = 1;
    this.maxEnergy = this.runConfig.maxEnergy;
    this.energy = this.runConfig.startingEnergy;
    this.resources = { gold: 0, fragments: 0, cores: 0, essence: 0 };
    this.absorptions = 0;
    this.dashReadyAt = 0;
    this.dashActiveUntil = 0;
    this.dashDir = { x: 1, y: 0 };
    this.lastMoveDir = { x: 1, y: 0 };
    this.specialReadyAt = 0;
    this.hasMagnetWeapon = false;
    this.hasFortressWeapon = false;
  }

  // -----------------------------------------------------------------------
  // Lifecycle
  // -----------------------------------------------------------------------

  /**
   * Starts a new run: generates the world and creates the player.
   * @param {Object} [config] - World generation / run config.
   */
  startRun(config = {}) {
    const settings = config && typeof config === 'object' ? config : {};
    const seed = settings.seed ?? this.random.seed?.() ?? String(Date.now());
    const character = getCharacterDef(settings.character ?? 'wanderer');
    this.characterId = character.id;
    this.characterName = character.name;
    const selectedDifficulty =
      typeof settings.difficulty === 'string' && difficulties[settings.difficulty]
        ? settings.difficulty
        : 'normal';
    this.difficultyId = selectedDifficulty;
    this.difficultyConfig = difficulties[selectedDifficulty];
    this.unlockedWeapons = Array.isArray(settings.unlockedWeapons)
      ? [...settings.unlockedWeapons]
      : [...DEFAULT_UNLOCKED_WEAPONS];
    this.unlockedFusions = Array.isArray(settings.unlockedFusions)
      ? [...settings.unlockedFusions]
      : FUSION_RECIPES.map(fusionRecipeKey);
    this.runOptions = {
      character: this.characterId,
      difficulty: this.difficultyId,
      width: settings.width,
      height: settings.height,
      world: settings.world,
      unlockedWeapons: [...this.unlockedWeapons],
      unlockedFusions: [...this.unlockedFusions],
    };

    // Merge biome selection into world generation config.
    const worldConfig = { ...(settings.world ?? {}) };
    if (settings.biome) worldConfig.biome = settings.biome;
    this.world = generateWorld({
      random: this.random,
      seed,
      width: settings.width ?? DEFAULT_WORLD_SIZE,
      height: settings.height ?? DEFAULT_WORLD_SIZE,
      config: worldConfig,
    });
    const validation = this.world.validate();
    if (!validation.valid) {
      throw new Error(`World validation failed: ${validation.errors.join('; ')}`);
    }
    this.biomeId = this.world.biome;
    this.runOptions.biome = this.biomeId;

    const charGlyph = character.glyph;
    const playerGlyph = createGlyph({
      symbol: charGlyph.symbol,
      baseWeight: charGlyph.baseWeight,
      visualDensity: charGlyph.visualDensity,
      category: charGlyph.category ?? GlyphCategory.PLAYER,
      elementalAffinity: charGlyph.elementalAffinity,
      rarity: charGlyph.rarity,
    });
    this.player = createPlayer({
      id: 'player-1',
      glyph: playerGlyph,
      x: this.world.playerSpawn.x,
      y: this.world.playerSpawn.y,
      hp: character.stats.hp,
      maxHp: character.stats.maxHp,
      baseSpeed: character.stats.baseSpeed,
      baseDamage: character.stats.baseDamage,
    });
    this.player.characterRegen = character.regen ?? 0;
    this.player.isBlocked = (x, y) => !this.world.isTraversable(Math.floor(x), Math.floor(y));

    // Weapons will be selected via selectStartingWeapon before resume().
    this.weapons = [];
    this.hasMagnetWeapon = false;
    this.hasFortressWeapon = false;

    this.enemies = [];
    this.spawner.reset();
    this.time = 0;
    this.kills = 0;
    this.gameOver = false;
    this.victory = false;
    this.running = false; // Paused until starting weapon is selected.
    this.events = [];
    this.attackEffects = [];
    this.lastContactAttack = new Map();
    this.contactAttacks = [];
    this.enemySpawnTimes = new Map();
    this.enemySpawnDistances = new Map();
    this.pendingBonusWeaponSelection = false;
    this.bonusWeaponLevel = 0;
    this.upgradeStats = {};
    this.input = { x: 0, y: 0 };
    this.progression = new ProgressionState();
    this.levelUpOffers = [];
    this.levelUpPaused = false;
    this.passives = [];
    this.pendingPassiveSelection = false;
    this.passiveSelectionLevel = 0;
    this.passiveDamageMultiplier = 1;
    this.passiveArmor = 0;
    this.passiveRegen = 0;
    this.passiveCritChance = 0;
    this.passiveMagnetBonus = 0;

    this.runConfig = cloneConfig(rawRunConfig);
    this.phase = { id: 'survival', name: 'Survival', startSeconds: 0 };
    this.worldEvents = [];
    this.nextWorldEventAt = this.runConfig.eventStartSeconds;
    this.bossSpawned = false;
    this.runBossId = null;
    this.lavaAccumulator = 0;
    this.lastPortalTime = -Infinity;
    this.playerSlowedUntil = -Infinity;
    this.pickups = [];
    this.nextPickupId = 1;
    this.maxEnergy = this.runConfig.maxEnergy;
    this.energy = this.runConfig.startingEnergy;
    this.resources = { gold: 0, fragments: 0, cores: 0, essence: 0 };
    this.absorptions = 0;
    this.dashReadyAt = 0;
    this.dashActiveUntil = 0;
    this.lastMoveDir = { x: 1, y: 0 };
    this.specialReadyAt = 0;
  }

  /**
   * Returns available base weapon definitions for this run.
   * @returns {Array<Object>}
   */
  getWeaponCatalog() {
    const allowed = new Set(this.unlockedWeapons ?? DEFAULT_UNLOCKED_WEAPONS);
    return WEAPON_BASE_DEFS.filter((def) => allowed.has(def.id));
  }

  /**
   * Generates 3 random starting weapon options from the base weapon catalog.
   * @returns {Array<{id: string, name: string, symbol: string, baseDamage: number, cooldown: number, category: string, glyph: Glyph}>}
   */
  generateStartingWeaponOptions() {
    const catalog = this.getWeaponCatalog();
    const damaging = catalog.filter((def) => def.baseDamage > 0);
    const allDefs = damaging.length >= 3 ? damaging : catalog;
    // Shuffle and pick 3
    const shuffled = this.shuffleArray(allDefs);
    const picked = shuffled.slice(0, 3);
    return this.buildWeaponOptions(picked);
  }

  /**
   * Builds display options from base weapon definitions.
   * @param {Array<Object>} defs Base weapon definitions.
   * @returns {Array<Object>}
   */
  buildWeaponOptions(defs) {
    return defs.map((def) => {
      const glyph = createGlyph({
        symbol: def.symbol,
        baseWeight: Math.max(1, Math.round(def.baseDamage * 0.2)),
        visualDensity: Math.max(1, Math.round(def.baseDamage * 0.2)),
      });
      return {
        ...def,
        glyph,
        displayName: def.name,
        displaySymbol: def.symbol,
        description: this.getWeaponDescription(def),
      };
    });
  }

  /**
   * Generates bonus weapon options for the pending bonus selection,
   * excluding weapons already owned.
   * @returns {Array<Object>}
   */
  getBonusWeaponOptions() {
    const ownedIds = new Set(this.weapons.map((w) => w.id.split('-')[0]));
    const available = this.getWeaponCatalog().filter((def) => !ownedIds.has(def.id));
    const shuffled = this.shuffleArray(available);
    const picked = shuffled.slice(0, Math.min(3, available.length));
    return this.buildWeaponOptions(picked);
  }

  /**
   * Fisher-Yates shuffle using injected random provider.
   * @param {Array} array
   * @returns {Array} Shuffled array (new array).
   */
  shuffleArray(array) {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.random.next() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  /**
   * Returns a human-readable description for a weapon definition.
   * @param {Object} def
   * @returns {string}
   */
  getWeaponDescription(def) {
    const cat = def.category;
    if (cat === 'projectile') return 'Dispara projéteis automaticamente no inimigo mais próximo.';
    if (cat === 'melee') return 'Ataca inimigos ao redor do jogador (curto alcance).';
    if (cat === 'area') return 'Cobre uma área maior com dano moderado.';
    if (cat === 'support') {
      if (def.id === 'magnet') return 'Atrai e coleta recursos em uma área maior.';
      if (def.id === 'corruptor') return 'Enfraquece inimigos próximos periodicamente.';
      if (def.id === 'fortress') return 'Barreira defensiva: reduz dano de contato.';
      return 'Fornece utilidade (ex: atrai inimigos, corrompe).';
    }
    return 'Arma de combate.';
  }

  /**
   * Called by Presentation after player picks a starting weapon.
   * Creates the weapon from the chosen definition and starts the run.
   * @param {Object} chosenDef - One of the objects returned by generateStartingWeaponOptions().
   */
  selectStartingWeapon(chosenDef) {
    if (this.running || this.gameOver || this.weapons.length > 0 || !this.player?.isAlive()) return;
    this.weapons = [
      createWeapon({
        id: `${chosenDef.id}-1`,
        name: chosenDef.name,
        glyph: chosenDef.glyph,
        baseDamage: chosenDef.baseDamage,
        cooldown: chosenDef.cooldown,
        category: chosenDef.category,
      }),
    ];
    this.syncSupportFlags();
    this.running = true;
  }

  /**
   * Called by Presentation after the player picks a bonus weapon
   * (offered at every 5th level). Adds the weapon without starting the run.
   * @param {Object} chosenDef - One of the objects returned by getBonusWeaponOptions().
   * @returns {Weapon}
   * @throws {Error} If the weapon is already owned or the weapon cap is reached.
   */
  selectBonusWeapon(chosenDef) {
    const ownedIds = new Set(this.weapons.map((w) => w.id.split('-')[0]));
    if (ownedIds.has(chosenDef.id)) {
      throw new Error(`Weapon already owned: ${chosenDef.id}`);
    }
    if (this.weapons.length >= MAX_WEAPONS) {
      throw new Error(`Weapon limit reached (${MAX_WEAPONS})`);
    }
    const weapon = createWeapon({
      id: `${chosenDef.id}-bonus`,
      name: chosenDef.name,
      glyph: chosenDef.glyph,
      baseDamage: chosenDef.baseDamage,
      cooldown: chosenDef.cooldown,
      category: chosenDef.category,
    });
    this.weapons.push(weapon);
    this.syncSupportFlags();
    // The bonus selection modal is a one-time prompt.
    this.pendingBonusWeaponSelection = false;
    return weapon;
  }

  syncSupportFlags() {
    this.hasMagnetWeapon = this.weapons.some(
      (weapon) => weapon.name === 'Magnet' || weapon.id.startsWith('magnet'),
    );
    this.hasFortressWeapon = this.weapons.some(
      (weapon) => weapon.name === 'Fortress' || weapon.id.startsWith('fortress'),
    );
  }

  /**
   * Flags a pending bonus weapon selection when the level
   * reaches a multiple of 5.
   */
  checkBonusWeaponSelection() {
    if (this.pendingBonusWeaponSelection) return;
    if (this.weapons.length >= MAX_WEAPONS) return;
    const level = this.progression.level;
    if (level > 0 && level % 5 === 0 && this.bonusWeaponLevel !== level) {
      this.bonusWeaponLevel = level;
      this.pendingBonusWeaponSelection = true;
    }
  }

  /**
   * Returns up to three random unowned passive ability options.
   * @param {number} [count=3]
   * @returns {Array<Object>}
   */
  getPassiveOptions(count = 3) {
    const owned = new Set(this.passives);
    const available = PASSIVE_CATALOG.filter((def) => !owned.has(def.id));
    const shuffled = this.shuffleArray(available);
    return shuffled.slice(0, Math.min(count, available.length));
  }

  /**
   * Grants a passive ability to the player (respecting uniqueness and cap).
   * Clears the pending passive prompt.
   * @param {string} passiveId
   * @returns {{ok: boolean, passive?: Object, reason?: string}}
   */
  selectPassive(passiveId) {
    const def = getPassiveDef(passiveId);
    if (!def) return { ok: false, reason: `Unknown passive: ${passiveId}` };
    if (this.passives.includes(passiveId)) {
      return { ok: false, reason: `Passive already owned: ${passiveId}` };
    }
    if (this.passives.length >= MAX_PASSIVES) {
      return { ok: false, reason: `Passive limit reached (${MAX_PASSIVES})` };
    }
    const effect = def.effect;
    switch (effect.stat) {
      case 'speed':
        if (this.player) this.player.baseSpeed *= 1 + effect.value;
        break;
      case 'maxHp':
        if (this.player) {
          this.player.maxHp += effect.value;
          this.player.heal(effect.value);
        }
        break;
      case 'damage':
        this.passiveDamageMultiplier *= 1 + effect.value;
        break;
      case 'armor':
        this.passiveArmor += effect.value;
        break;
      case 'regen':
        this.passiveRegen += effect.value;
        break;
      case 'pickupRadius':
        this.passiveMagnetBonus += effect.value;
        break;
      case 'energy':
        this.maxEnergy += effect.value;
        this.energy = Math.min(this.maxEnergy, this.energy + effect.value);
        break;
      case 'critChance':
        this.passiveCritChance += effect.value;
        break;
      default:
        break;
    }
    this.passives.push(passiveId);
    this.pendingPassiveSelection = false;
    return { ok: true, passive: { ...def, effect: { ...def.effect } } };
  }

  /**
   * Skips a pending passive selection without granting anything.
   */
  skipPassiveSelection() {
    this.pendingPassiveSelection = false;
  }

  /**
   * Flags a pending passive selection at every third level while slots remain.
   */
  checkPassiveSelection() {
    if (this.pendingPassiveSelection) return;
    if (this.passives.length >= MAX_PASSIVES) return;
    const level = this.progression.level;
    if (level >= 3 && level % 3 === 0 && this.passiveSelectionLevel !== level) {
      this.passiveSelectionLevel = level;
      this.pendingPassiveSelection = true;
    }
  }

  /**
   * Lists fusion recipes whose components are currently owned and unlocked.
   * @returns {Array<{key:string, components:Array<string>, componentWeaponIds:Array<string>, result:string, resultName:string}>}
   */
  getAvailableFusions() {
    const allowed = new Set(this.unlockedFusions ?? FUSION_RECIPES.map(fusionRecipeKey));
    const ownedBaseIds = this.weapons.map((weapon) => weapon.id.split('-')[0]);
    const available = [];
    for (const recipe of FUSION_RECIPES) {
      const key = fusionRecipeKey(recipe);
      if (!allowed.has(key)) continue;
      const remaining = [...ownedBaseIds];
      const componentWeaponIds = [];
      let matches = true;
      for (const componentId of recipe.components) {
        const index = remaining.indexOf(componentId);
        if (index === -1) {
          matches = false;
          break;
        }
        const weaponIndex = this.weapons.findIndex(
          (weapon) =>
            weapon.id.split('-')[0] === remaining[index] && !componentWeaponIds.includes(weapon.id),
        );
        if (weaponIndex === -1) {
          matches = false;
          break;
        }
        componentWeaponIds.push(this.weapons[weaponIndex].id);
        remaining.splice(index, 1);
      }
      if (!matches) continue;
      const resultDef = WEAPON_BASE_DEFS.find((def) => def.id === recipe.result);
      available.push({
        key,
        components: [...recipe.components],
        componentWeaponIds,
        result: recipe.result,
        resultName: resultDef?.name ?? recipe.result,
      });
    }
    return available;
  }

  /**
   * Fuses the first (or selected) available recipe, consuming component weapons
   * and creating an evolved result weapon.
   * @param {string} [fusionKey]
   * @returns {{ok:boolean, weapon?:Object, reason?:string}}
   */
  fuseAvailableWeapons(fusionKey) {
    const available = this.getAvailableFusions();
    const fusion = fusionKey ? available.find((entry) => entry.key === fusionKey) : available[0];
    if (!fusion) return { ok: false, reason: 'No matching fusion is available' };
    const resultDef = WEAPON_BASE_DEFS.find((def) => def.id === fusion.result);
    if (!resultDef) return { ok: false, reason: `Unknown fusion result: ${fusion.result}` };
    const consumed = new Set(fusion.componentWeaponIds);
    const components = this.weapons.filter((weapon) => consumed.has(weapon.id));
    const bonusDamage = components.reduce((sum, weapon) => sum + weapon.baseDamage, 0) * 0.25;
    const averageCooldown =
      components.reduce((sum, weapon) => sum + weapon.cooldown, 0) / Math.max(1, components.length);
    const glyph = createGlyph({
      symbol: resultDef.symbol,
      baseWeight: Math.max(1, Math.round(resultDef.baseDamage * 0.25)),
      visualDensity: Math.max(1, Math.round(resultDef.baseDamage * 0.25)),
    });
    const fusedWeapon = createWeapon({
      id: `${resultDef.id}-fusion-${this.time.toFixed(2)}`,
      name: `${resultDef.name} (Fused)`,
      glyph,
      baseDamage: Math.round(resultDef.baseDamage + bonusDamage),
      cooldown: Math.max(0.1, Math.min(resultDef.cooldown, averageCooldown * 0.85)),
      category: resultDef.category,
    });
    this.weapons = this.weapons.filter((weapon) => !consumed.has(weapon.id));
    this.weapons.push(fusedWeapon);
    this.syncSupportFlags();
    return { ok: true, weapon: fusedWeapon };
  }

  /**
   * Ends the current run immediately: sets the gameOver flag and stops the
   * simulation. Presentation should show a results modal and call
   * restartGame() when the player decides to begin a new run.
   */
  endRun() {
    this.gameOver = true;
    this.running = false;
  }

  /**
   * Completely restarts a new run: generates a fresh world, resets all state,
   * and shows the starting weapon selection modal.
   * Caller (Presentation) should clear any UI modals before starting.
   * @param {string} seed - Optional new seed; if omitted, uses a fresh seed.
   */
  restartGame(seed) {
    this.running = false;
    this.gameOver = false;
    this.victory = false;
    const newSeed = seed ?? String(Date.now());
    this.startRun({ ...this.runOptions, seed: newSeed });
  }

  /**
   * Pauses the simulation.
   */
  pause() {
    this.running = false;
  }

  /**
   * Resumes the simulation.
   */
  resume() {
    if (this.gameOver || !this.player?.isAlive() || this.weapons.length === 0) return;
    this.running = true;
    this.getLevelUpOffers();
  }

  /**
   * Returns the stable offers for the current pending choice. Calling this
   * repeatedly does not draw more randomness. A paused run resumes when the
   * catalog is exhausted; unspendable pending choices are discarded.
   * @returns {Array<Object>} Copies of offered upgrade definitions.
   */
  getLevelUpOffers() {
    if (this.gameOver || !this.player || this.weapons.length === 0) return [];
    if (!this.player.isAlive()) {
      this.gameOver = true;
      this.running = false;
      this.levelUpOffers = [];
      this.levelUpPaused = false;
      return [];
    }
    if (this.progression.pendingLevelUps > 0 && this.levelUpOffers.length === 0) {
      this.levelUpOffers = generateUpgradeOffers({
        random: this.random,
        progression: this.progression,
      });
      if (this.levelUpOffers.length === 0) {
        // There is nothing left to choose, including for subsequent pending levels.
        this.progression.pendingLevelUps = 0;
      }
    }
    if (this.progression.pendingLevelUps > 0) {
      if (this.running) this.levelUpPaused = true;
      this.running = false;
    } else {
      this.levelUpOffers = [];
      if (this.levelUpPaused) this.running = true;
      this.levelUpPaused = false;
    }
    return this.levelUpOffers.map((offer) => ({ ...offer, effect: { ...offer.effect } }));
  }

  /**
   * Applies one currently offered upgrade and consumes one pending choice.
   * Percent effects compound per stack. HP also heals by the max-HP increase.
   * @param {string} upgradeId
   * @returns {{applied: boolean, reason?: string, stacks?: number}}
   */
  selectLevelUpUpgrade(upgradeId) {
    const offers = this.getLevelUpOffers();
    const offer = offers.find((candidate) => candidate.id === upgradeId);
    if (!offer || this.progression.pendingLevelUps <= 0) {
      return { applied: false, reason: 'Upgrade is not currently offered' };
    }
    // Compute all changes before consuming a choice or mutating any entity.
    const changes = [];
    const queueChange = (target, property) => {
      changes.push({
        target,
        property,
        value: calculateUpgradeValue(target[property], offer.effect),
      });
    };
    switch (offer.effect.stat) {
      case 'damage':
        for (const weapon of this.weapons) queueChange(weapon, 'baseDamage');
        break;
      case 'speed':
        queueChange(this.player, 'baseSpeed');
        break;
      case 'maxHp':
        queueChange(this.player, 'maxHp');
        break;
      case 'cooldown':
        for (const weapon of this.weapons) queueChange(weapon, 'cooldown');
        if (changes.some((change) => change.value <= 0)) {
          throw new RangeError('Weapon cooldown must remain positive');
        }
        break;
      default:
        if (!BEHAVIORAL_UPGRADE_STATS.has(offer.effect.stat)) {
          throw new Error(`Unsupported upgrade stat: ${offer.effect.stat}`);
        }
        break;
    }
    const result = this.progression.applyUpgrade(upgradeId);
    if (!result.applied) return result;
    const stat = offer.effect.stat;
    this.upgradeStats[stat] = (this.upgradeStats[stat] ?? 0) + offer.effect.value;
    const previousMaxHp = this.player.maxHp;
    for (const change of changes) change.target[change.property] = change.value;
    if (offer.effect.stat === 'maxHp') {
      this.player.hp = Math.min(this.player.hp, this.player.maxHp);
      this.player.heal(this.player.maxHp - previousMaxHp);
    }
    this.progression.consumeLevelUp();
    this.levelUpOffers = [];
    this.getLevelUpOffers();
    return result;
  }

  // -----------------------------------------------------------------------
  // Simulation
  // -----------------------------------------------------------------------

  /**
   * Advances the simulation by a fixed timestep.
   * Presentation calls this with accumulated frame time; each call runs one
   * fixed update step so simulation is frame-rate independent.
   *
   * @param {number} [dtSeconds] - Optional; defaults to the fixed timestep.
   */
  update(dtSeconds = FIXED_TIMESTEP_SECONDS) {
    if (this.player && !this.player.isAlive()) {
      this.gameOver = true;
      this.running = false;
      this.levelUpOffers = [];
      this.levelUpPaused = false;
    }
    if (!this.running || this.gameOver) return;
    // Handle XP awarded outside this update before advancing another tick.
    this.getLevelUpOffers();
    if (!this.running) return;

    const dt = dtSeconds;
    this.time += dt;

    // Prune transient attack effects that have expired.
    this.attackEffects = this.attackEffects.filter(
      (effect) => this.time - effect.t < (effect.duration ?? ATTACK_EFFECT_DURATION),
    );

    // Regeneration upgrades and character traits heal continuously.
    const regen =
      (this.upgradeStats.regen ?? 0) + (this.player.characterRegen ?? 0) + (this.passiveRegen ?? 0);
    if (regen > 0 && this.player.isAlive()) {
      this.player.heal(regen * dt);
    }

    // 0. Timeline: phases, boss spawn, procedural events.
    this.updateRunTimeline();

    // 1. Player movement from input intent (dash / slow / water modifiers).
    this.updatePlayer(dt);

    // 2. Enemy abilities, intents and movement.
    this.updateEnemies(dt);

    // Record the simulation time and distance from the player for
    // enemies appearing this tick.
    for (const enemy of this.enemies) {
      if (!this.enemySpawnTimes.has(enemy.id)) {
        this.enemySpawnTimes.set(enemy.id, this.time);
        this.enemySpawnDistances.set(
          enemy.id,
          this.player ? Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) : 0,
        );
      }
    }

    // 3. Weapon attacks (auto-attack: fire at nearest enemy).
    this.updateWeapons(dt);

    // 4. Gradual, seeded enemy spawning.
    this.updateSpawning(dt);

    // 5. Terrain effects (lava damage, water slow handled on movement).
    this.applyPlayerTerrainEffects(dt);

    // 6. Collect pickups (XP orbs, gold, energy, glyph fragments).
    this.collectPickups(dt);

    // 7. Combat resolution: enemy contact damage.
    this.resolveContactCombat();

    // 8. Process combat events (kills, remove dead enemies) AND award XP/drops.
    this.processCombatAndXP();

    // 9. Check for a bonus weapon selection at every 5th level and a passive
    // ability choice at every 3rd level.
    if (!this.gameOver) {
      this.checkBonusWeaponSelection();
      this.checkPassiveSelection();
    }
  }

  /**
   * Updates the run phase, boss spawn and procedural world events.
   */
  updateRunTimeline() {
    let currentPhase = this.runConfig.phases[0];
    for (const phase of this.runConfig.phases) {
      if (this.time >= phase.startSeconds) currentPhase = phase;
    }
    if (currentPhase && currentPhase.id !== this.phase.id) {
      this.phase = { ...currentPhase };
      this.worldEvents.push({
        type: 'phase',
        name: `Phase: ${currentPhase.name}`,
        t: this.time,
      });
    }

    if (
      !this.bossSpawned &&
      this.time >= this.runConfig.bossSpawnAtSeconds &&
      this.player?.isAlive()
    ) {
      const boss = this.spawner.spawnArchetype(this, 'boss', {
        id: 'boss-run',
        isRunBoss: true,
        minDistance: 8,
        maxDistance: 12,
      });
      if (boss) {
        this.bossSpawned = true;
        this.runBossId = boss.id;
        this.worldEvents.push({
          type: 'boss-spawn',
          name: `Boss: ${boss.name}`,
          t: this.time,
        });
      }
    }

    if (this.time >= this.runConfig.eventStartSeconds && this.time >= this.nextWorldEventAt) {
      const type = WORLD_EVENT_TYPES[Math.floor(this.random.next() * WORLD_EVENT_TYPES.length)];
      this.triggerWorldEvent(type);
      this.nextWorldEventAt = this.time + this.runConfig.eventIntervalSeconds;
    }
  }

  /**
   * Triggers one procedural world event immediately.
   * @param {string} type
   * @returns {boolean} True when the event type was recognized.
   */
  triggerWorldEvent(type) {
    if (!WORLD_EVENT_TYPES.includes(type)) return false;
    const event = { type, name: type, t: this.time };
    this.worldEvents.push(event);
    if (this.worldEvents.length > 40) this.worldEvents.shift();

    switch (type) {
      case 'glyph-storm': {
        const angle = this.random.next() * Math.PI * 2;
        const distance = 3 + this.random.next() * 6;
        const cx = this.player.x + Math.cos(angle) * distance;
        const cy = this.player.y + Math.sin(angle) * distance;
        const radius = 4;
        this.attackEffects.push({
          type: 'impact',
          x: cx,
          y: cy,
          radius,
          color: '#ff9800',
          t: this.time,
          duration: 0.35,
        });
        for (const enemy of this.enemies) {
          if (!enemy.isAlive()) continue;
          if (Math.hypot(enemy.x - cx, enemy.y - cy) > radius) continue;
          const result = resolveAttack({
            attacker: this.player,
            target: enemy,
            amount: 15,
          });
          this.events.push(...result.events);
        }
        for (let i = 0; i < 3; i++) {
          const a = this.random.next() * Math.PI * 2;
          this.spawnPickup('xp', cx + Math.cos(a) * 1.5, cy + Math.sin(a) * 1.5, {
            value: 5,
            symbol: '+',
            color: '#ffeb3b',
          });
        }
        break;
      }
      case 'corruption-wave': {
        for (const enemy of this.enemies) {
          if (enemy.isAlive()) enemy.corruptedUntil = this.time + 5;
        }
        this.attackEffects.push({
          type: 'impact',
          x: this.player.x,
          y: this.player.y,
          radius: 6,
          color: '#9c27b0',
          t: this.time,
          duration: 0.35,
        });
        break;
      }
      case 'mass-invasion': {
        this.spawner.spawnBurst(this, 10);
        break;
      }
      case 'heavy-spawn': {
        if (this.enemies.length < MAX_ENEMIES) {
          this.spawner.spawnArchetype(this, 'elite', { minDistance: 8, maxDistance: 14 });
        }
        break;
      }
      case 'data-collapse': {
        let converted = 0;
        for (let attempt = 0; attempt < 30 && converted < 8; attempt++) {
          const angle = this.random.next() * Math.PI * 2;
          const distance = 4 + this.random.next() * 10;
          const tx = Math.floor(this.player.x + Math.cos(angle) * distance);
          const ty = Math.floor(this.player.y + Math.sin(angle) * distance);
          if (
            Math.hypot(tx - this.player.x, ty - this.player.y) < 3 ||
            !this.world.isTraversable(tx, ty)
          ) {
            continue;
          }
          this.world.setTerrain(tx, ty, TerrainType.WALL);
          converted += 1;
        }
        break;
      }
      default:
        break;
    }
    return true;
  }

  /**
   * Moves the player for one tick, accounting for dash, slow and water.
   * @param {number} dt
   */
  updatePlayer(dt) {
    if (!this.player.isAlive()) return;
    const inputLength = Math.hypot(this.input.x, this.input.y);
    if (inputLength > 0.01) {
      this.lastMoveDir = { x: this.input.x / inputLength, y: this.input.y / inputLength };
    }
    const isDashing = this.time < this.dashActiveUntil;
    if (isDashing) {
      this.player.setIntent(this.dashDir.x, this.dashDir.y);
      this.player.speedMultiplier = this.runConfig.dash.speedMultiplier;
    } else {
      this.player.setIntent(this.input.x, this.input.y);
      const tile = this.world.getTerrain(Math.floor(this.player.x), Math.floor(this.player.y));
      const waterFactor = tile === TerrainType.WATER ? this.runConfig.waterSpeedMultiplier : 1;
      const slowFactor = this.time < this.playerSlowedUntil ? 0.8 : 1;
      this.player.speedMultiplier = waterFactor * slowFactor;
    }
    this.player.updatePosition(dt);
    if (!isDashing) this.player.speedMultiplier = 1;
  }

  /**
   * Resolves enemy buffs, archetype abilities and movement for one tick.
   * @param {number} dt
   */
  updateEnemies(dt) {
    if (!this.player) return;
    const isBlocked = (x, y) => !this.world.isTraversable(Math.floor(x), Math.floor(y));
    for (let index = 0; index < this.enemies.length; index++) {
      const enemy = this.enemies[index];
      if (!enemy.isAlive()) continue;
      enemy.isBlocked = isBlocked;
      this.updateEnemyBuffs(enemy);
      this.updateEnemyAbilities(enemy);
      if (!this.player.isAlive()) break;
      const neighbors = this.enemies.slice(Math.max(0, index - 3), index + 4);
      const intent = calculateEnemyIntent(enemy, this.player, neighbors);
      enemy.setIntent(intent.x, intent.y);
      enemy.updatePosition(dt);
    }
  }

  /**
   * Computes temporary multipliers for an enemy from statuses and boss phase.
   * @param {Object} enemy
   */
  updateEnemyBuffs(enemy) {
    let speedMultiplier = 1;
    let damageMultiplier = 1;
    if (enemy.corruptedUntil && enemy.corruptedUntil > this.time) {
      speedMultiplier *= 1.25;
      damageMultiplier *= 1.25;
    }
    if (enemy.weakenedUntil && enemy.weakenedUntil > this.time) {
      damageMultiplier *= 0.75;
    }
    if (enemy.chargeUntil && enemy.chargeUntil > this.time) {
      speedMultiplier *= 2;
    }
    if (enemy.isRunBoss) {
      const ratio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
      const phase = ratio <= 0.33 ? 3 : ratio <= 0.66 ? 2 : 1;
      if (!enemy.bossPhase) enemy.bossPhase = 1;
      if (phase > enemy.bossPhase) {
        enemy.bossPhase = phase;
        this.attackEffects.push({
          type: 'impact',
          x: enemy.x,
          y: enemy.y,
          radius: 5,
          color: '#f44336',
          t: this.time,
          duration: 0.35,
        });
        this.worldEvents.push({
          type: 'boss-phase',
          name: `Boss Phase ${phase}`,
          t: this.time,
        });
        if (phase >= 2) {
          for (let i = 0; i < 2; i++) {
            this.spawner.spawnBurst(this, 1);
          }
        }
      }
      speedMultiplier *= 1 + 0.05 * (enemy.bossPhase - 1);
      damageMultiplier *= 1 + 0.15 * (enemy.bossPhase - 1);
    }
    enemy.speedMultiplier = speedMultiplier;
    enemy.damageMultiplier = damageMultiplier;
  }

  /**
   * Runs archetype-specific behaviors (shooter projectiles, runner charge,
   * corruptor support, elite/boss telegraphed attacks).
   * @param {Object} enemy
   */
  updateEnemyAbilities(enemy) {
    const dx = this.player.x - enemy.x;
    const dy = this.player.y - enemy.y;
    const distance = Math.hypot(dx, dy);

    if (enemy.archetype === 'shooter') {
      if (enemy.nextShotAt === undefined) enemy.nextShotAt = this.time + 1.5;
      if (this.time >= enemy.nextShotAt && distance >= 1 && distance <= 10) {
        enemy.nextShotAt = this.time + 2.5;
        this.attackEffects.push({
          type: 'projectile',
          x: enemy.x,
          y: enemy.y,
          targetX: this.player.x,
          targetY: this.player.y,
          symbol: '-',
          color: '#64b5f6',
          t: this.time,
          duration: PROJECTILE_EFFECT_DURATION,
        });
        this.attackEffects.push({
          type: 'blood',
          x: this.player.x,
          y: this.player.y,
          color: '#e53935',
          t: this.time + PROJECTILE_EFFECT_DURATION,
          duration: BLOOD_EFFECT_DURATION,
        });
        this.damagePlayerFromEnemy(enemy, enemy.getDerivedStats().damage * 0.6);
      }
      return;
    }

    if (enemy.archetype === 'runner') {
      if (enemy.nextChargeAt === undefined) enemy.nextChargeAt = this.time + 2;
      if (
        this.time >= enemy.nextChargeAt &&
        distance >= 2 &&
        distance <= 12 &&
        !(enemy.chargeUntil > this.time)
      ) {
        enemy.nextChargeAt = this.time + 3;
        enemy.chargeUntil = this.time + 0.4;
        this.updateEnemyBuffs(enemy);
      }
      return;
    }

    if (enemy.archetype === 'corruptor') {
      if (enemy.nextCorruptAt === undefined) enemy.nextCorruptAt = this.time + 2;
      if (this.time >= enemy.nextCorruptAt) {
        enemy.nextCorruptAt = this.time + 4;
        let affected = false;
        for (const other of this.enemies) {
          if (other === enemy || !other.isAlive()) continue;
          if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 5) {
            other.corruptedUntil = this.time + 4;
            affected = true;
          }
        }
        if (distance <= 5) {
          this.playerSlowedUntil = this.time + 2;
          affected = true;
        }
        if (affected) {
          this.attackEffects.push({
            type: 'impact',
            x: enemy.x,
            y: enemy.y,
            radius: 4,
            color: '#9c27b0',
            t: this.time,
            duration: 0.3,
          });
        }
      }
      return;
    }

    if (enemy.archetype === 'elite' || enemy.archetype === 'boss') {
      const specialRadius = enemy.archetype === 'boss' ? 5 : 3;
      if (enemy.nextSpecialAt === undefined) enemy.nextSpecialAt = this.time + 2;
      if (
        this.time >= enemy.nextSpecialAt &&
        !enemy.specialTelegraphUntil &&
        distance <= specialRadius + 4
      ) {
        enemy.specialTelegraphUntil = this.time + 1;
        enemy.nextSpecialAt = this.time + (enemy.archetype === 'boss' ? 4 : 5.5);
        this.attackEffects.push({
          type: 'impact',
          x: enemy.x,
          y: enemy.y,
          radius: specialRadius,
          color: '#ffeb3b',
          t: this.time,
          duration: 1,
        });
      }
      if (enemy.specialTelegraphUntil && this.time >= enemy.specialTelegraphUntil) {
        enemy.specialTelegraphUntil = 0;
        this.attackEffects.push({
          type: 'impact',
          x: enemy.x,
          y: enemy.y,
          radius: specialRadius,
          color: '#f44336',
          t: this.time,
          duration: 0.3,
        });
        if (distance <= specialRadius) {
          const damage = enemy.getDerivedStats().damage * (enemy.archetype === 'boss' ? 1.2 : 1);
          this.damagePlayerFromEnemy(enemy, damage);
        }
      }
    }
  }

  /**
   * Applies damage from an enemy ability (projectile / telegraphed attack) to
   * the player, respecting dash invulnerability and logging the source.
   * @param {Object} enemy
   * @param {number} amount
   * @returns {number} Applied damage.
   */
  damagePlayerFromEnemy(enemy, amount) {
    if (!this.player.isAlive() || this.time < this.dashActiveUntil) return 0;
    const result = resolveAttack({
      attacker: enemy,
      target: this.player,
      amount: Math.max(1, Math.round(amount)),
    });
    this.events.push(...result.events);
    const damageEvent = result.events.find(
      (event) => event.type === CombatEventType.DAMAGE_APPLIED,
    );
    if (damageEvent) {
      this.contactAttacks.push({
        enemyId: enemy.id,
        damage: damageEvent.payload.amount,
        t: this.time,
      });
      return damageEvent.payload.amount;
    }
    return 0;
  }

  /**
   * Applies lava damage while the player stands on a lava tile.
   * @param {number} dt
   */
  applyPlayerTerrainEffects(dt) {
    if (!this.player.isAlive()) return;
    const tile = this.world.getTerrain(Math.floor(this.player.x), Math.floor(this.player.y));
    if (tile !== TerrainType.LAVA) {
      this.lavaAccumulator = 0;
      return;
    }
    this.lavaAccumulator += dt;
    const tick = this.runConfig.lavaTickSeconds;
    while (this.lavaAccumulator >= tick) {
      this.lavaAccumulator -= tick;
      this.player.takeDamage(this.runConfig.lavaDamagePerSecond * tick);
    }
  }

  // -----------------------------------------------------------------------
  // Player abilities
  // -----------------------------------------------------------------------

  /**
   * Triggers a short dash in the current/last movement direction.
   * @returns {boolean} True if the dash started.
   */
  dash() {
    if (!this.running || this.gameOver || !this.player?.isAlive()) return false;
    if (this.time < this.dashReadyAt) return false;
    let dx = this.input.x;
    let dy = this.input.y;
    let length = Math.hypot(dx, dy);
    if (length < 0.01) {
      dx = this.lastMoveDir.x;
      dy = this.lastMoveDir.y;
      length = Math.hypot(dx, dy) || 1;
    }
    this.dashDir = { x: dx / length, y: dy / length };
    this.dashActiveUntil = this.time + this.runConfig.dash.durationSeconds;
    this.dashReadyAt = this.time + this.runConfig.dash.cooldownSeconds;
    this.attackEffects.push({
      type: 'impact',
      x: this.player.x,
      y: this.player.y,
      radius: 2,
      color: '#00ffff',
      t: this.time,
      duration: 0.25,
    });
    return true;
  }

  /**
   * Triggers the player's special ability: a damaging nova around the player.
   * @returns {boolean} True if the ability fired.
   */
  useSpecialAbility() {
    if (!this.running || this.gameOver || !this.player?.isAlive()) return false;
    if (this.time < this.specialReadyAt) return false;
    const cost = this.runConfig.special.energyCost;
    if (this.energy < cost) return false;
    this.energy -= cost;
    this.specialReadyAt = this.time + this.runConfig.special.cooldownSeconds;
    const radius = this.runConfig.special.radius;
    this.attackEffects.push({
      type: 'impact',
      x: this.player.x,
      y: this.player.y,
      radius,
      color: '#2196f3',
      t: this.time,
      duration: 0.3,
    });
    for (const enemy of this.enemies) {
      if (!enemy.isAlive()) continue;
      if (Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) > radius) continue;
      const result = resolveAttack({
        attacker: this.player,
        target: enemy,
        amount: this.runConfig.special.damage,
      });
      this.events.push(...result.events);
    }
    this.processCombatAndXP();
    return true;
  }

  /**
   * Interacts with nearby terrain (portal, crystal) or collects nearby pickups.
   * @returns {boolean} True if an interaction occurred.
   */
  interact() {
    if (!this.running || this.gameOver || !this.player?.isAlive()) return false;
    const px = Math.floor(this.player.x);
    const py = Math.floor(this.player.y);
    const radius = this.runConfig.interactRadius;
    let target = null;
    let targetDistance = Infinity;
    const minX = Math.floor(px - radius);
    const maxX = Math.ceil(px + radius);
    const minY = Math.floor(py - radius);
    const maxY = Math.ceil(py + radius);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const tile = this.world.getTerrain(x, y);
        if (tile !== TerrainType.PORTAL && tile !== TerrainType.CRYSTAL) continue;
        const distance = Math.hypot(x - this.player.x, y - this.player.y);
        if (distance <= radius && distance < targetDistance) {
          targetDistance = distance;
          target = { x, y, tile };
        }
      }
    }
    if (target?.tile === TerrainType.PORTAL) {
      if (this.time < this.lastPortalTime + this.runConfig.portalCooldownSeconds) return false;
      const portals = this.world.getPortals();
      if (portals.length < 2) return false;
      const destination =
        portals.find((portal) => portal.x !== target.x || portal.y !== target.y) ?? portals[0];
      this.player.x = destination.x;
      this.player.y = destination.y;
      this.lastPortalTime = this.time;
      this.attackEffects.push({
        type: 'impact',
        x: destination.x,
        y: destination.y,
        radius: 2,
        color: '#8a2be2',
        t: this.time,
        duration: 0.3,
      });
      return true;
    }
    if (target?.tile === TerrainType.CRYSTAL) {
      this.world.setTerrain(target.x, target.y, TerrainType.FLOOR);
      this.energy = Math.min(this.maxEnergy, this.energy + this.runConfig.crystalEnergy);
      this.attackEffects.push({
        type: 'impact',
        x: target.x,
        y: target.y,
        radius: 2,
        color: '#00ffff',
        t: this.time,
        duration: 0.3,
      });
      return true;
    }
    const nearby = this.pickups.filter(
      (pickup) => Math.hypot(pickup.x - this.player.x, pickup.y - this.player.y) <= radius,
    );
    for (const pickup of nearby) this.collectPickup(pickup);
    return nearby.length > 0;
  }

  /**
   * Checks if there's an interactable target within the given radius around the player.
   * A target is a portal tile, a crystal tile, or a nearby pickup.
   * @param {number} [radius] Search radius; defaults to the run's interact radius.
   * @returns {boolean} True if an interactable target exists within the radius.
   */
  hasInteractableTarget(radius = this.runConfig?.interactRadius ?? 2.5) {
    if (!this.player?.isAlive()) return false;
    const px = Math.floor(this.player.x);
    const py = Math.floor(this.player.y);
    const minX = Math.floor(px - radius);
    const maxX = Math.ceil(px + radius);
    const minY = Math.floor(py - radius);
    const maxY = Math.ceil(py + radius);

    // Check for portals and crystals in terrain
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (x < 0 || y < 0 || x >= this.world.width || y >= this.world.height) continue;
        const tile = this.world.getTerrain(x, y);
        if (tile === TerrainType.PORTAL || tile === TerrainType.CRYSTAL) return true;
      }
    }

    // Check for pickups
    return this.pickups.some(
      (pickup) => Math.hypot(pickup.x - this.player.x, pickup.y - this.player.y) <= radius,
    );
  }

  // -----------------------------------------------------------------------
  // Pickups, resources and glyph absorption
  // -----------------------------------------------------------------------

  /**
   * Adds a pickup to the world.
   * @param {string} type
   * @param {number} x
   * @param {number} y
   * @param {Object} [options]
   * @returns {Object}
   */
  spawnPickup(type, x, y, options = {}) {
    const defaults = {
      xp: { value: 10, symbol: '+', color: '#ffeb3b' },
      gold: { value: 1, symbol: '$', color: '#ffd700' },
      energy: { value: 10, symbol: 'o', color: '#2196f3' },
      fragment: { value: 1, symbol: '*', color: '#9c27b0' },
      essence: { value: 1, symbol: '%', color: '#e91e63' },
      glyph: { value: 1, symbol: options.glyphSymbol ?? 'o', color: '#00ffff' },
    };
    const preset = defaults[type] ?? defaults.xp;
    const pickup = {
      id: `pickup-${this.nextPickupId++}`,
      type,
      x,
      y,
      value: options.value ?? preset.value,
      symbol: options.symbol ?? preset.symbol,
      color: options.color ?? preset.color,
    };
    if (type === 'glyph') {
      pickup.glyphSymbol = options.glyphSymbol ?? pickup.symbol;
    }
    this.pickups.push(pickup);
    return pickup;
  }

  /**
   * Attracts nearby pickups and collects those in range.
   * @param {number} dt
   */
  collectPickups(dt) {
    if (this.pickups.length === 0 || !this.player?.isAlive()) return;
    const config = this.runConfig.pickup;
    const collectRadius = config.magnetRadius + (this.passiveMagnetBonus ?? 0);
    const pullRadius =
      (this.hasMagnetWeapon ? config.magnetWeaponRadius : config.pullRadius) +
      (this.passiveMagnetBonus ?? 0);
    const remaining = [];
    // Iterate over a snapshot: collectPickup removes items from this.pickups.
    for (const pickup of [...this.pickups]) {
      const dx = this.player.x - pickup.x;
      const dy = this.player.y - pickup.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= collectRadius) {
        this.collectPickup(pickup);
        continue;
      }
      if (distance <= pullRadius && distance > 0) {
        const step = Math.min(distance, 12 * Math.max(dt, 0));
        pickup.x += (dx / distance) * step;
        pickup.y += (dy / distance) * step;
      }
      remaining.push(pickup);
    }
    this.pickups = remaining;
  }

  /**
   * Collects a single pickup and applies its reward.
   * @param {Object} pickup
   */
  collectPickup(pickup) {
    const index = this.pickups.indexOf(pickup);
    if (index !== -1) this.pickups.splice(index, 1);
    switch (pickup.type) {
      case 'xp':
        this.progression.addXp(pickup.value);
        break;
      case 'gold':
        this.resources.gold += pickup.value;
        break;
      case 'energy':
        this.energy = Math.min(this.maxEnergy, this.energy + pickup.value);
        break;
      case 'fragment':
        this.resources.fragments += pickup.value;
        break;
      case 'essence':
        this.resources.essence += pickup.value;
        break;
      case 'glyph':
        this.absorbGlyph(pickup.glyphSymbol ?? pickup.symbol);
        break;
      default:
        break;
    }
  }

  /**
   * Absorbs a defeated enemy's glyph fragment, increasing the player's glyph
   * weight up to the configured cap (trade-off: durability/damage vs speed).
   * @param {string} _symbol
   * @returns {boolean}
   */
  absorbGlyph(_symbol) {
    if (!this.player?.glyph) return false;
    const maxWeight = this.runConfig.glyphAbsorb.maxWeight;
    if (this.player.getEffectiveWeight() >= maxWeight) return false;
    const increment = this.runConfig.glyphAbsorb.increment;
    this.player.glyph.baseWeight = Math.min(1000, this.player.glyph.baseWeight + increment);
    this.absorptions += 1;
    this.attackEffects.push({
      type: 'impact',
      x: this.player.x,
      y: this.player.y,
      radius: 1.5,
      color: '#00ffff',
      t: this.time,
      duration: 0.25,
    });
    return true;
  }

  /**
   * Drops bonus pickups for a defeated enemy without consuming randomness.
   * @param {Object} enemy
   */
  dropBonusPickups(enemy) {
    const weight = Math.max(1, enemy.getEffectiveWeight?.() ?? 1);
    const goldValue = 1 + Math.floor(weight / 10);
    this.spawnPickup('gold', enemy.x, enemy.y, { value: goldValue });
    if (enemy.archetype === 'shooter' || enemy.archetype === 'corruptor' || this.kills % 4 === 0) {
      this.spawnPickup('energy', enemy.x, enemy.y, { value: 10 });
    }
    if (enemy.archetype === 'elite' || enemy.archetype === 'boss' || this.kills % 5 === 0) {
      this.spawnPickup('fragment', enemy.x, enemy.y, { value: 1 });
    }
    if (enemy.isRunBoss) {
      this.spawnPickup('essence', enemy.x, enemy.y, { value: 2 });
      this.spawnPickup('fragment', enemy.x, enemy.y, { value: 2 });
      this.spawnPickup('glyph', enemy.x, enemy.y, {
        value: 1,
        glyphSymbol: enemy.glyph?.symbol ?? 'o',
      });
    } else if (this.kills % 3 === 0 || enemy.archetype === 'elite') {
      this.spawnPickup('glyph', enemy.x, enemy.y, {
        value: 1,
        glyphSymbol: enemy.glyph?.symbol ?? 'o',
      });
    }
  }

  // -----------------------------------------------------------------------
  // Combat
  // -----------------------------------------------------------------------

  /**
   * Resolves contact damage between enemies and the player,
   * then awards XP for each defeated enemy.
   */
  processCombatAndXP() {
    let bossDefeated = false;
    const xpBaseMultiplier = 1 + (this.upgradeStats.xpGain ?? 0);
    const difficultyXp = this.difficultyConfig?.xpMultiplier ?? 1;
    // Award XP from defeat events BEFORE clearing the queue.
    for (const event of this.events) {
      if (
        event.type === CombatEventType.CHARACTER_DEFEATED &&
        event.payload.targetId !== this.player?.id
      ) {
        const enemy = this.enemies.find((candidate) => candidate.id === event.payload.targetId);
        const xp = Math.round(
          XP_PER_DEFEAT_LEVEL_FACTOR *
            (this.progression.level + 1) *
            xpBaseMultiplier *
            difficultyXp,
        );
        const distance =
          enemy && this.player ? Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) : 0;
        const autoCollect = !enemy || distance <= this.runConfig.pickup.magnetRadius;
        if (autoCollect) {
          this.progression.addXp(xp);
        } else {
          this.spawnPickup('xp', enemy.x, enemy.y, { value: xp, symbol: '+', color: '#ffeb3b' });
        }
        const healOnKill = this.upgradeStats.healOnKill ?? 0;
        if (healOnKill > 0 && this.player?.isAlive()) {
          this.player.heal(healOnKill);
        }
        if (enemy) this.dropBonusPickups(enemy);
        if (enemy?.isRunBoss || event.payload.targetId === this.runBossId) {
          bossDefeated = true;
        }
      }
    }

    // Remove dead enemies and update kills counter (this also clears events).
    this.processCombatEvents();
    if (bossDefeated && this.player?.isAlive()) {
      this.victory = true;
      this.gameOver = true;
      this.running = false;
      this.levelUpOffers = [];
      this.levelUpPaused = false;
      return;
    }
    if (this.player && !this.player.isAlive()) {
      this.gameOver = true;
      this.running = false;
      this.levelUpOffers = [];
      this.levelUpPaused = false;
    } else {
      this.getLevelUpOffers();
    }
  }

  /**
   * Updates weapon attack scheduling.
   * @param {number} _dt
   */
  updateWeapons(_dt) {
    if (this.enemies.length === 0 && this.pickups.length === 0) return;
    const range = BASE_ATTACK_RANGE + (this.upgradeStats.attackRange ?? 0);
    const extraTargets = this.upgradeStats.extraTargets ?? 0;
    for (const weapon of this.weapons) {
      if (!weapon.canAttack(this.time)) continue;
      if (weapon.category === 'support' && weapon.baseDamage <= 0) {
        if (this.applySupportWeapon(weapon)) {
          weapon.tryAttack(this.time);
        }
        continue;
      }
      if (this.enemies.length === 0) continue;
      let targets = this.findNearestEnemies(1 + extraTargets, range);
      if (weapon.category === 'projectile') {
        targets = targets.filter((target) => !this.isProjectilePathBlocked(this.player, target));
      }
      if (targets.length === 0) continue;
      weapon.tryAttack(this.time);
      for (const target of targets) {
        this.resolveWeaponHit(weapon, target);
      }
    }
  }

  /**
   * Applies the periodic effect of a support weapon.
   * @param {Object} weapon
   * @returns {boolean} Whether the support effect activated.
   */
  applySupportWeapon(weapon) {
    const baseId = weapon.id.split('-')[0];
    if (baseId === 'magnet' || weapon.name.includes('Magnet')) {
      for (const pickup of this.pickups) {
        const dx = this.player.x - pickup.x;
        const dy = this.player.y - pickup.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 0) {
          const step = Math.min(distance, 4);
          pickup.x += (dx / distance) * step;
          pickup.y += (dy / distance) * step;
        }
      }
      return true;
    }
    if (baseId === 'corruptor' || weapon.name.includes('Corruptor')) {
      let affected = false;
      for (const enemy of this.enemies) {
        if (!enemy.isAlive()) continue;
        if (Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) <= 8) {
          enemy.weakenedUntil = this.time + 4;
          affected = true;
        }
      }
      if (affected) {
        this.attackEffects.push({
          type: 'impact',
          x: this.player.x,
          y: this.player.y,
          radius: 4,
          color: '#9c27b0',
          t: this.time,
          duration: ATTACK_EFFECT_DURATION,
        });
      }
      return affected;
    }
    if (baseId === 'fortress' || weapon.name.includes('Fortress')) {
      // Fortress is a passive damage-reduction barrier (see resolveContactCombat).
      return false;
    }
    return false;
  }

  /**
   * Checks whether rock terrain blocks a projectile path between two points.
   * @param {{x:number,y:number}} from
   * @param {{x:number,y:number}} to
   * @returns {boolean}
   */
  isProjectilePathBlocked(from, to) {
    if (!this.world) return false;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(distance * 2));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const tile = this.world.getTerrain(Math.floor(from.x + dx * t), Math.floor(from.y + dy * t));
      if (tile === TerrainType.ROCK) return true;
    }
    return false;
  }

  /**
   * Resolves one weapon hit against a target, applying all offensive upgrade
   * modifiers and recording the corresponding visual effect.
   * @param {Object} weapon
   * @param {Object} target
   */
  resolveWeaponHit(weapon, target) {
    const stats = this.upgradeStats;
    let amount = weapon.baseDamage * (this.passiveDamageMultiplier ?? 1);
    const hpRatio = target.maxHp > 0 ? target.hp / target.maxHp : 0;
    if (stats.firstStrikeBonus && target.hp >= target.maxHp) {
      amount *= 1 + stats.firstStrikeBonus;
    }
    if (stats.executeBonus && hpRatio <= 0.3) {
      amount *= 1 + stats.executeBonus;
    }
    if (stats.giantSlayer && GIANT_ARCHETYPES.has(target.archetype)) {
      amount *= 1 + stats.giantSlayer;
    }
    if (stats.swarmSlayer && SWARM_ARCHETYPES.has(target.archetype)) {
      amount *= 1 + stats.swarmSlayer;
    }
    let critical = false;
    const critChance = (stats.critChance ?? 0) + (this.passiveCritChance ?? 0);
    if (critChance > 0 && this.random.next() < critChance) {
      critical = true;
      amount *= 2 + (stats.critDamage ?? 0);
    }
    const result = resolveAttack({
      attacker: this.player,
      target,
      amount: Math.max(1, Math.round(amount)),
    });
    this.events.push(...result.events);
    if (stats.lifesteal && this.player.isAlive()) {
      this.player.heal(stats.lifesteal);
    }
    this.recordWeaponEffect(weapon, target, critical);
  }

  /**
   * Records a projectile flying to the target (projectile weapons) or a blood
   * splatter on the target (melee/area/support weapons).
   * @param {Object} weapon
   * @param {Object} target
   * @param {boolean} critical
   */
  recordWeaponEffect(weapon, target, critical) {
    const color = critical ? '#ffeb3b' : '#e53935';
    if (weapon.category === 'projectile') {
      this.attackEffects.push({
        type: 'projectile',
        x: this.player.x,
        y: this.player.y,
        targetX: target.x,
        targetY: target.y,
        symbol: weapon.glyph?.symbol ?? '*',
        color: critical ? '#ffeb3b' : '#ffd54f',
        t: this.time,
        duration: PROJECTILE_EFFECT_DURATION,
      });
      // The splatter starts when the projectile reaches the target.
      this.attackEffects.push({
        type: 'blood',
        x: target.x,
        y: target.y,
        color,
        t: this.time + PROJECTILE_EFFECT_DURATION,
        duration: BLOOD_EFFECT_DURATION,
      });
    } else {
      this.attackEffects.push({
        type: 'blood',
        x: target.x,
        y: target.y,
        color,
        t: this.time,
        duration: BLOOD_EFFECT_DURATION,
      });
    }
  }

  /**
   * Finds the nearest alive enemies within range, ordered by distance.
   * @param {number} limit Maximum number of targets.
   * @param {number} [maxDistance=Infinity] Maximum distance in tiles.
   * @returns {Array<Object>}
   */
  findNearestEnemies(limit, maxDistance = Infinity) {
    return this.enemies
      .filter((enemy) => enemy.isAlive())
      .map((enemy) => ({
        enemy,
        distance: Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y),
      }))
      .filter((entry) => entry.distance <= maxDistance)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, Math.max(1, limit))
      .map((entry) => entry.enemy);
  }

  /**
   * Finds the nearest alive enemy to the player.
   * @returns {Object|null}
   */
  findNearestEnemy() {
    return this.findNearestEnemies(1)[0] ?? null;
  }

  /** Advance run-local spawning using the simulation delta in seconds. */
  updateSpawning(dt) {
    this.spawner.update(this, dt);
  }

  /**
   * Resolves contact damage between enemies and the player.
   */
  resolveContactCombat() {
    for (const enemy of this.enemies) {
      if (!enemy.isAlive() || !this.player.isAlive()) continue;
      if (this.time < this.dashActiveUntil) continue;
      if (charactersCollide(enemy, this.player)) {
        const last = this.lastContactAttack.get(enemy.id);
        if (last !== undefined && this.time - last < CONTACT_ATTACK_COOLDOWN) continue;
        this.lastContactAttack.set(enemy.id, this.time);
        // Dodge upgrade: avoid this contact attack entirely.
        const dodge = this.upgradeStats.dodge ?? 0;
        if (dodge > 0 && this.random.next() < dodge) continue;
        // Record a transient attack effect at the enemy's position.
        this.attackEffects.push({ type: 'impact', x: enemy.x, y: enemy.y, t: this.time });
        const reduction =
          (this.upgradeStats.damageReduction ?? 0) +
          (this.passiveArmor ?? 0) +
          (this.hasFortressWeapon ? 0.1 : 0);
        const clampedReduction = Math.min(0.8, reduction);
        const amount = enemy.getDerivedStats().damage * (1 - clampedReduction);
        const result = resolveAttack({
          attacker: enemy,
          target: this.player,
          amount,
        });
        this.events.push(...result.events);
        const damageEvent = result.events.find(
          (event) => event.type === CombatEventType.DAMAGE_APPLIED,
        );
        if (damageEvent) {
          this.contactAttacks.push({
            enemyId: enemy.id,
            damage: damageEvent.payload.amount,
            t: this.time,
          });
        }
        // Thorns upgrade: the attacker takes damage back.
        const thorns = this.upgradeStats.thorns ?? 0;
        if (thorns > 0 && enemy.isAlive()) {
          const thornsResult = resolveAttack({
            attacker: this.player,
            target: enemy,
            amount: thorns,
          });
          this.events.push(...thornsResult.events);
          this.attackEffects.push({
            type: 'blood',
            x: enemy.x,
            y: enemy.y,
            color: '#e53935',
            t: this.time,
            duration: BLOOD_EFFECT_DURATION,
          });
        }
      }
    }
  }

  /**
   * Processes accumulated combat events (defeats -> kills counter).
   */
  processCombatEvents() {
    for (const event of this.events) {
      if (
        event.type === CombatEventType.CHARACTER_DEFEATED &&
        event.payload.targetId !== this.player?.id
      ) {
        this.kills += 1;
        this.enemies = this.enemies.filter((e) => e.id !== event.payload.targetId);
      }
    }
    this.events = [];
  }

  // -----------------------------------------------------------------------
  // Presentation-facing snapshot
  // -----------------------------------------------------------------------

  /**
   * Produces a render snapshot for Presentation. Rendering must not mutate
   * domain state; the snapshot is a plain view model.
   * @returns {GameSnapshot}
   */
  snapshot() {
    const player = this.player;
    const weaponName =
      player && player.weaponName
        ? player.weaponName
        : this.weapons.length > 0
          ? this.weapons[0].name
          : 'none';
    const biomeDef = this.world ? getWorldBiome(this.world) : null;

    return {
      character: { id: this.characterId, name: this.characterName },
      biome: biomeDef
        ? {
            id: biomeDef.id,
            name: biomeDef.name,
            circle: biomeDef.circle,
            floorColor: biomeDef.floorColor,
            accentColor: biomeDef.accentColor,
          }
        : null,
      difficulty: {
        id: this.difficultyId,
        name: this.difficultyConfig?.name ?? 'Normal',
      },
      phase: { id: this.phase.id, name: this.phase.name },
      runDurationSeconds: this.runConfig.runDurationSeconds,
      victory: this.victory,
      player: player
        ? {
            id: player.id,
            symbol: player.glyph.symbol,
            x: player.x,
            y: player.y,
            hp: player.hp,
            maxHp: player.maxHp,
            weight: player.getEffectiveWeight(),
            derivedStats: player.getDerivedStats(),
            weaponName,
          }
        : null,
      enemies: this.enemies.map((e) => ({
        id: e.id,
        typeId: e.typeId,
        name: e.name,
        archetype: e.archetype,
        symbol: e.glyph.symbol,
        x: e.x,
        y: e.y,
        hp: e.hp,
        maxHp: e.maxHp,
        isBoss: Boolean(e.isRunBoss),
        corrupted: Boolean(e.corruptedUntil && e.corruptedUntil > this.time),
        weakened: Boolean(e.weakenedUntil && e.weakenedUntil > this.time),
      })),
      world: this.world
        ? {
            width: this.world.width,
            height: this.world.height,
            biome: this.world.biome,
            floorColor: biomeDef?.floorColor,
            accentColor: biomeDef?.accentColor,
            terrain: this.world.terrain,
          }
        : null,
      weapons: this.weapons.map((weapon) => ({
        id: weapon.id,
        name: weapon.name,
        symbol: weapon.glyph?.symbol ?? '',
        category: weapon.category,
        damage: weapon.baseDamage,
        cooldown: weapon.cooldown,
        remainingCooldown:
          weapon.lastAttackTime === null
            ? 0
            : Math.max(0, weapon.cooldown - (this.time - weapon.lastAttackTime)),
      })),
      pickups: this.pickups.map((pickup) => ({ ...pickup })),
      resources: { ...this.resources },
      energy: this.energy,
      maxEnergy: this.maxEnergy,
      absorptions: this.absorptions,
      passives: this.passives.map((id) => {
        const def = getPassiveDef(id);
        return {
          id,
          name: def?.name ?? id,
          symbol: def?.symbol ?? '?',
          description: def?.description ?? '',
        };
      }),
      dashCooldown: Math.max(0, this.dashReadyAt - this.time),
      specialCooldown: Math.max(0, this.specialReadyAt - this.time),
      worldEvents: this.worldEvents.map((event) => ({ ...event })),
      fusions: this.getAvailableFusions().map((fusion) => ({
        key: fusion.key,
        resultName: fusion.resultName,
      })),
      time: this.time,
      kills: this.kills,
      running: this.running,
      gameOver: this.gameOver,
      effects: this.attackEffects,
    };
  }
}

export { FIXED_TIMESTEP_SECONDS, MAX_ENEMIES, CONTACT_ATTACK_COOLDOWN, MAX_WEAPONS, MAX_PASSIVES };
