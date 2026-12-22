/**
 * @vitest
 * Integration test for the game restart flow after death.
 *
 * Guards against regressions where restarting after game over causes lag
 * due to the game loop starting before a weapon is selected, causing
 * unnecessary simulation updates while the weapon selection modal is visible.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine, FIXED_TIMESTEP_SECONDS } from '../src/application/game/Game.js';
import { RandomProviderImpl } from '../src/infrastructure/random/RandomProvider.js';

describe('Restart flow after game over', () => {
  it('should reset all game state on restart without running simulation', () => {
    const random = new RandomProviderImpl('restart-test');
    const game = new GameEngine({ random });
    game.startRun({ seed: 'restart-test' });

    const options = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(options[0]);

    // Kill the player and trigger game over
    game.player.takeDamage(game.player.hp + 100);
    game.update(FIXED_TIMESTEP_SECONDS);

    expect(game.gameOver).toBe(true);
    expect(game.running).toBe(false);

    // Restart - should not be running yet (waiting for weapon selection)
    game.restartGame();

    expect(game.gameOver).toBe(false);
    expect(game.running).toBe(false);
    expect(game.weapons.length).toBe(0);
    expect(game.enemies.length).toBe(0);
    expect(game.kills).toBe(0);
    expect(game.world.seed).not.toBe('restart-test'); // New world generated
  });

  it('should start running only after selecting a starting weapon', () => {
    const random = new RandomProviderImpl('restart-weapon');
    const game = new GameEngine({ random });
    game.startRun({ seed: 'restart-weapon' });

    const options = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(options[0]);

    // Kill player and restart
    game.player.takeDamage(game.player.hp + 100);
    game.update(FIXED_TIMESTEP_SECONDS);
    game.restartGame();

    // After restart, game is NOT running until weapon is selected
    expect(game.running).toBe(false);
    expect(game.weapons.length).toBe(0);

    // Selecting a weapon starts the simulation
    const newOptions = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(newOptions[0]);

    expect(game.running).toBe(true);
    expect(game.weapons.length).toBe(1);
  });
});
