/**
 * @vitest
 * Integration test: every 5th level grants a bonus weapon selection.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

function makeGame(seed = 'bonus-weapon') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({ seed, width: 80, height: 80, world: { obstacleDensity: 0.08 } });
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  return game;
}

describe('bonus weapon selection', () => {
  it('flags a pending bonus selection at every 5th level', () => {
    const game = makeGame();
    expect(game.pendingBonusWeaponSelection).toBe(false);
    game.progression.level = 4;
    game.checkBonusWeaponSelection();
    expect(game.pendingBonusWeaponSelection).toBe(false);
    game.progression.level = 5;
    game.checkBonusWeaponSelection();
    expect(game.pendingBonusWeaponSelection).toBe(true);
  });

  it('getBonusWeaponOptions excludes already owned weapons', () => {
    const game = makeGame();
    const startOpts = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(startOpts[0]);
    const bonusOpts = game.getBonusWeaponOptions();
    expect(bonusOpts.length).toBeGreaterThan(0);
    for (const opt of bonusOpts) {
      expect(game.weapons.some((w) => w.id === `${opt.id}-1`)).toBe(false);
    }
  });

  it('selectBonusWeapon adds a new weapon without starting the run', () => {
    const game = makeGame();
    const startOpts = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(startOpts[0]);
    const bonusOpts = game.getBonusWeaponOptions();
    const chosen = bonusOpts[0];
    const weapon = game.selectBonusWeapon(chosen);
    expect(weapon.id).toBe(`${chosen.id}-bonus`);
    expect(game.weapons).toHaveLength(2);
    expect(game.running).toBe(true);
    // The bonus selection modal is a one-time prompt.
    expect(game.pendingBonusWeaponSelection).toBe(false);
    // Re-checking during the same level must not re-open the prompt.
    game.checkBonusWeaponSelection();
    expect(game.pendingBonusWeaponSelection).toBe(false);
    // The next multiple of 5 grants a new bonus selection.
    game.progression.level = 10;
    game.checkBonusWeaponSelection();
    expect(game.pendingBonusWeaponSelection).toBe(true);
  });

  it('selectBonusWeapon rejects already owned weapons', () => {
    const game = makeGame();
    const startOpts = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(startOpts[0]);
    const owned = game.weapons[0];
    expect(() => game.selectBonusWeapon({ id: owned.id.split('-')[0], name: 'x' })).toThrow(
      /already owned/,
    );
  });
});
