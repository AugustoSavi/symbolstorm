/**
 * @fileoverview World bounded context.
 *
 * Owns: world model, biomes, terrain, obstacles, procedural generation, spawn regions,
 * and world validation.
 *
 * All procedural randomness flows through an injected RandomProvider port
 * (see src/application/ports/random.js). The domain does not import the
 * infrastructure implementation; it receives it via constructor/use-case.
 */

// ---------------------------------------------------------------------------
// Terrain types
// ---------------------------------------------------------------------------

/**
 * Terrain types (logical grid tiles).
 * @enum {string}
 */
export const TerrainType = {
  FLOOR: 'floor',
  WALL: 'wall',
  WATER: 'water',
  LAVA: 'lava',
  TREE: 'tree',
  ROCK: 'rock',
  PORTAL: 'portal',
  CRYSTAL: 'crystal',
};

/**
 * Traversable terrain types (walkable). Water slows movement and lava deals
 * periodic damage, but both can be crossed; crystal and portal are special
 * interactive tiles.
 * @type {Set<string>}
 */
const TRAVERSABLE = new Set([
  TerrainType.FLOOR,
  TerrainType.WATER,
  TerrainType.LAVA,
  TerrainType.CRYSTAL,
  TerrainType.PORTAL,
]);

/**
 * Obstacle types that block movement and projectiles.
 * @type {Set<string>}
 */
const BLOCKING = new Set([TerrainType.WALL, TerrainType.ROCK, TerrainType.TREE]);

/**
 * Nine standalone maps inspired by Dante's circles of Hell.
 *
 * The run order is intentionally reversed: the player begins in the deepest
 * circle (9, Treachery) and unlocks/ascends toward Limbo (1). Each entry is a
 * complete run map, not a phase of a single campaign.
 */
export const BIOMES = [
  {
    id: 'circle-9-treachery',
    circle: 9,
    name: 'Treachery (Cocytus)',
    description: 'The frozen lake of Cocytus. Slippery water, crystal prisons, and walls of ice.',
    floorColor: '#10202b',
    accentColor: '#81d4fa',
    terrainWeights: { water: 0.48, wall: 0.2, rock: 0.17, crystal: 0.15 },
    darkTerrainChance: 0,
  },
  {
    id: 'circle-8-fraud',
    circle: 8,
    name: 'Fraud (Malebolge)',
    description: 'Malebolge trenches. False portals, stone walls, and hidden shooters.',
    floorColor: '#1b1410',
    accentColor: '#ffb74d',
    terrainWeights: { wall: 0.38, rock: 0.24, portal: 0.2, crystal: 0.18 },
    darkTerrainChance: 0,
  },
  {
    id: 'circle-7-violence',
    circle: 7,
    name: 'Violence (Phlegethon)',
    description: 'The river of boiling blood. Lava and scorched rock punish every step.',
    floorColor: '#2a0f0b',
    accentColor: '#ff7043',
    terrainWeights: { lava: 0.45, water: 0.2, rock: 0.2, wall: 0.15 },
    darkTerrainChance: 0,
  },
  {
    id: 'circle-6-heresy',
    circle: 6,
    name: 'Heresy (Dis)',
    description: 'Flaming tombs inside the walls of Dis. Lava, stone, and heretic elites.',
    floorColor: '#21100d',
    accentColor: '#ff8a65',
    terrainWeights: { wall: 0.3, lava: 0.27, rock: 0.23, crystal: 0.2 },
    darkTerrainChance: 0,
  },
  {
    id: 'circle-5-anger',
    circle: 5,
    name: 'Anger (Styx)',
    description: 'The swamp of Styx. Slow water, drowned trees, and corrupted spirits.',
    floorColor: '#101d19',
    accentColor: '#4db6ac',
    terrainWeights: { water: 0.42, tree: 0.22, rock: 0.2, wall: 0.16 },
    darkTerrainChance: 0,
  },
  {
    id: 'circle-4-greed',
    circle: 4,
    name: 'Greed',
    description: 'Vaults of hoarded wealth. Crystal clusters, heavy stone, and gold-laden enemies.',
    floorColor: '#211b0c',
    accentColor: '#ffd54f',
    terrainWeights: { crystal: 0.4, rock: 0.28, wall: 0.2, tree: 0.12 },
    darkTerrainChance: 0,
  },
  {
    id: 'circle-3-gluttony',
    circle: 3,
    name: 'Gluttony',
    description: 'Rain-soaked mud and endless swarms beneath Cerberus.',
    floorColor: '#171a10',
    accentColor: '#aed581',
    terrainWeights: { water: 0.35, tree: 0.25, rock: 0.22, wall: 0.18 },
    darkTerrainChance: 0,
  },
  {
    id: 'circle-2-lust',
    circle: 2,
    name: 'Lust',
    description: 'The winds of Lust. Open ground, scattered trees, and lightning-fast runners.',
    floorColor: '#1d1220',
    accentColor: '#f06292',
    terrainWeights: { water: 0.28, tree: 0.3, rock: 0.22, wall: 0.2 },
    darkTerrainChance: 0,
  },
  {
    id: 'circle-1-limbo',
    circle: 1,
    name: 'Limbo',
    description: 'The final gate. Portals, crystals, and the last climb toward the surface.',
    floorColor: '#15151d',
    accentColor: '#b39ddb',
    terrainWeights: { portal: 0.32, crystal: 0.3, wall: 0.2, rock: 0.18 },
    darkTerrainChance: 0,
  },
];

export const DEFAULT_BIOME_ID = 'circle-9-treachery';

export function getBiomeDef(id) {
  return BIOMES.find((biome) => biome.id === id) ?? BIOMES[0];
}

/**
 * Returns biome definitions available for the given unlocked ids.
 * @param {Array<string>} [unlocked]
 * @returns {Array<Object>}
 */
export function getAvailableBiomes(unlocked) {
  if (!Array.isArray(unlocked) || unlocked.length === 0) return [...BIOMES];
  const allowed = new Set(unlocked);
  return BIOMES.filter((biome) => allowed.has(biome.id));
}

// ---------------------------------------------------------------------------
// World model
// ---------------------------------------------------------------------------

/**
 * Represents a generated game world (logical 2D grid of terrain types).
 *
 * @class World
 */
export class World {
  /**
   * @param {Object} params
   * @param {string} params.seed - Seed used for generation (for reproducibility).
   * @param {number} params.width - Logical width (number of columns).
   * @param {number} params.height - Logical height (number of rows).
   */
  constructor({ seed, width, height, biome = DEFAULT_BIOME_ID }) {
    if (!Number.isInteger(width) || width <= 0) {
      throw new RangeError(`World width must be a positive integer, got ${width}`);
    }
    if (!Number.isInteger(height) || height <= 0) {
      throw new RangeError(`World height must be a positive integer, got ${height}`);
    }
    this.seed = seed;
    this.width = width;
    this.height = height;
    this.biome = getBiomeDef(biome).id;
    /** @type {Array<TerrainType>} Row-major grid of terrain types. */
    this.terrain = new Array(width * height).fill(TerrainType.FLOOR);
    /** Player spawn position. */
    this.playerSpawn = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
    /** @type {Array<{x:number, y:number, types:string[]}>} Enemy spawn regions. */
    this.spawnRegions = [];
  }

  /**
   * Converts (x, y) to a grid index; returns -1 when out of bounds.
   * @param {number} x
   * @param {number} y
   * @returns {number}
   */
  _index(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return -1;
    return y * this.width + x;
  }

  /**
   * Gets terrain at logical coordinates.
   * @param {number} x
   * @param {number} y
   * @returns {TerrainType|null} null when out of bounds.
   */
  getTerrain(x, y) {
    const i = this._index(x, y);
    return i === -1 ? null : this.terrain[i];
  }

  /**
   * Sets terrain at logical coordinates.
   * @param {number} x
   * @param {number} y
   * @param {TerrainType} type
   * @returns {boolean} False when out of bounds.
   */
  setTerrain(x, y, type) {
    const i = this._index(x, y);
    if (i === -1) return false;
    this.terrain[i] = type;
    return true;
  }

  /**
   * Whether the tile is traversable (walkable) for characters.
   * @param {number} x
   * @param {number} y
   * @returns {boolean}
   */
  isTraversable(x, y) {
    const t = this.getTerrain(x, y);
    return t !== null && TRAVERSABLE.has(t);
  }

  /**
   * Whether the tile blocks projectiles.
   * @param {number} x
   * @param {number} y
   * @returns {boolean}
   */
  blocksProjectiles(x, y) {
    const t = this.getTerrain(x, y);
    return t !== null && BLOCKING.has(t);
  }

  /**
   * Lists portal tiles in this world.
   * @returns {Array<{x:number, y:number}>}
   */
  getPortals() {
    const portals = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.terrain[y * this.width + x] === TerrainType.PORTAL) portals.push({ x, y });
      }
    }
    return portals;
  }

  /**
   * Validates the world: player spawn traversable and reachable regions exist.
   * @returns {{valid: boolean, errors: string[]}}
   */
  validate() {
    const errors = [];
    const { x, y } = this.playerSpawn;
    if (!this.isTraversable(x, y)) {
      errors.push(`Player spawn (${x}, ${y}) is not traversable`);
    }
    // Reachability: flood fill from player spawn over traversable tiles.
    const reachableCount = this._floodFillCount(x, y);
    const totalTraversable = this.terrain.filter((t) => TRAVERSABLE.has(t)).length;
    if (reachableCount !== totalTraversable) {
      errors.push(
        `Reachable tiles (${reachableCount}) != traversable tiles (${totalTraversable}); map may be split`,
      );
    }
    return { valid: errors.length === 0, errors };
  }

  /**
   * Counts reachable traversable tiles from a start point (flood fill).
   * @param {number} startX
   * @param {number} startY
   * @returns {number}
   */
  _floodFillCount(startX, startY) {
    if (!this.isTraversable(startX, startY)) return 0;
    const visited = new Uint8Array(this.width * this.height);
    const stack = [this._index(startX, startY)];
    let count = 0;
    while (stack.length > 0) {
      const i = stack.pop();
      if (visited[i]) continue;
      visited[i] = 1;
      count++;
      const x = i % this.width;
      const y = Math.floor(i / this.width);
      const neighbors = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (const [nx, ny] of neighbors) {
        const ni = this._index(nx, ny);
        if (ni !== -1 && !visited[ni] && this.isTraversable(nx, ny)) {
          stack.push(ni);
        }
      }
    }
    return count;
  }

  /**
   * Returns a Uint8Array marking visited traversable tiles from a start point.
   * @param {number} startX
   * @param {number} startY
   * @returns {Uint8Array} visited array (length = width * height), 1 = visited.
   */
  _floodFillVisited(startX, startY) {
    if (!this.isTraversable(startX, startY)) {
      return new Uint8Array(this.width * this.height);
    }
    const visited = new Uint8Array(this.width * this.height);
    const stack = [this._index(startX, startY)];
    while (stack.length > 0) {
      const i = stack.pop();
      if (visited[i]) continue;
      visited[i] = 1;
      const x = i % this.width;
      const y = Math.floor(i / this.width);
      const neighbors = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (const [nx, ny] of neighbors) {
        const ni = this._index(nx, ny);
        if (ni !== -1 && !visited[ni] && this.isTraversable(nx, ny)) {
          stack.push(ni);
        }
      }
    }
    return visited;
  }

  /**
   * Returns a deterministic world snapshot (for tests: same seed -> same snapshot).
   * @returns {Object}
   */
  snapshot() {
    return {
      seed: this.seed,
      width: this.width,
      height: this.height,
      biome: this.biome,
      terrain: Array.from(this.terrain),
      playerSpawn: { ...this.playerSpawn },
      spawnRegions: this.spawnRegions.map((r) => ({ ...r })),
    };
  }
}

/**
 * Returns the biome definition for this world.
 * @returns {Object}
 */
export function getWorldBiome(world) {
  return getBiomeDef(world.biome);
}

// ---------------------------------------------------------------------------
// Procedural generation
// ---------------------------------------------------------------------------

/**
 * Generates a world using the injected RandomProvider port.
 * Deterministic: same seed + same config -> same world.
 *
 * @param {Object} params
 * @param {import('../../application/ports/random.js').RandomProviderLike} params.random
 * @param {string} params.seed - Seed identifier for the run.
 * @param {number} [params.width=64] - Logical width.
 * @param {number} [params.height=64] - Logical height.
 * @param {Object} [params.config] - Generation config (obstacle density, etc.).
 * @returns {World}
 */
export function generateWorld({ random, seed, width = 64, height = 64, config = {} }) {
  if (!random || typeof random.next !== 'function') {
    throw new TypeError('generateWorld requires a RandomProvider port');
  }
  const obstacleDensity = config.obstacleDensity ?? 0.08;
  const biome = getBiomeDef(config.biome ?? DEFAULT_BIOME_ID);
  const world = new World({ seed, width, height, biome: biome.id });

  // Scatter terrain deterministically according to biome weights.
  const terrainEntries = Object.entries(biome.terrainWeights);
  const totalTerrainWeight = terrainEntries.reduce((sum, [, weight]) => sum + weight, 0) || 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const r = random.next();
      if (r >= obstacleDensity) continue;
      let roll = random.next() * totalTerrainWeight;
      let terrain = TerrainType.TREE;
      for (const [type, weight] of terrainEntries) {
        roll -= weight;
        if (roll <= 0) {
          terrain = type;
          break;
        }
      }
      world.setTerrain(x, y, terrain);
    }
  }

  // Clear a safe area around the player spawn.
  const cx = world.playerSpawn.x;
  const cy = world.playerSpawn.y;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      world.setTerrain(cx + dx, cy + dy, TerrainType.FLOOR);
    }
  }

  // Carve guaranteed connectivity: a cross of floor tiles through the center.
  for (let x = 0; x < width; x++) world.setTerrain(x, cy, TerrainType.FLOOR);
  for (let y = 0; y < height; y++) world.setTerrain(cx, y, TerrainType.FLOOR);

  // Enemy spawn regions at distributed points.
  const centers = [
    { x: Math.floor(width * 0.25), y: Math.floor(height * 0.25) },
    { x: Math.floor(width * 0.75), y: Math.floor(height * 0.25) },
    { x: Math.floor(width * 0.25), y: Math.floor(height * 0.75) },
    { x: Math.floor(width * 0.75), y: Math.floor(height * 0.75) },
    { x: Math.floor(width * 0.125), y: Math.floor(height * 0.125) },
    { x: Math.floor(width * 0.125), y: Math.floor(height * 0.875) },
    { x: Math.floor(width * 0.875), y: Math.floor(height * 0.125) },
    { x: Math.floor(width * 0.875), y: Math.floor(height * 0.875) },
  ];

  // Carve L-shaped corridors from center to each spawn center to guarantee reachability.
  for (const c of centers) {
    // Horizontal then vertical from center
    const dirX = c.x > cx ? 1 : -1;
    for (let x = cx; x !== c.x; x += dirX) world.setTerrain(x, cy, TerrainType.FLOOR);
    const dirY = c.y > cy ? 1 : -1;
    for (let y = cy; y !== c.y; y += dirY) world.setTerrain(c.x, y, TerrainType.FLOOR);
    world.setTerrain(c.x, c.y, TerrainType.FLOOR);
    world.spawnRegions.push({ x: c.x, y: c.y, types: ['swarm', 'runner'] });
  }

  // Flood-fill from player spawn; any traversable tile not reached becomes WALL
  // (this removes isolated pockets and ensures validation passes).
  const visited = world._floodFillVisited(cx, cy);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (world.isTraversable(x, y) && !visited[world._index(x, y)]) {
        world.setTerrain(x, y, TerrainType.WALL);
      }
    }
  }

  // Ensure center is clear of obstacles
  world.setTerrain(cx, cy, TerrainType.FLOOR);

  return world;
}
