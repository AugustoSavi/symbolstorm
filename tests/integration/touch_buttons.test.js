/**
 * @vitest
 * Integration tests for the mobile touch action buttons state management:
 * cooldown counters, energy requirements, and interactable-target detection.
 */
import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { TerrainType } from '../../src/domain/world/World.js';

function makeGame(seed = 'touch-buttons') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({ seed, width: 80, height: 80, world: { obstacleDensity: 0.08 } });
  return game;
}

describe('Game.hasInteractableTarget()', () => {
  it('returns false when there are no interactable targets nearby', () => {
    const game = makeGame();
    // Clear any terrain targets and pickups around the player.
    game.pickups = [];
    const px = Math.floor(game.player.x);
    const py = Math.floor(game.player.y);
    for (let y = py - 5; y <= py + 5; y++) {
      for (let x = px - 5; x <= px + 5; x++) {
        const tile = game.world.getTerrain(x, y);
        if (tile === TerrainType.PORTAL || tile === TerrainType.CRYSTAL) {
          game.world.setTerrain(x, y, TerrainType.FLOOR);
        }
      }
    }
    expect(game.hasInteractableTarget()).toBe(false);
  });

  it('returns true when a portal is within the interact radius', () => {
    const game = makeGame();
    game.pickups = [];
    const px = Math.floor(game.player.x);
    const py = Math.floor(game.player.y);
    game.world.setTerrain(px, py, TerrainType.PORTAL);
    expect(game.hasInteractableTarget()).toBe(true);
    game.world.setTerrain(px, py, TerrainType.FLOOR);
  });

  it('returns true when a crystal is within the interact radius', () => {
    const game = makeGame();
    game.pickups = [];
    const px = Math.floor(game.player.x);
    const py = Math.floor(game.player.y);
    game.world.setTerrain(px, py, TerrainType.CRYSTAL);
    expect(game.hasInteractableTarget()).toBe(true);
    game.world.setTerrain(px, py, TerrainType.FLOOR);
  });

  it('returns true when a pickup is within the interact radius', () => {
    const game = makeGame();
    game.pickups = [{ id: 'test', x: game.player.x, y: game.player.y }];
    expect(game.hasInteractableTarget()).toBe(true);
  });

  it('respects a custom radius', () => {
    const game = makeGame();
    game.pickups = [];
    const px = Math.floor(game.player.x);
    const py = Math.floor(game.player.y);
    game.world.setTerrain(px + 2, py, TerrainType.CRYSTAL);
    // Radius 1 excludes the crystal two tiles away.
    expect(game.hasInteractableTarget(1)).toBe(false);
    // Radius 5 includes it.
    expect(game.hasInteractableTarget(5)).toBe(true);
    game.world.setTerrain(px + 2, py, TerrainType.FLOOR);
  });

  it('returns false when the player is not alive', () => {
    const game = makeGame();
    const originalIsAlive = game.player.isAlive;
    game.player.isAlive = () => false;
    expect(game.hasInteractableTarget()).toBe(false);
    game.player.isAlive = originalIsAlive;
  });
});

describe('Touch ability cooldowns driving button state', () => {
  it('dash puts the ability on cooldown and snapshot exposes the remaining time', () => {
    const game = makeGame();
    game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
    expect(game.dash()).toBe(true);
    const snapshot = game.snapshot();
    expect(snapshot.dashCooldown).toBeGreaterThan(0);
    expect(snapshot.dashCooldown).toBeLessThanOrEqual(3);
  });

  it('special spends energy and snapshot exposes the remaining cooldown', () => {
    const game = makeGame();
    game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
    const energyBefore = game.energy;
    expect(game.useSpecialAbility()).toBe(true);
    expect(game.energy).toBe(energyBefore - 20);
    const snapshot = game.snapshot();
    expect(snapshot.specialCooldown).toBeGreaterThan(0);
    expect(snapshot.specialCooldown).toBeLessThanOrEqual(8);
  });

  it('special is refused while on cooldown and when energy is insufficient', () => {
    const game = makeGame();
    game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
    expect(game.useSpecialAbility()).toBe(true);
    // Immediately firing again is blocked by the cooldown.
    expect(game.useSpecialAbility()).toBe(false);
    // Drain energy: the ability stays blocked even after the cooldown.
    game.energy = 0;
    game.specialReadyAt = 0;
    expect(game.useSpecialAbility()).toBe(false);
  });
});
