/**
 * @vitest
 * Integration test for the full game flow: movement, enemy spawning, combat, and rendering.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine, FIXED_TIMESTEP_SECONDS } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

describe('Game Integration Flow', () => {
  // Helper to create a game and select a starting weapon
  function createGameWithWeapon() {
    const random = new RandomProviderImpl('test-seed-42');
    const game = new GameEngine({ random });
    game.startRun({ seed: 'test' });
    const options = game.generateStartingWeaponOptions();
    const chosen = options[0];
    game.selectStartingWeapon(chosen);
    return { game, random, chosen };
  }

  describe('Game Initialization', () => {
    it('should start a new game with player (no weapon until selected)', () => {
      const random = new RandomProviderImpl('test-seed-42');
      const game = new GameEngine({ random });
      game.startRun({ seed: 'test' });

      expect(game.player).not.toBeNull();
      expect(game.player.glyph.symbol).toBe('@');
      expect(game.weapons.length).toBe(0);
      expect(game.running).toBe(false);
    });

    it('should generate 3 starting weapon options', () => {
      const random = new RandomProviderImpl('test-seed-42');
      const game = new GameEngine({ random });
      game.startRun({ seed: 'test' });

      const options = game.generateStartingWeaponOptions();
      expect(options.length).toBe(3);
      for (const opt of options) {
        expect(opt.displayName).toBeDefined();
        expect(opt.displaySymbol).toBeDefined();
        expect(opt.baseDamage).toBeGreaterThan(0);
        expect(opt.cooldown).toBeGreaterThan(0);
        expect(opt.glyph).toBeDefined();
      }
    });

    it('should generate a large world (>= 256 tiles wide)', () => {
      const { game } = createGameWithWeapon();
      expect(game.world.width).toBeGreaterThanOrEqual(256);
      expect(game.world.height).toBeGreaterThanOrEqual(256);
    });
  });

  describe('Weapon Selection', () => {
    it('should select starting weapon and start running', () => {
      const random = new RandomProviderImpl('test-seed-42');
      const game = new GameEngine({ random });
      game.startRun({ seed: 'test' });

      const options = game.generateStartingWeaponOptions();
      game.selectStartingWeapon(options[0]);

      expect(game.weapons.length).toBe(1);
      expect(game.running).toBe(true);
      expect(game.weapons[0].name).toBe(options[0].name);
    });
  });

  describe('Movement and Spawning', () => {
    it('should move player and spawn enemies over multiple updates', () => {
      const { game } = createGameWithWeapon();
      const worldW = game.world.width;
      const worldH = game.world.height;

      // Run multiple updates to allow enemy spawning (spawner adds up to 5 over time)
      for (let i = 0; i < 20; i++) {
        game.input = { x: 1, y: 0 };
        game.update(FIXED_TIMESTEP_SECONDS);
      }

      // Verify player moved
      expect(game.player.x).toBeGreaterThan(0);
      expect(game.player.x).toBeLessThan(worldW);

      // Verify enemies were spawned (should be at least 5 after 20 updates)
      expect(game.enemies.length).toBeGreaterThanOrEqual(5);

      // Verify enemies have valid positions within world bounds
      for (const enemy of game.enemies) {
        expect(enemy.x).toBeGreaterThanOrEqual(0);
        expect(enemy.x).toBeLessThan(worldW);
        expect(enemy.y).toBeGreaterThanOrEqual(0);
        expect(enemy.y).toBeLessThan(worldH);
      }
    });
  });

  describe('Combat and Rendering', () => {
    it('should render player and enemies with proper coordinates', () => {
      const { game } = createGameWithWeapon();
      const worldW = game.world.width;
      const worldH = game.world.height;

      game.input = { x: 30, y: 30 };
      game.update(FIXED_TIMESTEP_SECONDS);

      const snapshot = game.snapshot();
      expect(snapshot.player).not.toBeNull();
      expect(snapshot.player.x).toBeGreaterThanOrEqual(0);
      expect(snapshot.player.y).toBeGreaterThanOrEqual(0);

      expect(snapshot.enemies).not.toBeNull();
      expect(snapshot.enemies.length).toBeGreaterThan(0);

      for (const enemy of snapshot.enemies) {
        expect(enemy.x).toBeGreaterThanOrEqual(0);
        expect(enemy.y).toBeGreaterThanOrEqual(0);
        expect(enemy.x).toBeLessThan(worldW);
        expect(enemy.y).toBeLessThan(worldH);
      }
    });

    it('snapshot includes weapon name', () => {
      const { game } = createGameWithWeapon();
      const snapshot = game.snapshot();
      expect(snapshot.player.weaponName).toBeDefined();
      expect(snapshot.player.weaponName).not.toBe('none');
    });
  });

  describe('Game Over and Restart', () => {
    it('should set gameOver when player dies', () => {
      const { game } = createGameWithWeapon();

      // Kill the player directly
      game.player.takeDamage(game.player.hp + 100);

      // Run one update to trigger the game over check
      game.update(FIXED_TIMESTEP_SECONDS);

      expect(game.gameOver).toBe(true);
      expect(game.running).toBe(false);
    });

    it('should restart with a fresh world and reset state', () => {
      const { game } = createGameWithWeapon();
      const originalWorldSeed = game.world.seed;

      // Kill the player and trigger game over
      game.player.takeDamage(game.player.hp + 100);
      game.update(FIXED_TIMESTEP_SECONDS);
      expect(game.gameOver).toBe(true);

      // Restart
      game.restartGame();

      // World should be regenerated (new seed), state reset
      expect(game.gameOver).toBe(false);
      expect(game.running).toBe(false);
      expect(game.weapons.length).toBe(0);
      expect(game.enemies.length).toBe(0);
      expect(game.kills).toBe(0);
      expect(game.world.seed).not.toBe(originalWorldSeed);
    });
  });

  describe('XP Progression', () => {
    it('should award XP when enemies are defeated via combat events', () => {
      const { game } = createGameWithWeapon();
      const initialXp = game.progression.xp;

      // Simulate killing enemies by pushing defeat event then processing
      game.events.push({
        type: 'CharacterDefeated',
        payload: { attackerId: 'player-1', targetId: 'enemy-x', archetype: 'swarm' },
      });
      game.processCombatAndXP();

      expect(game.progression.xp).toBeGreaterThan(initialXp);
    });

    it('should level up when enough XP is accumulated', () => {
      const { game } = createGameWithWeapon();
      const initialLevel = game.progression.level;

      // Award enough XP to trigger at least one level up
      game.progression.addXp(200);

      expect(game.progression.level).toBeGreaterThan(initialLevel);
      expect(game.progression.pendingLevelUps).toBeGreaterThan(0);
    });
  });

  describe('Weapon Fire', () => {
    it('should fire weapon and return attack intent', () => {
      const { game, chosen } = createGameWithWeapon();

      const weapon = game.weapons[0];
      const intent = weapon.tryAttack(0);

      expect(intent).not.toBeNull();
      expect(intent.kind).toBe(chosen.category);
      expect(intent.weaponId).toBe(weapon.id);
      expect(intent.baseDamage).toBe(chosen.baseDamage);
    });

    it('should not fire weapon on cooldown', () => {
      const { game, chosen } = createGameWithWeapon();

      const weapon = game.weapons[0];

      weapon.tryAttack(0);

      const intent = weapon.tryAttack(0.1);
      expect(intent).toBeNull();

      const intent2 = weapon.tryAttack(chosen.cooldown + 0.1);
      expect(intent2).not.toBeNull();
    });
  });
});

