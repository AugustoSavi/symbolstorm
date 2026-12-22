/**
 * @vitest
 * Integration tests: character selection, biome selection, and difficulty
 * scaling are applied to a run end-to-end through GameEngine.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { TerrainType } from '../../src/domain/world/World.js';

function startGame(options = {}) {
  const seed = options.seed ?? 'character-biome-difficulty';
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({
    seed,
    width: options.width ?? 80,
    height: options.height ?? 80,
    world: { obstacleDensity: 0.08 },
    ...options,
  });
  return game;
}

function startRunning(options = {}) {
  const game = startGame(options);
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  return game;
}

describe('Character selection integration', () => {
  it('applies Warden stats and glyph to the spawned player and snapshot', () => {
    const game = startGame({ character: 'warden' });
    expect(game.characterId).toBe('warden');
    expect(game.player.maxHp).toBe(140);
    expect(game.player.hp).toBe(140);
    expect(game.player.glyph.symbol).toBe('#');
    const snapshot = game.snapshot();
    expect(snapshot.character.name).toBe('Warden');
    expect(snapshot.player.symbol).toBe('#');
    expect(snapshot.player.maxHp).toBe(140);
  });

  it('applies Caster damage and lower HP', () => {
    const caster = startGame({ character: 'caster' });
    const wanderer = startGame({ character: 'wanderer' });
    expect(caster.player.maxHp).toBeLessThan(wanderer.player.maxHp);
    expect(caster.player.baseDamage).toBeGreaterThan(wanderer.player.baseDamage);
    expect(caster.player.glyph.symbol).toBe('*');
  });

  it('regenerates HP over time for the Medic character', () => {
    const game = startRunning({ character: 'medic' });
    game.player.hp = 50;
    const before = game.player.hp;
    game.updatePlayer(1);
    // Movement doesn't regen; the update loop applies character regen.
    game.player.setIntent(0, 0);
    game.update(0.1);
    expect(game.player.hp).toBeGreaterThan(before);
    expect(game.snapshot().character.name).toBe('Medic');
  });

  it('applies Unicode character glyphs and stats through the run and snapshot', () => {
    const game = startRunning({ character: 'oracle' });
    expect(game.characterId).toBe('oracle');
    expect(game.player.glyph.symbol).toBe('Ω');
    expect(game.player.glyph.encoding).toBe('unicode');
    expect(game.player.maxHp).toBe(95);
    const snapshot = game.snapshot();
    expect(snapshot.character).toEqual({ id: 'oracle', name: 'Oracle' });
    expect(snapshot.player.symbol).toBe('Ω');
    expect(snapshot.player.maxHp).toBe(95);
    expect(snapshot.player.weight).toBe(15);
  });

  it('falls back to Wanderer for unknown character ids', () => {
    const game = startGame({ character: 'does-not-exist' });
    expect(game.characterId).toBe('wanderer');
    expect(game.snapshot().character.name).toBe('Wanderer');
  });
});

describe('Circle map selection integration', () => {
  it('generates the selected circle and exposes its presentation data in snapshots', () => {
    const game = startGame({
      biome: 'circle-7-violence',
      width: 60,
      height: 60,
      world: { obstacleDensity: 0.15 },
    });
    expect(game.world.biome).toBe('circle-7-violence');
    expect(game.world.terrain).toContain(TerrainType.LAVA);
    const snapshot = game.snapshot();
    expect(snapshot.biome).toMatchObject({
      id: 'circle-7-violence',
      name: 'Violence (Phlegethon)',
      circle: 7,
    });
    expect(snapshot.world.biome).toBe('circle-7-violence');
    expect(snapshot.world.floorColor).toBeTruthy();
  });

  it('generates portals in Limbo for interaction', () => {
    const game = startGame({
      biome: 'circle-1-limbo',
      width: 60,
      height: 60,
      world: { obstacleDensity: 0.15 },
    });
    expect(game.world.biome).toBe('circle-1-limbo');
    expect(game.world.getPortals().length).toBeGreaterThan(1);
    expect(game.snapshot().biome.name).toBe('Limbo');
    expect(game.snapshot().biome.circle).toBe(1);
  });

  it('falls back to the deepest circle for unknown map ids', () => {
    const game = startGame({ biome: 'unknown-biome' });
    expect(game.world.biome).toBe('circle-9-treachery');
    expect(game.snapshot().biome.name).toBe('Treachery (Cocytus)');
    expect(game.snapshot().biome.circle).toBe(9);
  });
});

describe('Difficulty scaling integration', () => {
  it('scales spawned enemy HP and damage for veteran and nightmare', () => {
    const normal = startRunning({ difficulty: 'normal' });
    const veteran = startRunning({ difficulty: 'veteran' });
    const nightmare = startRunning({ difficulty: 'nightmare' });

    const normalEnemy = normal.spawner.spawnArchetype(normal, 'swarm', { id: 'normal-swarm' });
    const veteranEnemy = veteran.spawner.spawnArchetype(veteran, 'swarm', {
      id: 'veteran-swarm',
    });
    const nightmareEnemy = nightmare.spawner.spawnArchetype(nightmare, 'swarm', {
      id: 'nightmare-swarm',
    });

    expect(normalEnemy.maxHp).toBe(10);
    expect(veteranEnemy.maxHp).toBe(12);
    expect(nightmareEnemy.maxHp).toBe(14);
    expect(veteranEnemy.baseDamage).toBeCloseTo(normalEnemy.baseDamage * 1.1, 5);
    expect(nightmareEnemy.baseDamage).toBeCloseTo(normalEnemy.baseDamage * 1.25, 5);
    expect(veteran.snapshot().difficulty).toEqual({ id: 'veteran', name: 'Veteran' });
    expect(nightmare.snapshot().difficulty.name).toBe('Nightmare');
  });

  it('falls back to normal difficulty for unknown values', () => {
    const game = startRunning({ difficulty: 'impossible' });
    expect(game.difficultyId).toBe('normal');
    expect(game.snapshot().difficulty.name).toBe('Normal');
  });

  it('multiplies kill XP by difficulty', () => {
    const xpAfterKill = (difficulty) => {
      const game = startRunning({ difficulty });
      const enemy = game.spawner.spawnArchetype(game, 'swarm', { id: 'xp-swarm' });
      enemy.x = game.player.x + 1;
      enemy.y = game.player.y;
      enemy.hp = 1;
      game.resolveWeaponHit(
        { category: 'melee', name: 'Test', baseDamage: 999, glyph: { symbol: '/' } },
        enemy,
      );
      game.processCombatAndXP();
      return game.progression.xp;
    };
    expect(xpAfterKill('normal')).toBe(10);
    expect(xpAfterKill('veteran')).toBe(11);
    expect(xpAfterKill('nightmare')).toBe(13);
  });

  it('preserves selected character, circle map, and difficulty across restarts', () => {
    const game = startRunning({
      seed: 'restart-selection',
      character: 'medic',
      biome: 'circle-8-fraud',
      difficulty: 'veteran',
    });
    game.endRun();
    expect(game.gameOver).toBe(true);
    game.restartGame('restart-selection-2');
    expect(game.characterId).toBe('medic');
    expect(game.world.biome).toBe('circle-8-fraud');
    expect(game.difficultyId).toBe('veteran');
    expect(game.running).toBe(false);
    expect(game.weapons).toHaveLength(0);
  });
});
