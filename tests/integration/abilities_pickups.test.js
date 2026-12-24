/**
 * @vitest
 * Integration tests: player abilities (dash/special/interaction), pickups,
 * glyph absorption, terrain effects, and passive abilities.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { TerrainType } from '../../src/domain/world/World.js';
import { PASSIVE_CATALOG } from '../../src/domain/progression/Progression.js';

function makeGame(seed = 'abilities-pickups') {
  const random = new RandomProviderImpl(seed);
  const game = new GameEngine({ random });
  game.startRun({
    seed,
    width: 80,
    height: 80,
    world: { obstacleDensity: 0.04 },
  });
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  // Remove automatic population so behavior tests are isolated.
  game.updateSpawning = () => {};
  game.enemies = [];
  game.pickups = [];
  const cx = Math.floor(game.player.x);
  const cy = Math.floor(game.player.y);
  game.player.x = cx;
  game.player.y = cy;
  for (let y = cy - 6; y <= cy + 6; y++) {
    for (let x = cx - 6; x <= cx + 6; x++) {
      game.world.setTerrain(x, y, TerrainType.FLOOR);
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

describe('Dash ability', () => {
  it('bursts movement in the input direction, has a cooldown, and is shown in snapshots', () => {
    const dashed = makeGame('dash');
    const normal = makeGame('dash');
    dashed.input = { x: 1, y: 0 };
    normal.input = { x: 1, y: 0 };
    const normalStart = normal.player.x;
    normal.updatePlayer(0.1);
    const normalDistance = normal.player.x - normalStart;

    const dashStart = dashed.player.x;
    expect(dashed.dash()).toBe(true);
    expect(dashed.snapshot().dashCooldown).toBeGreaterThan(2.9);
    dashed.updatePlayer(0.1);
    const dashDistance = dashed.player.x - dashStart;
    expect(dashDistance).toBeGreaterThan(0);
    expect(dashDistance / normalDistance).toBeCloseTo(3.5, 5);

    // Cooldown prevents immediate reuse.
    expect(dashed.dash()).toBe(false);
    dashed.time = dashed.dashReadyAt + 0.01;
    expect(dashed.dash()).toBe(true);
  });

  it('grants immunity to enemy damage while active', () => {
    const game = makeGame('dash-immunity');
    const enemy = { id: 'attacker' };
    expect(game.dash()).toBe(true);
    const hpBefore = game.player.hp;
    expect(game.damagePlayerFromEnemy(enemy, 10)).toBe(0);
    expect(game.player.hp).toBe(hpBefore);
    expect(game.contactAttacks).toHaveLength(0);

    game.time = game.dashActiveUntil + 0.01;
    const damage = game.damagePlayerFromEnemy(enemy, 10);
    expect(damage).toBeGreaterThan(0);
    expect(game.player.hp).toBeLessThan(hpBefore);
    expect(game.contactAttacks).toHaveLength(1);
    expect(game.contactAttacks[0].enemyId).toBe('attacker');
  });

  it('falls back to the last movement direction when stationary', () => {
    const game = makeGame('dash-dir');
    game.input = { x: 0, y: 1 };
    game.updatePlayer(0.1);
    game.input = { x: 0, y: 0 };
    expect(game.dash()).toBe(true);
    expect(game.dashDir.y).toBeCloseTo(1, 5);
    expect(game.dashDir.x).toBeCloseTo(0, 5);
  });
});

describe('Special ability', () => {
  it('costs energy, damages nearby enemies, awards kills, and triggers cooldown', () => {
    const game = makeGame('special');
    const nearA = spawnEnemyAt(game, 'near-a', 'swarm', 1, 0);
    const nearB = spawnEnemyAt(game, 'near-b', 'swarm', 0, 2);
    const far = spawnEnemyAt(game, 'far-enemy', 'swarm', 20, 0);
    game.energy = 50;
    const hpFar = far.hp;

    expect(game.useSpecialAbility()).toBe(true);
    expect(game.energy).toBe(30);
    expect(game.specialReadyAt).toBeCloseTo(8, 5);
    expect(game.snapshot().specialCooldown).toBeCloseTo(8, 5);
    expect(game.kills).toBe(2);
    expect(game.enemies.map((enemy) => enemy.id)).not.toContain(nearA.id);
    expect(game.enemies.map((enemy) => enemy.id)).not.toContain(nearB.id);
    expect(far.hp).toBe(hpFar);
    expect(game.attackEffects.some((effect) => effect.color === '#2196f3')).toBe(true);

    // Still cooling down.
    game.energy = 100;
    expect(game.useSpecialAbility()).toBe(false);
    expect(game.energy).toBe(100);

    // Off cooldown but not enough energy.
    game.time = game.specialReadyAt + 0.01;
    game.energy = 10;
    expect(game.useSpecialAbility()).toBe(false);
    expect(game.energy).toBe(10);

    // Off cooldown with enough energy.
    game.energy = 50;
    expect(game.useSpecialAbility()).toBe(true);
    expect(game.energy).toBe(30);
  });
});

describe('Interaction (E key)', () => {
  it('harvests nearby crystals to restore energy and removes their tile', () => {
    const game = makeGame('interact-crystal');
    const { x, y } = game.player;
    const crystalX = x + 1;
    const crystalY = y;
    game.world.setTerrain(crystalX, crystalY, TerrainType.CRYSTAL);
    game.energy = 50;
    expect(game.interact()).toBe(true);
    expect(game.world.getTerrain(crystalX, crystalY)).toBe(TerrainType.FLOOR);
    expect(game.energy).toBe(75);
    expect(game.attackEffects.some((effect) => effect.color === '#00ffff')).toBe(true);
  });

  it('teleports between paired portals with a cooldown', () => {
    const game = makeGame('interact-portal');
    const { x, y } = game.player;
    game.world.setTerrain(x - 1, y, TerrainType.PORTAL);
    game.world.setTerrain(x + 2, y, TerrainType.PORTAL);
    game.player.x = x - 1;
    game.player.y = y;
    game.time = 5;
    expect(game.interact()).toBe(true);
    expect(game.player.x).toBe(x + 2);
    expect(game.player.y).toBe(y);
    expect(game.lastPortalTime).toBe(5);
    // Cooldown blocks immediate reuse.
    expect(game.interact()).toBe(false);
    // After cooldown the player can travel back to the other portal.
    game.time = 7;
    expect(game.interact()).toBe(true);
    expect(game.player.x).toBe(x - 1);
    expect(game.player.y).toBe(y);
  });

  it('collects nearby pickups', () => {
    const game = makeGame('interact-pickups');
    const { x, y } = game.player;
    game.spawnPickup('gold', x + 1, y, { value: 4 });
    game.spawnPickup('fragment', x, y + 1, { value: 2 });
    expect(game.pickups).toHaveLength(2);
    expect(game.interact()).toBe(true);
    expect(game.pickups).toHaveLength(0);
    expect(game.resources.gold).toBe(4);
    expect(game.resources.fragments).toBe(2);
    // Nothing left nearby.
    expect(game.interact()).toBe(false);
  });

  it('does nothing while paused or game over', () => {
    const game = makeGame('interact-disabled');
    game.pause();
    const { x, y } = game.player;
    game.world.setTerrain(x + 1, y, TerrainType.CRYSTAL);
    expect(game.interact()).toBe(false);
    game.endRun();
    expect(game.interact()).toBe(false);
  });
});

describe('Pickups, resources, and glyph absorption', () => {
  it('collects XP, gold, energy, fragments, and essence pickups', () => {
    const game = makeGame('pickups-types');
    const { x, y } = game.player;
    game.energy = 95;
    game.spawnPickup('xp', x, y, { value: 5 });
    game.spawnPickup('gold', x, y, { value: 3 });
    game.spawnPickup('energy', x, y, { value: 20 });
    game.spawnPickup('fragment', x, y, { value: 2 });
    game.spawnPickup('essence', x, y, { value: 1 });
    game.collectPickups(0);

    expect(game.pickups).toHaveLength(0);
    expect(game.progression.xp).toBe(5);
    expect(game.resources).toEqual({ gold: 3, fragments: 2, cores: 0, essence: 1 });
    expect(game.energy).toBe(100);
    const snapshot = game.snapshot();
    expect(snapshot.resources).toEqual(game.resources);
    expect(snapshot.energy).toBe(100);
    expect(snapshot.maxEnergy).toBe(100);
  });

  it('attracts distant pickups within pull range before collecting them', () => {
    const game = makeGame('pickups-pull');
    const { x, y } = game.player;
    const orb = game.spawnPickup('xp', x + 8, y, { value: 5 });
    game.collectPickups(0.5);
    expect(game.pickups).toHaveLength(1);
    expect(orb.x).toBeCloseTo(x + 2, 5);
    expect(game.progression.xp).toBe(0);
    game.collectPickups(0);
    expect(game.pickups).toHaveLength(0);
    expect(game.progression.xp).toBe(5);
  });

  it('absorbs glyph fragments up to the configured weight cap', () => {
    const game = makeGame('glyph-absorb');
    const { x, y } = game.player;
    const maxWeight = game.runConfig.glyphAbsorb.maxWeight;
    const startingWeight = game.player.getEffectiveWeight();
    expect(startingWeight).toBe(20);
    expect(maxWeight).toBe(40);

    const expectedAbsorptions = maxWeight - startingWeight;
    for (let i = 0; i < expectedAbsorptions + 5; i++) {
      game.spawnPickup('glyph', x, y, { value: 1, glyphSymbol: '*' });
      game.collectPickups(0);
    }
    expect(game.player.getEffectiveWeight()).toBe(maxWeight);
    expect(game.absorptions).toBe(expectedAbsorptions);
    expect(game.pickups).toHaveLength(0);
    expect(game.snapshot().absorptions).toBe(expectedAbsorptions);
    expect(game.snapshot().player.weight).toBe(maxWeight);
    expect(game.absorbGlyph('*')).toBe(false);
  });
});

describe('Terrain effects', () => {
  it('slows movement in water and when corrupted, relative to floor', () => {
    const floorGame = makeGame('terrain-water');
    const waterGame = makeGame('terrain-water');
    const slowGame = makeGame('terrain-water');
    for (const game of [floorGame, waterGame, slowGame]) {
      game.input = { x: 1, y: 0 };
    }
    const startX = floorGame.player.x;
    floorGame.updatePlayer(0.5);
    const floorDistance = floorGame.player.x - startX;

    waterGame.world.setTerrain(
      Math.floor(waterGame.player.x),
      Math.floor(waterGame.player.y),
      TerrainType.WATER,
    );
    const waterStart = waterGame.player.x;
    waterGame.updatePlayer(0.5);
    const waterDistance = waterGame.player.x - waterStart;
    expect(waterDistance / floorDistance).toBeCloseTo(0.6, 5);

    slowGame.playerSlowedUntil = slowGame.time + 2;
    const slowStart = slowGame.player.x;
    slowGame.updatePlayer(0.5);
    const slowDistance = slowGame.player.x - slowStart;
    expect(slowDistance / floorDistance).toBeCloseTo(0.8, 5);
  });

  it('deals periodic lava damage while standing on lava', () => {
    const game = makeGame('terrain-lava');
    const { x, y } = game.player;
    game.world.setTerrain(x, y, TerrainType.LAVA);
    const hpBefore = game.player.hp;
    game.applyPlayerTerrainEffects(0.5);
    expect(game.player.hp).toBeCloseTo(hpBefore - 2, 5);
    game.applyPlayerTerrainEffects(1);
    expect(game.player.hp).toBeCloseTo(hpBefore - 6, 5);

    const hpAfterLava = game.player.hp;
    game.world.setTerrain(x, y, TerrainType.FLOOR);
    game.applyPlayerTerrainEffects(1);
    expect(game.player.hp).toBe(hpAfterLava);
    expect(game.lavaAccumulator).toBe(0);
  });
});

describe('Passive abilities', () => {
  it('offers three unowned passives at every third level and grants uniqueness', () => {
    const game = makeGame('passives-offer');
    expect(PASSIVE_CATALOG.length).toBeGreaterThanOrEqual(6);
    expect(game.pendingPassiveSelection).toBe(false);

    game.progression.level = 4;
    game.checkPassiveSelection();
    expect(game.pendingPassiveSelection).toBe(false);

    game.progression.level = 3;
    game.checkPassiveSelection();
    expect(game.pendingPassiveSelection).toBe(true);
    const options = game.getPassiveOptions();
    expect(options).toHaveLength(3);
    expect(new Set(options.map((option) => option.id)).size).toBe(3);

    const before = game.player.baseSpeed;
    const result = game.selectPassive('swift');
    expect(result.ok).toBe(true);
    expect(game.player.baseSpeed).toBeCloseTo(before * 1.08, 5);
    expect(game.pendingPassiveSelection).toBe(false);
    expect(game.selectPassive('swift').ok).toBe(false);
    expect(game.selectPassive('unknown-passive').ok).toBe(false);
    // Swift is no longer offered.
    expect(game.getPassiveOptions(10).map((option) => option.id)).not.toContain('swift');
    expect(game.snapshot().passives).toEqual([
      { id: 'swift', name: 'Swift', symbol: '>', description: '+8% movement speed.' },
    ]);

    game.progression.level = 6;
    game.checkPassiveSelection();
    expect(game.pendingPassiveSelection).toBe(true);
    game.skipPassiveSelection();
    expect(game.pendingPassiveSelection).toBe(false);
    expect(game.passives).toEqual(['swift']);
  });

  it('applies every passive effect and enforces the six-slot cap', () => {
    const game = makeGame('passives-effects');
    expect(game.player.maxHp).toBe(100);
    expect(game.player.hp).toBe(100);

    expect(game.selectPassive('tough').ok).toBe(true);
    expect(game.player.maxHp).toBe(125);
    expect(game.player.hp).toBe(125);

    expect(game.selectPassive('focused').ok).toBe(true);
    expect(game.passiveDamageMultiplier).toBeCloseTo(1.1, 5);

    expect(game.selectPassive('aegis').ok).toBe(true);
    expect(game.passiveArmor).toBeCloseTo(0.08, 5);

    expect(game.selectPassive('vital').ok).toBe(true);
    expect(game.passiveRegen).toBeCloseTo(0.4, 5);

    expect(game.selectPassive('greed').ok).toBe(true);
    expect(game.passiveMagnetBonus).toBe(2);

    expect(game.selectPassive('charged').ok).toBe(true);
    expect(game.maxEnergy).toBe(120);
    expect(game.energy).toBe(70);

    expect(game.passives).toHaveLength(6);
    const seventh = game.selectPassive('keen');
    expect(seventh.ok).toBe(false);
    expect(seventh.reason).toContain('limit');
    expect(game.snapshot().passives).toHaveLength(6);

    // Regeneration from Vitality heals over simulation ticks.
    game.player.hp = 100;
    game.update(0.5);
    expect(game.player.hp).toBeGreaterThan(100);
  });

  it('applies Keen Eye critical chance and Greed pickup radius in gameplay', () => {
    const game = makeGame('passives-gameplay');
    game.selectPassive('keen');
    expect(game.passiveCritChance).toBeCloseTo(0.05, 5);

    // Without Greed, an orb 6 tiles away is outside the base 5-tile magnet radius.
    const { x, y } = game.player;
    game.spawnPickup('xp', x + 6, y, { value: 5 });
    game.collectPickups(0);
    expect(game.pickups).toHaveLength(1);
    expect(game.progression.xp).toBe(0);

    // With Greed (+2 pickup radius), the same orb is collected.
    const greedGame = makeGame('passives-greed');
    expect(greedGame.selectPassive('greed').ok).toBe(true);
    const position = greedGame.player;
    greedGame.spawnPickup('xp', position.x + 6, position.y, { value: 5 });
    greedGame.collectPickups(0);
    expect(greedGame.pickups).toHaveLength(0);
    expect(greedGame.progression.xp).toBe(5);
  });

  it('flags passive selection during the update loop at level 3', () => {
    const game = makeGame('passives-update');
    game.progression.level = 3;
    game.update(1 / 60);
    expect(game.pendingPassiveSelection).toBe(true);
  });
});
