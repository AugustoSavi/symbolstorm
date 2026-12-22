/**
 * Integration test: MusicManager lifecycle with GameEngine run.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { MAX_ENEMIES } from '../../src/application/game/EnemySpawner.js';
import { MusicManager } from '../../src/presentation/audio/MusicManager.js';

function makeGame(seed = 'music-integration') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({
    seed,
    width: 80,
    height: 80,
    world: { obstacleDensity: 0.08 },
  });
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  game.updateSpawning = () => {};
  return game;
}

describe('MusicManager integration with GameEngine', () => {
  let game;
  let musicManager;

  beforeEach(() => {
    game = makeGame();
    musicManager = new MusicManager({
      createAudioContext: () => null,
      enabled: false,
      biomeId: game.biomeId,
    });
  });

  afterEach(() => {
    if (musicManager) musicManager.stop();
  });

  it('initializes with biome config and can update with snapshot', () => {
    const snapshot = game.snapshot();
    expect(musicManager.config).toBeDefined();
    expect(musicManager.config.baseLayers).toBeDefined();
    expect(() => musicManager.update(snapshot)).not.toThrow();
  });

  it('updates with snapshot time and enemy count without throwing', () => {
    game.time = 300;
    game.updateRunTimeline();
    const snapshot = game.snapshot();
    expect(() =>
      musicManager.update({
        elapsedSeconds: snapshot.time,
        runDurationSeconds: snapshot.runDurationSeconds,
        aliveEnemies: snapshot.enemies.length,
        maxEnemies: MAX_ENEMIES,
      }),
    ).not.toThrow();
  });

  it('stops cleanly when run ends', () => {
    musicManager.stop();
    expect(musicManager.context).toBeNull();
    expect(musicManager.oscillators).toHaveLength(0);
  });
});
