/**
 * @vitest
 * Integration test: per-level music selection driven by run time and enemy presence.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { MAX_ENEMIES } from '../../src/application/game/EnemySpawner.js';
import {
  LevelMusicService,
  computeMusicIntensity,
  selectLevelTrack,
  DEFAULT_RUN_DURATION_SECONDS,
  MAX_ENEMIES_DEFAULT,
} from '../../src/presentation/music/levelMusic.js';

function makeGame(seed = 'level-music-integration') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({
    seed,
    width: 80,
    height: 80,
    world: { obstacleDensity: 0.08 },
  });
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  // Disable automatic spawning to control enemies deterministically.
  game.updateSpawning = () => {};
  return game;
}

function makeFakeMusicService(game) {
  let loadedSources = new Map();
  let currentSource = null;

  const mockSource = {
    play: vi.fn(),
    stop: vi.fn(),
    setVolume: vi.fn(),
    setIntensity: vi.fn(),
  };

  const loader = vi.fn().mockImplementation(async (track) => {
    if (loadedSources.has(track.id)) return loadedSources.get(track.id);
    const source = { ...mockSource, _trackId: track.id };
    loadedSources.set(track.id, source);
    return source;
  });

  const music = new LevelMusicService({
    loadTrack: loader,
    level: game.biomeId,
    volume: 0.5,
  });

  return { music, loader, loadedSources, mockSource };
}

describe('LevelMusicService integration with GameEngine snapshot', () => {
  let game;
  let musicService;

  beforeEach(async () => {
    game = makeGame();
    const serviceInfo = makeFakeMusicService(game);
    musicService = serviceInfo.music;
    await musicService.start();
  });

  it('starts at calm tier (index 0) when the run begins at time 0', async () => {
    const snapshot = game.snapshot();
    const selection = await musicService.update({
      elapsedSeconds: snapshot.time,
      runDurationSeconds: snapshot.runDurationSeconds,
      aliveEnemies: snapshot.enemies.length,
      maxEnemies: MAX_ENEMIES,
    });
    expect(selection.index).toBe(0);
    expect(selection.track.intensity).toBe(0);
  });

  it('advances to rising tier as run time passes mid-run', async () => {
    // Advance simulation time to ~70% of run duration.
    game.time = DEFAULT_RUN_DURATION_SECONDS * 0.7;
    game.updateRunTimeline();
    const snapshot = game.snapshot();

    const selection = await musicService.update({
      elapsedSeconds: snapshot.time,
      runDurationSeconds: snapshot.runDurationSeconds,
      aliveEnemies: snapshot.enemies.length,
      maxEnemies: MAX_ENEMIES,
    });
    // Time tension alone should cross 0.5 threshold (0.7 * 0.7 = 0.49 ≈ 0.5).
    // With runDuration = 1200, elapsed = 840 -> timeTension = 0.7 -> musicIntensity = 0.7 * 0.7 = 0.49.
    // Slightly higher elapsed to guarantee crossing.
    game.time = DEFAULT_RUN_DURATION_SECONDS * 0.75;
    game.updateRunTimeline();
    const snapshot2 = game.snapshot();
    const selection2 = await musicService.update({
      elapsedSeconds: snapshot2.time,
      runDurationSeconds: snapshot2.runDurationSeconds,
      aliveEnemies: snapshot2.enemies.length,
      maxEnemies: MAX_ENEMIES,
    });
    expect(selection2.index).toBeGreaterThanOrEqual(1);
    expect(selection2.track.intensity).toBe(0.5);
  });

  it('escalates to tense tier when both time and enemies are high', async () => {
    // Push time near end + many alive enemies.
    game.time = DEFAULT_RUN_DURATION_SECONDS * 1.0; // full run time
    game.updateRunTimeline();
    // Spawn enough enemies to reach max ratio
    for (let i = 0; i < MAX_ENEMIES; i++) {
      game.spawner.spawnArchetype(game, 'swarm', { id: `swarm-${i}` });
    }
    game.updateRunTimeline();
    const snapshot = game.snapshot();

    const selection = await musicService.update({
      elapsedSeconds: snapshot.time,
      runDurationSeconds: snapshot.runDurationSeconds,
      aliveEnemies: snapshot.enemies.length,
      maxEnemies: MAX_ENEMIES,
    });
    expect(selection.index).toBe(2);
    expect(selection.track.intensity).toBe(1);
  });

  it('different levels (biomes) have their own track sets', async () => {
    // Start a new run in circle-1-limbo.
    const game1 = makeGame('circle-1-test');
    game1.biomeId = 'circle-1-limbo';
    const service1Info = makeFakeMusicService(game1);
    const music1 = service1Info.music;
    await music1.start();
    expect(music1.levelId).toBe('circle-1-limbo');

    // Advance time to tense tier with full enemies.
    game1.time = DEFAULT_RUN_DURATION_SECONDS * 1.5;
    game1.updateRunTimeline();
    for (let i = 0; i < MAX_ENEMIES; i++) {
      game1.spawner.spawnArchetype(game1, 'swarm', { id: `swarm-${i}` });
    }
    game1.updateRunTimeline();
    const snap1 = game1.snapshot();
    const sel1 = await music1.update({
      elapsedSeconds: snap1.time,
      runDurationSeconds: snap1.runDurationSeconds,
      aliveEnemies: snap1.enemies.length,
      maxEnemies: MAX_ENEMIES,
    });
    expect(sel1.index).toBe(2);
    expect(sel1.track.id).toContain('circle-1-limbo');

    // Start another run in circle-9-treachery.
    const game9 = makeGame('circle-9-test');
    game9.biomeId = 'circle-9-treachery';
    const service9Info = makeFakeMusicService(game9);
    const music9 = service9Info.music;
    await music9.start();
    expect(music9.levelId).toBe('circle-9-treachery');

    // Same time progression should also reach tense tier but with different track IDs.
    game9.time = DEFAULT_RUN_DURATION_SECONDS * 1.5;
    game9.updateRunTimeline();
    for (let i = 0; i < MAX_ENEMIES; i++) {
      game9.spawner.spawnArchetype(game9, 'swarm', { id: `swarm-${i}` });
    }
    game9.updateRunTimeline();
    const snap9 = game9.snapshot();
    const sel9 = await music9.update({
      elapsedSeconds: snap9.time,
      runDurationSeconds: snap9.runDurationSeconds,
      aliveEnemies: snap9.enemies.length,
      maxEnemies: MAX_ENEMIES,
    });
    expect(sel9.index).toBe(2);
    expect(sel9.track.id).toContain('circle-9-treachery');
    expect(sel1.track.id).not.toBe(sel9.track.id);
  });

  it('music never de-escalates within a run even if enemies die', async () => {
    // Reach tense tier with both full time and full enemies.
    game.time = DEFAULT_RUN_DURATION_SECONDS * 1.0;
    game.updateRunTimeline();
    for (let i = 0; i < MAX_ENEMIES; i++) {
      game.spawner.spawnArchetype(game, 'swarm', { id: `swarm-${i}` });
    }
    game.updateRunTimeline();
    let snapshot = game.snapshot();
    await musicService.update({
      elapsedSeconds: snapshot.time,
      runDurationSeconds: snapshot.runDurationSeconds,
      aliveEnemies: snapshot.enemies.length,
      maxEnemies: MAX_ENEMIES,
    });
    expect(musicService.currentIndex).toBe(2);

    // Kill all enemies.
    game.enemies = [];
    snapshot = game.snapshot();
    const selection = await musicService.update({
      elapsedSeconds: snapshot.time,
      runDurationSeconds: snapshot.runDurationSeconds,
      aliveEnemies: snapshot.enemies.length,
      maxEnemies: MAX_ENEMIES,
    });
    // Index should remain at 2 (monotonic escalation).
    expect(selection.index).toBe(2);
  });

  it('stop() halts playback and resets for a new run', async () => {
    await musicService.update({ elapsedSeconds: 1000 });
    musicService.stop();
    expect(musicService.currentSource).toBeNull();
    expect(musicService.currentIndex).toBe(0);

    // New run: start again -> calm tier.
    await musicService.start();
    const selection = await musicService.update({ elapsedSeconds: 0 });
    expect(selection.index).toBe(0);
  });
});

describe('computeMusicIntensity exact weights with GameEngine snapshot', () => {
  it('matches the formula with default run duration and max enemies', () => {
    const runDuration = DEFAULT_RUN_DURATION_SECONDS;
    const maxEnemies = MAX_ENEMIES_DEFAULT;
    // At 600s (half run) with 100 enemies (half cap):
    const intensity = computeMusicIntensity({
      elapsedSeconds: runDuration / 2,
      runDurationSeconds: runDuration,
      aliveEnemies: maxEnemies / 2,
      maxEnemies,
    });
    // timeTension = 0.5, enemyTension = 0.5
    // intensity = 0.5*0.7 + 0.5*0.3 = 0.35 + 0.15 = 0.5
    expect(intensity).toBeCloseTo(0.5, 2);
  });

  it('at 80% time and 80% enemies -> intensity ~0.8', () => {
    const runDuration = DEFAULT_RUN_DURATION_SECONDS;
    const maxEnemies = MAX_ENEMIES_DEFAULT;
    const intensity = computeMusicIntensity({
      elapsedSeconds: runDuration * 0.8,
      runDurationSeconds: runDuration,
      aliveEnemies: maxEnemies * 0.8,
      maxEnemies,
    });
    // 0.8*0.7 + 0.8*0.3 = 0.56 + 0.24 = 0.8
    expect(intensity).toBeCloseTo(0.8, 2);
  });
});

describe('selectLevelTrack returns correct tier for given snapshot state', () => {
  it('circle-9 at time 0 -> calm', () => {
    const sel = selectLevelTrack('circle-9-treachery', { elapsedSeconds: 0 });
    expect(sel.track.intensity).toBe(0);
  });

  it('circle-5 at mid time + many enemies -> rising', () => {
    const sel = selectLevelTrack(5, {
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 0.75,
      aliveEnemies: 100,
      maxEnemies: 200,
    });
    // time 0.75 * 0.7 = 0.525, enemies 0.5 * 0.3 = 0.15 -> 0.675 -> rising (0.5)
    expect(sel.track.intensity).toBe(0.5);
  });

  it('circle-1 at end time + enemies -> tense', () => {
    const sel = selectLevelTrack(1, {
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 1.2,
      aliveEnemies: MAX_ENEMIES_DEFAULT,
      maxEnemies: MAX_ENEMIES_DEFAULT,
    });
    expect(sel.track.intensity).toBe(1);
  });
});
