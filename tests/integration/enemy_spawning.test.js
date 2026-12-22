import { describe, expect, it } from 'vitest';
import { GameEngine, MAX_ENEMIES } from '../../src/application/game/Game.js';
import { ENEMY_CATALOG } from '../../src/domain/character/EnemyCatalog.js';
import { getGlyphEncoding } from '../../src/domain/glyph/index.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import spawning from '../../config/spawning.json';

function makeGame(seed = 'spawning') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({ seed, width: 80, height: 80, world: { obstacleDensity: 0.08 } });
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  // Keep real entities alive and stationary to isolate spawning from combat and survival.
  game.updateWeapons = () => {};
  game.resolveContactCombat = () => {};
  return game;
}

function step(game, dt) {
  for (const enemy of game.enemies) enemy.updatePosition = () => {};
  game.update(dt);
}

describe('enemy spawning integration', () => {
  it('exposes a catalog of 256 distinct enemy types (200 ASCII + 56 Unicode)', () => {
    expect(ENEMY_CATALOG).toHaveLength(256);
    const ids = ENEMY_CATALOG.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(
      ENEMY_CATALOG.filter((entry) => getGlyphEncoding(entry.symbol) === 'ascii'),
    ).toHaveLength(200);
    expect(
      ENEMY_CATALOG.filter((entry) => getGlyphEncoding(entry.symbol) === 'unicode'),
    ).toHaveLength(56);
  });

  it('grows from five to the real cap with living entities, replenishes, and resets', () => {
    const game = makeGame();
    step(game, 1 / 60);
    expect(game.enemies).toHaveLength(5);
    expect(MAX_ENEMIES).toBe(200);
    for (let i = 0; i < 1201; i++) step(game, 1);
    expect(game.enemies).toHaveLength(MAX_ENEMIES);
    expect(game.enemies.every((enemy) => enemy.isAlive())).toBe(true);
    const ids = game.enemies.map((enemy) => enemy.id);
    expect(new Set(ids).size).toBe(MAX_ENEMIES);
    step(game, 10);
    expect(game.enemies).toHaveLength(MAX_ENEMIES);

    const removed = game.enemies.shift();
    step(game, 1);
    expect(game.enemies).toHaveLength(MAX_ENEMIES);
    expect(Number(game.enemies.at(-1).id.split('-')[1])).toBeGreaterThan(
      Number(removed.id.split('-')[1]),
    );
    expect(ids).not.toContain(game.enemies.at(-1).id);

    game.restartGame('restart');
    expect(game.time).toBe(0);
    expect(game.enemies).toHaveLength(0);
    game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
    step(game, 1 / 60);
    expect(game.enemies).toHaveLength(5);
    expect(game.enemies[0].id).toBe('enemy-1');
  });

  it('uses traversable unoccupied tiles and exposes catalog identity in snapshots', () => {
    const game = makeGame();
    step(game, 1 / 60);
    const snapshot = game.snapshot();
    const tiles = new Set();
    for (const enemy of snapshot.enemies) {
      const type = ENEMY_CATALOG.find((entry) => entry.id === enemy.typeId);
      expect(type).toBeDefined();
      expect(type.availableAtSeconds).toBeLessThanOrEqual(game.time);
      expect(enemy.name).toBe(type.name);
      expect(enemy.archetype).toBe(type.archetype);
      expect(enemy.symbol).toBe(type.symbol);
      expect(game.world.isTraversable(enemy.x, enemy.y)).toBe(true);
      expect(Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y)).toBeGreaterThanOrEqual(
        spawning.minDistance,
      );
      tiles.add(`${enemy.x},${enemy.y}`);
    }
    expect(tiles.size).toBe(snapshot.enemies.length);
  });

  it('spawns Unicode catalog enemies with their glyph, archetype, and type metadata intact', () => {
    const game = makeGame('unicode-spawn');
    const unicodeType = ENEMY_CATALOG.find((entry) => getGlyphEncoding(entry.symbol) === 'unicode');
    expect(unicodeType).toBeDefined();
    expect(unicodeType.availableAtSeconds).toBeGreaterThan(0);
    expect(game.spawner.pending).toContain(unicodeType);
    game.spawner.updateEligible(0);
    expect(
      game.spawner.weighted.every((entry) => getGlyphEncoding(entry.type.symbol) === 'ascii'),
    ).toBe(true);
    game.spawner.updateEligible(unicodeType.availableAtSeconds);
    expect(game.spawner.weighted.some((entry) => entry.type === unicodeType)).toBe(true);

    const enemy = game.spawner.createSpawnedEnemy(game, unicodeType, {
      x: Math.floor(game.player.x) + 1,
      y: Math.floor(game.player.y),
    });
    expect(enemy.typeId).toBe(unicodeType.id);
    expect(enemy.glyph.symbol).toBe(unicodeType.symbol);
    expect(enemy.glyph.encoding).toBe('unicode');
    expect(enemy.archetype).toBe(unicodeType.archetype);

    const snapshotEnemy = game.snapshot().enemies.find((entry) => entry.id === enemy.id);
    expect(snapshotEnemy).toMatchObject({
      typeId: unicodeType.id,
      name: unicodeType.name,
      symbol: unicodeType.symbol,
      archetype: unicodeType.archetype,
    });
  });

  it('is seeded and follows elapsed simulation time rather than tick count', () => {
    const run = (seed, dt, steps) => {
      const game = makeGame(seed);
      for (let i = 0; i < steps; i++) step(game, dt);
      return game;
    };
    const first = run('repeat', 1, 60);
    const second = run('repeat', 1, 60);
    expect(first.snapshot().enemies).toEqual(second.snapshot().enemies);
    const fine = run('repeat', 0.1, 600);
    expect(fine.enemies.length).toBe(first.enemies.length);
    const other = run('different', 1, 60);
    expect(other.snapshot().enemies).not.toEqual(first.snapshot().enemies);
  });

  it('honors eligibility and normalizes rates by family size', () => {
    const game = makeGame();
    const spawner = game.spawner;
    spawner.pending = [
      { id: 'a', archetype: 'a', spawnRate: 2, availableAtSeconds: 0 },
      { id: 'b', archetype: 'b', spawnRate: 1, availableAtSeconds: 10 },
      { id: 'c', archetype: 'b', spawnRate: 1, availableAtSeconds: 10 },
    ];
    spawner.eligibleCount = 0;
    spawner.updateEligible(0);
    expect(spawner.weighted.map((entry) => entry.type.id)).toEqual(['a']);
    spawner.updateEligible(10);
    expect(spawner.weighted.map((entry) => entry.cumulative)).toEqual([2, 2.5, 3]);
  });

  it('opts out with empty regions and stops bounded attempts on blocked terrain', () => {
    const game = makeGame();
    game.world.spawnRegions = [];
    step(game, 10);
    expect(game.enemies).toHaveLength(0);
    game.world.spawnRegions = [{}];
    game.world.isTraversable = () => false;
    step(game, 1);
    expect(game.enemies).toHaveLength(0);
  });
});
