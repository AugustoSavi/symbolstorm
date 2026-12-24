/**
 * @vitest
 * Integration tests: enemy archetype behaviors (shooter, runner, corruptor,
 * elite/boss telegraphs) and obstacle-aware movement.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { TerrainType } from '../../src/domain/world/World.js';

function makeGame(seed = 'enemy-behaviors') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({
    seed,
    width: 80,
    height: 80,
    world: { obstacleDensity: 0.04 },
  });
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  game.updateSpawning = () => {};
  game.enemies = [];
  const cx = Math.floor(game.player.x);
  const cy = Math.floor(game.player.y);
  game.player.x = cx;
  game.player.y = cy;
  for (let y = cy - 10; y <= cy + 10; y++) {
    for (let x = cx - 10; x <= cx + 10; x++) {
      if (x >= 0 && y >= 0 && x < game.world.width && y < game.world.height) {
        game.world.setTerrain(x, y, TerrainType.FLOOR);
      }
    }
  }
  return game;
}

function spawnEnemyAt(game, id, archetype, dx, dy) {
  const enemy = game.spawner.spawnArchetype(game, archetype, { id });
  enemy.x = game.player.x + dx;
  enemy.y = game.player.y + dy;
  return enemy;
}

describe('Shooter enemy', () => {
  it('fires a projectile at the player in range on its schedule and logs damage', () => {
    const game = makeGame('shooter');
    const shooter = spawnEnemyAt(game, 'shooter-a', 'shooter', 5, 0);
    shooter.nextShotAt = 1;
    game.time = 2;
    const hpBefore = game.player.hp;

    game.updateEnemyAbilities(shooter);
    expect(game.player.hp).toBeLessThan(hpBefore);
    expect(game.contactAttacks).toHaveLength(1);
    expect(game.contactAttacks[0].enemyId).toBe('shooter-a');
    expect(game.contactAttacks[0].damage).toBe(hpBefore - game.player.hp);
    expect(shooter.nextShotAt).toBe(4.5);
    expect(game.attackEffects.some((effect) => effect.type === 'projectile')).toBe(true);
    expect(game.attackEffects.some((effect) => effect.type === 'blood')).toBe(true);
  });

  it('does not fire while outside its shooting range', () => {
    const game = makeGame('shooter-range');
    const shooter = spawnEnemyAt(game, 'shooter-far', 'shooter', 15, 0);
    shooter.nextShotAt = 1;
    game.time = 2;
    const hpBefore = game.player.hp;
    game.updateEnemyAbilities(shooter);
    expect(game.player.hp).toBe(hpBefore);
    expect(shooter.nextShotAt).toBe(1);
    expect(game.attackEffects.some((effect) => effect.type === 'projectile')).toBe(false);
  });
});

describe('Runner enemy', () => {
  it('charges periodically, temporarily doubling its speed', () => {
    const game = makeGame('runner');
    const runner = spawnEnemyAt(game, 'runner-a', 'runner', 5, 0);
    runner.nextChargeAt = 1;
    game.time = 2;
    const baseSpeed = runner.getDerivedStats().speed;
    game.updateEnemyAbilities(runner);
    expect(runner.chargeUntil).toBeCloseTo(2.4, 5);
    expect(runner.nextChargeAt).toBe(5);
    game.updateEnemyBuffs(runner);
    expect(runner.speedMultiplier).toBeCloseTo(2, 5);
    expect(runner.getDerivedStats().speed).toBeCloseTo(baseSpeed * 2, 5);
    // Cannot chain a charge while one is active.
    runner.nextChargeAt = 2.1;
    game.time = 2.1;
    game.updateEnemyAbilities(runner);
    expect(runner.nextChargeAt).toBe(2.1);
  });
});

describe('Corruptor enemy', () => {
  it('corrupts nearby allies and slows the player when close', () => {
    const game = makeGame('corruptor');
    const corruptor = spawnEnemyAt(game, 'corruptor-a', 'corruptor', 3, 0);
    const ally = spawnEnemyAt(game, 'ally-a', 'swarm', 5, 0);
    corruptor.nextCorruptAt = 1;
    game.time = 5;

    game.updateEnemyAbilities(corruptor);
    expect(corruptor.nextCorruptAt).toBe(9);
    expect(ally.corruptedUntil).toBeCloseTo(9, 5);
    expect(game.playerSlowedUntil).toBeCloseTo(7, 5);
    expect(game.attackEffects.some((effect) => effect.color === '#9c27b0')).toBe(true);
    expect(game.snapshot().enemies.find((enemy) => enemy.id === 'ally-a').corrupted).toBe(true);
    game.updateEnemyBuffs(ally);
    expect(ally.speedMultiplier).toBeCloseTo(1.25, 5);
    expect(ally.damageMultiplier).toBeCloseTo(1.25, 5);
  });

  it('does not slow a distant player', () => {
    const game = makeGame('corruptor-far');
    const corruptor = spawnEnemyAt(game, 'corruptor-far', 'corruptor', 9, 0);
    const ally = spawnEnemyAt(game, 'ally-far', 'swarm', 10, 0);
    corruptor.nextCorruptAt = 1;
    game.time = 5;
    game.updateEnemyAbilities(corruptor);
    expect(game.playerSlowedUntil).toBeLessThan(5);
    expect(ally.corruptedUntil).toBeCloseTo(9, 5);
  });
});

describe('Elite and boss telegraphed attacks', () => {
  it('telegraphs an area attack for one second before damaging the player', () => {
    const game = makeGame('elite');
    const elite = spawnEnemyAt(game, 'elite-a', 'elite', 2, 0);
    elite.nextSpecialAt = 1;
    game.time = 2;
    const hpBefore = game.player.hp;
    game.updateEnemyAbilities(elite);
    expect(elite.specialTelegraphUntil).toBeCloseTo(3, 5);
    expect(game.player.hp).toBe(hpBefore);
    expect(
      game.attackEffects.some((effect) => effect.color === '#ffeb3b' && effect.radius === 3),
    ).toBe(true);

    game.time = 3;
    game.updateEnemyAbilities(elite);
    expect(elite.specialTelegraphUntil).toBe(0);
    expect(game.player.hp).toBeLessThan(hpBefore);
    expect(game.contactAttacks).toHaveLength(1);
    expect(game.contactAttacks[0].enemyId).toBe('elite-a');
  });

  it('lets the player escape an elite telegraph by moving out of its radius', () => {
    const game = makeGame('elite-escape');
    const elite = spawnEnemyAt(game, 'elite-escape', 'elite', 2, 0);
    elite.nextSpecialAt = 1;
    game.time = 2;
    game.updateEnemyAbilities(elite);
    const hpBefore = game.player.hp;
    game.player.x = elite.x + 10;
    game.time = 3;
    game.updateEnemyAbilities(elite);
    expect(game.player.hp).toBe(hpBefore);
    expect(elite.specialTelegraphUntil).toBe(0);
  });

  it('gives run bosses a wider telegraphed attack with bonus damage', () => {
    const game = makeGame('boss-special');
    const boss = game.spawner.spawnArchetype(game, 'boss', {
      id: 'boss-special',
      isRunBoss: true,
    });
    boss.x = game.player.x + 4;
    boss.y = game.player.y;
    boss.nextSpecialAt = 1;
    game.time = 2;
    const hpBefore = game.player.hp;
    game.updateEnemyAbilities(boss);
    expect(boss.specialTelegraphUntil).toBeCloseTo(3, 5);
    expect(game.attackEffects.some((effect) => effect.radius === 5)).toBe(true);
    game.time = 3;
    game.updateEnemyAbilities(boss);
    expect(game.player.hp).toBeLessThan(hpBefore);
    expect(game.contactAttacks[0].enemyId).toBe('boss-special');
  });
});

describe('Obstacle-aware enemy movement', () => {
  it('blocks enemies from walking through walls while allowing them around cleared tiles', () => {
    const walled = makeGame('enemy-blocked');
    const open = makeGame('enemy-blocked');
    const wallX = Math.floor(walled.player.x) - 1;
    const wallY = Math.floor(walled.player.y);
    walled.world.setTerrain(wallX, wallY, TerrainType.WALL);
    open.world.setTerrain(wallX, wallY, TerrainType.FLOOR);

    const blocked = walled.spawner.spawnArchetype(walled, 'swarm', { id: 'blocked' });
    blocked.x = wallX - 3 + 0.5;
    blocked.y = wallY;
    const free = open.spawner.spawnArchetype(open, 'swarm', { id: 'free' });
    free.x = wallX - 3 + 0.5;
    free.y = wallY;

    for (let i = 0; i < 20; i++) {
      walled.updateEnemies(0.1);
      open.updateEnemies(0.1);
    }
    expect(blocked.x).toBeLessThan(wallX);
    expect(free.x).toBeGreaterThan(wallX + 0.5);
  });
});
