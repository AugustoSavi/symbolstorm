/**
 * @vitest
 * Domain tests: biome catalog, terrain traversability/blocking, portal lookup,
 * and deterministic biome-aware generation.
 */
import { describe, it, expect } from 'vitest';
import {
  BIOMES,
  DEFAULT_BIOME_ID,
  TerrainType,
  World,
  generateWorld,
  getAvailableBiomes,
  getBiomeDef,
  getWorldBiome,
} from '../../src/domain/world/World.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

function countTerrain(world, type) {
  return world.terrain.filter((tile) => tile === type).length;
}

describe('World biomes and terrain rules', () => {
  it('exposes nine Dante-inspired circle maps in descending depth order', () => {
    expect(BIOMES).toHaveLength(9);
    expect(BIOMES.map((biome) => biome.id)).toEqual([
      'circle-9-treachery',
      'circle-8-fraud',
      'circle-7-violence',
      'circle-6-heresy',
      'circle-5-anger',
      'circle-4-greed',
      'circle-3-gluttony',
      'circle-2-lust',
      'circle-1-limbo',
    ]);
    expect(BIOMES.map((biome) => biome.circle)).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(getBiomeDef('unknown').id).toBe(DEFAULT_BIOME_ID);
    expect(getAvailableBiomes(['circle-1-limbo', 'circle-9-treachery']).map((b) => b.id)).toEqual([
      'circle-9-treachery',
      'circle-1-limbo',
    ]);
  });

  it('treats water, lava, portal and crystal as traversable; walls, rocks and trees as blockers', () => {
    const world = new World({ seed: 1, width: 8, height: 8 });
    for (const [type, traversable, blocks] of [
      [TerrainType.FLOOR, true, false],
      [TerrainType.WATER, true, false],
      [TerrainType.LAVA, true, false],
      [TerrainType.PORTAL, true, false],
      [TerrainType.CRYSTAL, true, false],
      [TerrainType.WALL, false, true],
      [TerrainType.ROCK, false, true],
      [TerrainType.TREE, false, true],
    ]) {
      world.setTerrain(1, 1, type);
      expect(world.isTraversable(1, 1), `${type} traversable`).toBe(traversable);
      expect(world.blocksProjectiles(1, 1), `${type} blocks projectiles`).toBe(blocks);
    }
    expect(world.isTraversable(-1, 0)).toBe(false);
    expect(world.setTerrain(99, 99, TerrainType.WALL)).toBe(false);
  });

  it('lists portal coordinates for interaction', () => {
    const world = new World({ seed: 2, width: 6, height: 5 });
    world.setTerrain(1, 2, TerrainType.PORTAL);
    world.setTerrain(4, 0, TerrainType.PORTAL);
    expect(world.getPortals()).toEqual([
      { x: 4, y: 0 },
      { x: 1, y: 2 },
    ]);
  });

  it('generates the same world for the same seed and biome', () => {
    const first = generateWorld({
      random: new RandomProviderImpl('biome-det'),
      seed: 'biome-det',
      width: 40,
      height: 40,
      config: { biome: 'circle-7-violence' },
    });
    const second = generateWorld({
      random: new RandomProviderImpl('biome-det'),
      seed: 'biome-det',
      width: 40,
      height: 40,
      config: { biome: 'circle-7-violence' },
    });
    expect(first.biome).toBe('circle-7-violence');
    expect(getWorldBiome(first).name).toBe('Violence (Phlegethon)');
    expect(first.snapshot()).toEqual(second.snapshot());
    expect(first.validate().valid).toBe(true);
  });

  it('produces circle-specific terrain features', () => {
    const violence = generateWorld({
      random: new RandomProviderImpl('violence'),
      seed: 'violence',
      width: 60,
      height: 60,
      config: { biome: 'circle-7-violence' },
    });
    expect(countTerrain(violence, TerrainType.LAVA)).toBeGreaterThan(0);

    const fraud = generateWorld({
      random: new RandomProviderImpl('fraud'),
      seed: 'fraud',
      width: 60,
      height: 60,
      config: { biome: 'circle-8-fraud' },
    });
    expect(countTerrain(fraud, TerrainType.CRYSTAL)).toBeGreaterThan(0);
    expect(countTerrain(fraud, TerrainType.PORTAL)).toBeGreaterThan(0);

    const limbo = generateWorld({
      random: new RandomProviderImpl('limbo'),
      seed: 'limbo',
      width: 60,
      height: 60,
      config: { biome: 'circle-1-limbo' },
    });
    expect(countTerrain(limbo, TerrainType.PORTAL)).toBeGreaterThan(1);
    expect(limbo.getPortals().length).toBeGreaterThan(1);
  });

  it('keeps the center spawn area traversable for every biome', () => {
    for (const biome of BIOMES) {
      const world = generateWorld({
        random: new RandomProviderImpl(`spawn-${biome.id}`),
        seed: `spawn-${biome.id}`,
        width: 32,
        height: 32,
        config: { biome: biome.id, obstacleDensity: 0.35 },
      });
      expect(world.validate().valid, biome.id).toBe(true);
      expect(world.isTraversable(world.playerSpawn.x, world.playerSpawn.y)).toBe(true);
    }
  });
});
