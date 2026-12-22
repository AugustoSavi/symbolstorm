import spawningConfig from '../../../config/spawning.json';
import { ENEMY_CATALOG, createEnemyFromType } from '../../domain/character/EnemyCatalog.js';

export const MAX_ENEMIES = 200;

/** Run-local population controller. Catalog rates weight families, not ticks. */
export class EnemySpawner {
  /** @param {import('../ports/random.js').RandomProviderLike} random Seeded random port. */
  constructor(random) {
    this.random = random;
    this.reset();
  }

  /** Reset all scheduling, eligibility and ID state for a new run. */
  reset() {
    this.nextId = 1;
    this.credits = spawningConfig.initialPopulation;
    this.pending = [...ENEMY_CATALOG].sort((a, b) => a.availableAtSeconds - b.availableAtSeconds);
    this.eligibleCount = 0;
    this.weighted = [];
    this.totalWeight = 0;
  }

  /** Rebuild the weighted table only when another type becomes eligible. */
  updateEligible(time) {
    let count = this.eligibleCount;
    while (count < this.pending.length && this.pending[count].availableAtSeconds <= time) count++;
    if (count === this.eligibleCount) return;
    this.eligibleCount = count;
    const familySizes = new Map();
    for (let i = 0; i < count; i++) {
      const type = this.pending[i];
      if (type.spawnRate > 0) {
        familySizes.set(type.archetype, (familySizes.get(type.archetype) ?? 0) + 1);
      }
    }
    this.weighted = [];
    this.totalWeight = 0;
    for (let i = 0; i < count; i++) {
      const type = this.pending[i];
      if (type.spawnRate <= 0) continue;
      this.totalWeight += type.spawnRate / familySizes.get(type.archetype);
      this.weighted.push({ type, cumulative: this.totalWeight });
    }
  }

  /**
   * Finds an unoccupied traversable tile around the player.
   * @param {object} game
   * @param {Set<string>} occupied
   * @returns {{x:number,y:number}|null}
   */
  findSpawnPosition(game, occupied = new Set()) {
    for (let attempt = 0; attempt < spawningConfig.placementAttempts; attempt++) {
      const angle = this.random.next() * Math.PI * 2;
      const minDist = game.spawnMinDistance ?? spawningConfig.minDistance;
      const maxDist = game.spawnMaxDistance ?? spawningConfig.maxDistance;
      const distance = minDist + this.random.next() * (maxDist - minDist);
      const x = Math.floor(game.player.x + Math.cos(angle) * distance);
      const y = Math.floor(game.player.y + Math.sin(angle) * distance);
      if (
        Math.hypot(x - game.player.x, y - game.player.y) >= minDist &&
        game.world.isTraversable(x, y) &&
        !occupied.has(`${x},${y}`)
      ) {
        return { x, y };
      }
    }
    return null;
  }

  /**
   * Applies run difficulty scaling to a freshly created enemy.
   * @param {object} game
   * @param {object} enemy
   */
  applyDifficulty(game, enemy) {
    const difficulty = game.difficultyConfig;
    if (!difficulty) return;
    const hpMultiplier = difficulty.enemyHpMultiplier ?? 1;
    const damageMultiplier = difficulty.enemyDamageMultiplier ?? 1;
    if (hpMultiplier !== 1) {
      enemy.maxHp = Math.max(1, Math.round(enemy.maxHp * hpMultiplier));
      enemy.hp = enemy.maxHp;
    }
    if (damageMultiplier !== 1) {
      enemy.baseDamage = enemy.baseDamage * damageMultiplier;
    }
  }

  /**
   * Creates and registers a catalog enemy at a position.
   * @param {object} game
   * @param {object} type Catalog entry.
   * @param {{x:number,y:number}} position
   * @param {{id?:string, isRunBoss?:boolean}} [options]
   * @returns {object}
   */
  createSpawnedEnemy(game, type, position, options = {}) {
    const id = options.id ?? `enemy-${this.nextId++}`;
    const enemy = createEnemyFromType({
      id,
      enemyType: type.id,
      ...position,
    });
    // Metadata is a presentation-facing application contract even for legacy characters.
    enemy.typeId = type.id;
    enemy.name = type.name;
    if (options.isRunBoss) enemy.isRunBoss = true;
    this.applyDifficulty(game, enemy);
    game.enemies.push(enemy);
    return enemy;
  }

  /**
   * Spawns several enemies immediately (used by Mass Invasion / boss adds).
   * @param {object} game
   * @param {number} count
   * @returns {number} Number of enemies spawned.
   */
  spawnBurst(game, count) {
    if (!game.world?.isTraversable || !game.player || count <= 0) return 0;
    this.updateEligible(game.time);
    if (this.totalWeight <= 0) return 0;
    const occupied = new Set(
      game.enemies.map((enemy) => `${Math.floor(enemy.x)},${Math.floor(enemy.y)}`),
    );
    let spawned = 0;
    while (spawned < count && game.enemies.length < MAX_ENEMIES) {
      const position = this.findSpawnPosition(game, occupied);
      if (!position) break;
      const roll = this.random.next() * this.totalWeight;
      const choice = this.weighted.find((entry) => roll < entry.cumulative) ?? this.weighted.at(-1);
      this.createSpawnedEnemy(game, choice.type, position);
      occupied.add(`${position.x},${position.y}`);
      spawned += 1;
    }
    return spawned;
  }

  /**
   * Spawns a specific archetype near the player.
   * @param {object} game
   * @param {string} archetype
   * @param {object} [options]
   * @param {string} [options.id]
   * @param {boolean} [options.isRunBoss]
   * @param {number} [options.minDistance]
   * @param {number} [options.maxDistance]
   * @returns {object|null}
   */
  spawnArchetype(game, archetype, options = {}) {
    const type = ENEMY_CATALOG.find((entry) => entry.archetype === archetype);
    if (!type || !game.world?.isTraversable) return null;
    const occupied = new Set(
      game.enemies.map((enemy) => `${Math.floor(enemy.x)},${Math.floor(enemy.y)}`),
    );
    const previousMin = game.spawnMinDistance;
    const previousMax = game.spawnMaxDistance;
    if (options.minDistance !== undefined) game.spawnMinDistance = options.minDistance;
    if (options.maxDistance !== undefined) game.spawnMaxDistance = options.maxDistance;
    const position = this.findSpawnPosition(game, occupied) ?? {
      x: Math.floor(game.player.x),
      y: Math.floor(game.player.y),
    };
    game.spawnMinDistance = previousMin;
    game.spawnMaxDistance = previousMax;
    return this.createSpawnedEnemy(game, type, position, {
      id: options.id,
      isRunBoss: options.isRunBoss,
    });
  }

  /**
   * Advance the spawn budget with simulation time, and fill the gradual population target.
   * @param {object} game GameEngine with world, player and enemies.
   * @param {number} dt Seconds advanced by the simulation.
   */
  update(game, dt) {
    if (!game.world?.spawnRegions?.length || dt <= 0) return;
    this.credits = Math.min(
      spawningConfig.maxSpawnBurst,
      this.credits + dt * spawningConfig.spawnsPerSecond,
    );
    const target = Math.min(
      MAX_ENEMIES,
      spawningConfig.initialPopulation +
        Math.floor(game.time * spawningConfig.populationGrowthPerSecond),
    );
    if (game.enemies.length >= target || this.credits < 1) return;
    this.updateEligible(game.time);
    if (!this.totalWeight) return;

    // Construct occupancy only when attempting spawns, not on every simulation tick.
    const occupied = new Set();
    for (const enemy of game.enemies) {
      occupied.add(`${Math.floor(enemy.x)},${Math.floor(enemy.y)}`);
    }
    while (game.enemies.length < target && this.credits >= 1) {
      const position = this.findSpawnPosition(game, occupied);
      // Do not spin on worlds without suitable tiles; try again on a later update.
      if (!position) break;
      const roll = this.random.next() * this.totalWeight;
      const choice = this.weighted.find((entry) => roll < entry.cumulative);
      const type = choice.type;
      this.createSpawnedEnemy(game, type, position);
      occupied.add(`${position.x},${position.y}`);
      this.credits -= 1;
    }
  }
}
