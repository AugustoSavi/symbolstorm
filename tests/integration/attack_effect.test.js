/**
 * @vitest
 * Integration test: weapon attacks record projectile or blood animations on
 * the snapshot and expire after their configured duration.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine, CONTACT_ATTACK_COOLDOWN } from '../../src/application/game/Game.js';
import {
  PROJECTILE_EFFECT_DURATION,
  BLOOD_EFFECT_DURATION,
} from '../../src/application/effectAnimation.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { WEAPON_BASE_DEFS } from '../../src/domain/weapon/Weapon.js';

function makeGame(seed = 'attack-effect', category = null) {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({ seed, width: 80, height: 80, world: { obstacleDensity: 0.08 } });
  const def = category
    ? WEAPON_BASE_DEFS.find((candidate) => candidate.category === category)
    : WEAPON_BASE_DEFS[0];
  game.selectStartingWeapon(game.buildWeaponOptions([def])[0]);
  return game;
}

function step(game, dt) {
  for (const enemy of game.enemies) enemy.updatePosition = () => {};
  game.update(dt);
}

describe('attack effect integration', () => {
  it('records a projectile flying from the player to the target and a delayed blood splatter', () => {
    const game = makeGame('attack-effect', 'projectile');
    step(game, 1 / 60);
    expect(game.enemies.length).toBeGreaterThan(0);
    const target = game.findNearestEnemy();
    game.updateWeapons();
    const effects = game.snapshot().effects;
    const projectile = effects.find((effect) => effect.type === 'projectile');
    expect(projectile).toBeDefined();
    expect(projectile.x).toBe(game.player.x);
    expect(projectile.y).toBe(game.player.y);
    expect(projectile.targetX).toBe(target.x);
    expect(projectile.targetY).toBe(target.y);
    expect(projectile.t).toBe(game.time);
    expect(projectile.symbol).toBeTruthy();
    const blood = effects.find((effect) => effect.type === 'blood');
    expect(blood).toBeDefined();
    expect(blood.x).toBe(target.x);
    expect(blood.y).toBe(target.y);
    expect(blood.t).toBeCloseTo(game.time + PROJECTILE_EFFECT_DURATION, 6);
    expect(blood.duration).toBe(BLOOD_EFFECT_DURATION);
  });

  it('records a blood splatter directly on the target for non-projectile weapons', () => {
    const game = makeGame('attack-effect-melee', 'melee');
    step(game, 1 / 60);
    const target = game.findNearestEnemy();
    game.updateWeapons();
    const effects = game.snapshot().effects;
    expect(effects).toHaveLength(1);
    expect(effects[0].type).toBe('blood');
    expect(effects[0].x).toBe(target.x);
    expect(effects[0].y).toBe(target.y);
    expect(effects[0].t).toBe(game.time);
    expect(effects[0].duration).toBe(BLOOD_EFFECT_DURATION);
  });

  it('records a contact impact and logs the attack when an enemy contacts the player', () => {
    const game = makeGame('attack-effect');
    step(game, 1 / 60);
    expect(game.enemies.length).toBeGreaterThan(0);
    // Force contact: move an enemy onto the player.
    const enemy = game.enemies[0];
    enemy.x = game.player.x;
    enemy.y = game.player.y;
    game.resolveContactCombat();
    const snapshot = game.snapshot();
    expect(snapshot.effects).toHaveLength(1);
    expect(snapshot.effects[0].type).toBe('impact');
    expect(snapshot.effects[0].x).toBe(enemy.x);
    expect(snapshot.effects[0].y).toBe(enemy.y);
    // The contact attack is also logged with its damage and time.
    expect(game.contactAttacks).toHaveLength(1);
    expect(game.contactAttacks[0].enemyId).toBe(enemy.id);
    expect(game.contactAttacks[0].damage).toBeGreaterThan(0);
    expect(game.contactAttacks[0].t).toBe(game.time);
    // The enemy's spawn time and distance are tracked for the game over log.
    step(game, 1 / 60);
    expect(game.enemySpawnTimes.has(enemy.id)).toBe(true);
    expect(game.enemySpawnDistances.has(enemy.id)).toBe(true);
    expect(game.enemySpawnDistances.get(enemy.id)).toBeGreaterThanOrEqual(0);
  });

  it('limits contact attacks to one per CONTACT_ATTACK_COOLDOWN window', () => {
    const game = makeGame('attack-effect');
    step(game, 1 / 60);
    const enemy = game.enemies[0];
    enemy.x = game.player.x;
    enemy.y = game.player.y;
    game.resolveContactCombat();
    expect(game.snapshot().effects).toHaveLength(1);
    // Same simulation time: no additional contact attack.
    game.resolveContactCombat();
    expect(game.snapshot().effects).toHaveLength(1);
    // Advance past the cooldown: the contact attack applies again.
    game.time += CONTACT_ATTACK_COOLDOWN;
    game.resolveContactCombat();
    expect(game.snapshot().effects).toHaveLength(2);
  });

  it('prunes blood effects that have expired', () => {
    const game = makeGame('attack-effect-melee', 'melee');
    step(game, 1 / 60);
    game.updateWeapons();
    expect(game.snapshot().effects).toHaveLength(1);
    // Advance simulation time past the blood effect duration (0.3s) without
    // letting the weapon fire again (cooldown is 0.4s for melee Blade).
    // Disable enemies so no further hits happen while time advances.
    game.enemies = [];
    step(game, 0.4);
    expect(game.snapshot().effects).toHaveLength(0);
  });
});
