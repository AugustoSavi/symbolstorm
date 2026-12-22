/**
 * @vitest
 * Integration test: the snapshot exposes equipped weapon damage, cooldown,
 * and remaining cooldown for the HUD.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

function makeGame(seed = 'hud-stats') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({ seed, width: 80, height: 80, world: { obstacleDensity: 0.08 } });
  return game;
}

describe('HUD weapon stats', () => {
  it('exposes damage and cooldown for every equipped weapon', () => {
    const game = makeGame();
    game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
    game.selectBonusWeapon(game.getBonusWeaponOptions()[0]);
    const snapshot = game.snapshot();
    expect(snapshot.weapons).toHaveLength(2);
    for (const weapon of snapshot.weapons) {
      expect(weapon.name).toBeTruthy();
      expect(weapon.damage).toBeGreaterThanOrEqual(0);
      expect(weapon.cooldown).toBeGreaterThan(0);
      expect(weapon.remainingCooldown).toBeGreaterThanOrEqual(0);
      expect(weapon.remainingCooldown).toBeLessThanOrEqual(weapon.cooldown);
    }
    expect(snapshot.weapons[1].id).toMatch(/-bonus$/);
  });

  it('reflects current remaining cooldown after a weapon attacks', () => {
    const game = makeGame();
    game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
    const weapon = game.weapons[0];
    weapon.lastAttackTime = 0;
    game.time = weapon.cooldown / 2;
    const snapshot = game.snapshot();
    expect(snapshot.weapons[0].remainingCooldown).toBeCloseTo(weapon.cooldown / 2, 5);
    game.time = weapon.cooldown;
    expect(game.snapshot().weapons[0].remainingCooldown).toBe(0);
  });
});
