/**
 * @vitest
 * Integration tests: run timeline phases, boss spawn/phases/victory, and
 * procedural world events.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { resolveAttack } from '../../src/domain/combat/Combat.js';
import { TerrainType } from '../../src/domain/world/World.js';

function makeGame(seed = 'timeline-events') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({
    seed,
    width: 80,
    height: 80,
    world: { obstacleDensity: 0.08 },
  });
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  // Isolate timeline/event behavior from automatic spawning in these tests.
  game.updateSpawning = () => {};
  return game;
}

describe('Run timeline and phases', () => {
  it('advances through survival, growth, pressure, chaos, and boss phases by time', () => {
    const game = makeGame();
    expect(game.phase.id).toBe('survival');
    expect(game.snapshot().phase.name).toBe('Survival');
    expect(game.snapshot().runDurationSeconds).toBe(1200);

    const checkpoints = [
      [241, 'growth', 'Growth'],
      [481, 'pressure', 'Pressure'],
      [721, 'chaos', 'Chaos'],
      [961, 'boss', 'Boss'],
    ];
    for (const [time, id, name] of checkpoints) {
      game.time = time;
      game.nextWorldEventAt = Infinity;
      game.updateRunTimeline();
      expect(game.phase.id, `phase at ${time}s`).toBe(id);
      expect(game.snapshot().phase.name).toBe(name);
    }
    const phaseEvents = game.worldEvents.filter((event) => event.type === 'phase');
    expect(phaseEvents.map((event) => event.name)).toEqual([
      'Phase: Growth',
      'Phase: Pressure',
      'Phase: Chaos',
      'Phase: Boss',
    ]);
  });

  it('spawns the run boss at the configured boss time', () => {
    const game = makeGame();
    game.time = 959;
    game.nextWorldEventAt = Infinity;
    game.updateRunTimeline();
    expect(game.bossSpawned).toBe(false);
    expect(game.enemies.some((enemy) => enemy.isRunBoss)).toBe(false);

    game.time = 960;
    game.updateRunTimeline();
    expect(game.bossSpawned).toBe(true);
    const boss = game.enemies.find((enemy) => enemy.id === game.runBossId);
    expect(boss).toBeTruthy();
    expect(boss.archetype).toBe('boss');
    expect(boss.isRunBoss).toBe(true);
    expect(game.worldEvents.some((event) => event.type === 'boss-spawn')).toBe(true);
    const snapshotBoss = game.snapshot().enemies.find((enemy) => enemy.id === boss.id);
    expect(snapshotBoss.isBoss).toBe(true);
    expect(snapshotBoss.name).toBe('boss-1');

    // Boss only spawns once.
    game.time = 970;
    game.updateRunTimeline();
    expect(game.enemies.filter((enemy) => enemy.isRunBoss)).toHaveLength(1);
  });

  it('escalates the boss through phases and spawns adds', () => {
    const game = makeGame();
    const boss = game.spawner.spawnArchetype(game, 'boss', {
      id: 'boss-run',
      isRunBoss: true,
      minDistance: 8,
      maxDistance: 12,
    });
    game.bossSpawned = true;
    game.runBossId = boss.id;
    game.time = 10;
    const initialCount = game.enemies.length;

    boss.hp = boss.maxHp * 0.6;
    game.updateEnemyBuffs(boss);
    expect(boss.bossPhase).toBe(2);
    expect(game.enemies.length).toBeGreaterThan(initialCount);
    expect(game.worldEvents.some((event) => event.name === 'Boss Phase 2')).toBe(true);

    boss.hp = boss.maxHp * 0.2;
    game.updateEnemyBuffs(boss);
    expect(boss.bossPhase).toBe(3);
    expect(boss.speedMultiplier).toBeCloseTo(1.1, 5);
    expect(boss.damageMultiplier).toBeCloseTo(1.3, 5);
    expect(game.worldEvents.some((event) => event.name === 'Boss Phase 3')).toBe(true);
  });

  it('ends the run in victory with rewards when the run boss is defeated', () => {
    const game = makeGame();
    const boss = game.spawner.spawnArchetype(game, 'boss', {
      id: 'boss-run',
      isRunBoss: true,
    });
    game.bossSpawned = true;
    game.runBossId = boss.id;
    boss.hp = 1;
    const killsBefore = game.kills;

    const result = resolveAttack({
      attacker: game.player,
      target: boss,
      amount: 9999,
    });
    game.events.push(...result.events);
    game.processCombatAndXP();

    expect(result.targetDied).toBe(true);
    expect(game.victory).toBe(true);
    expect(game.gameOver).toBe(true);
    expect(game.running).toBe(false);
    expect(game.kills).toBe(killsBefore + 1);
    expect(game.snapshot().victory).toBe(true);
    expect(game.snapshot().gameOver).toBe(true);
    expect(game.pickups.some((pickup) => pickup.type === 'essence')).toBe(true);
    expect(game.pickups.some((pickup) => pickup.type === 'glyph')).toBe(true);
    expect(game.pickups.some((pickup) => pickup.type === 'fragment')).toBe(true);
  });

  it('does not declare victory when a regular enemy dies', () => {
    const game = makeGame();
    const enemy = game.spawner.spawnArchetype(game, 'swarm', { id: 'regular' });
    enemy.hp = 1;
    const result = resolveAttack({ attacker: game.player, target: enemy, amount: 999 });
    game.events.push(...result.events);
    game.processCombatAndXP();
    expect(game.victory).toBe(false);
    expect(game.gameOver).toBe(false);
    expect(game.kills).toBe(1);
  });
});

describe('Procedural world events', () => {
  it('schedules a random event once the configured event time is reached', () => {
    const game = makeGame('event-scheduler');
    game.time = 720;
    game.nextWorldEventAt = 720;
    const before = game.worldEvents.length;
    game.updateRunTimeline();
    expect(game.worldEvents.length).toBeGreaterThan(before);
    expect(game.nextWorldEventAt).toBe(750);
    const event = game.worldEvents.at(-1);
    expect(['glyph-storm', 'corruption-wave', 'mass-invasion', 'heavy-spawn', 'data-collapse']) //
      .toContain(event.type);
  });

  it('rejects unknown world event types', () => {
    const game = makeGame();
    const before = game.worldEvents.length;
    expect(game.triggerWorldEvent('meteor-shower')).toBe(false);
    expect(game.worldEvents.length).toBe(before);
  });

  it('glyph-storm damages enemies in the storm area and drops XP pickups', () => {
    const game = makeGame('glyph-storm');
    game.worldEvents = [];
    const pickupsBefore = game.pickups.length;
    expect(game.triggerWorldEvent('glyph-storm')).toBe(true);
    expect(game.pickups.length).toBe(pickupsBefore + 3);
    expect(game.pickups.every((pickup) => pickup.type === 'xp')).toBe(true);
    expect(game.attackEffects.some((effect) => effect.color === '#ff9800')).toBe(true);
    expect(game.worldEvents.at(-1).type).toBe('glyph-storm');
  });

  it('corruption-wave buffs enemies and records an effect', () => {
    const game = makeGame();
    const enemy = game.spawner.spawnArchetype(game, 'swarm', { id: 'corrupt-me' });
    game.time = 12;
    expect(game.triggerWorldEvent('corruption-wave')).toBe(true);
    expect(enemy.corruptedUntil).toBeGreaterThan(12);
    game.updateEnemyBuffs(enemy);
    expect(enemy.speedMultiplier).toBeCloseTo(1.25, 5);
    expect(enemy.damageMultiplier).toBeCloseTo(1.25, 5);
    expect(game.snapshot().enemies.find((e) => e.id === enemy.id).corrupted).toBe(true);
  });

  it('mass-invasion spawns a burst of enemies up to the cap', () => {
    const game = makeGame();
    const before = game.enemies.length;
    expect(game.triggerWorldEvent('mass-invasion')).toBe(true);
    const spawned = game.enemies.length - before;
    expect(spawned).toBeGreaterThan(0);
    expect(spawned).toBeLessThanOrEqual(10);
  });

  it('heavy-spawn spawns an elite enemy', () => {
    const game = makeGame();
    const before = game.enemies.length;
    expect(game.triggerWorldEvent('heavy-spawn')).toBe(true);
    const spawn = game.enemies.slice(before).find((enemy) => enemy.archetype === 'elite');
    expect(spawn).toBeTruthy();
  });

  it('data-collapse converts nearby tiles into blocking walls', () => {
    const game = makeGame('data-collapse');
    // Use a deterministic RNG so attempts are predictable for this seed.
    game.random = new RandomProviderImpl('data-collapse-fixed');
    const countWalls = () => game.world.terrain.filter((tile) => tile === TerrainType.WALL).length;
    const wallsBefore = countWalls();
    expect(game.triggerWorldEvent('data-collapse')).toBe(true);
    expect(countWalls()).toBeGreaterThan(wallsBefore);
    // Player spawn remains traversable.
    expect(
      game.world.isTraversable(Math.floor(game.player.x), Math.floor(game.player.y)),
    ).toBe(true);
  });
});
