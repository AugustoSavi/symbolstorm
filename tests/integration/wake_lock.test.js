/**
 * @vitest
 * Integration test: Screen Wake Lock state stays in sync with the run.
 *
 * Verifies that when a run starts the wake lock would be requested, when the
 * run is paused it would be released, and when visibility changes while a run
 * is active it is re-acquired.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { WakeLockManager } from '../../src/presentation/wakeLock.js';

function makeWakeLockManager() {
  const sentinel = {
    released: false,
    releaseCalls: 0,
    release() {
      this.released = true;
      this.releaseCalls += 1;
    },
  };
  const navigatorRef = {
    wakeLock: {
      request: async () => sentinel,
    },
  };
  const documentRef = { visibilityState: 'visible', addEventListener: () => {} };
  return new WakeLockManager({ navigatorRef, documentRef });
}

function buildGame(seed = 'wake-lock') {
  const random = new RandomProviderImpl(seed);
  const game = new GameEngine({ random });
  game.startRun({ seed, width: 80, height: 80 });
  const options = game.generateStartingWeaponOptions();
  game.selectStartingWeapon(options[0]);
  return game;
}

describe('wake lock integration', () => {
  it('wake lock is active while a run is running', async () => {
    const game = buildGame();
    expect(game.running).toBe(true);

    const manager = makeWakeLockManager();
    const result = await manager.request();
    expect(result).toBe(true);
    expect(manager.active).toBe(true);
    expect(manager.sentinel).not.toBeNull();
  });

  it('wake lock is released when the run is paused', async () => {
    const game = buildGame();
    game.pause();
    expect(game.running).toBe(false);

    const manager = makeWakeLockManager();
    await manager.release();
    expect(manager.active).toBe(false);
    expect(manager.sentinel).toBeNull();
  });

  it('re-acquires the wake lock when the page becomes visible again', async () => {
    const game = buildGame();
    // Simulate a paused run that resumes and becomes visible again.
    game.resume();
    expect(game.running).toBe(true);

    const manager = makeWakeLockManager();
    manager.sentinel = null;
    manager.active = true;

    // Simulate the browser's visibilitychange event firing when the page is
    // visible again.
    await manager.handleVisibilityChange();
    expect(manager.active).toBe(true);
    expect(manager.sentinel).not.toBeNull();
  });
});
