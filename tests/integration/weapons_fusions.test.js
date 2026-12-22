/**
 * @vitest
 * Integration tests: weapon catalog filtering, weapon cap, Glyph Fusion flow,
 * support weapons, and projectile obstruction by obstacles.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine, MAX_WEAPONS } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { WEAPON_BASE_DEFS } from '../../src/domain/weapon/Weapon.js';
import { TerrainType } from '../../src/domain/world/World.js';

function buildGame(seed, runConfig = {}) {
  const random = new RandomProviderImpl(seed);
  const game = new GameEngine({ random });
  game.startRun({
    seed,
    width: 80,
    height: 80,
    world: { obstacleDensity: 0.04 },
    ...runConfig,
  });
  game.updateSpawning = () => {};
  game.enemies = [];
  game.pickups = [];
  const cx = Math.floor(game.player.x);
  const cy = Math.floor(game.player.y);
  game.player.x = cx;
  game.player.y = cy;
  for (let y = cy - 8; y <= cy + 8; y++) {
    for (let x = cx - 8; x <= cx + 8; x++) {
      if (x >= 0 && y >= 0 && x < game.world.width && y < game.world.height) {
        game.world.setTerrain(x, y, TerrainType.FLOOR);
      }
    }
  }
  return game;
}

function weaponOption(game, id) {
  const def = WEAPON_BASE_DEFS.find((entry) => entry.id === id);
  if (!def) throw new Error(`Unknown weapon fixture: ${id}`);
  return game.buildWeaponOptions([def])[0];
}

function startWithWeapon(seed, id, runConfig = {}) {
  const game = buildGame(seed, runConfig);
  game.selectStartingWeapon(weaponOption(game, id));
  return game;
}

function startWithRandomWeapon(seed, runConfig = {}) {
  const game = buildGame(seed, runConfig);
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  return game;
}

function addWeapon(game, id) {
  return game.selectBonusWeapon(weaponOption(game, id));
}

function spawnEnemyAt(game, id, dx, dy, archetype = 'swarm') {
  const enemy = game.spawner.spawnArchetype(game, archetype, { id });
  enemy.x = game.player.x + dx;
  enemy.y = game.player.y + dy;
  return enemy;
}

describe('Weapon catalog and selection', () => {
  it('offers three damaging starting weapon options and excludes locked Fortress by default', () => {
    const game = buildGame('catalog-default');
    expect(game.getWeaponCatalog().map((def) => def.id)).not.toContain('fortress');
    const options = game.generateStartingWeaponOptions();
    expect(options).toHaveLength(3);
    for (const option of options) {
      expect(option.baseDamage).toBeGreaterThan(0);
      expect(option.description).toBeTruthy();
      expect(option.glyph.symbol).toBe(option.symbol);
    }
    expect(new Set(options.map((option) => option.id)).size).toBe(3);
  });

  it('filters starting options by unlocked weapons and prefers damaging options', () => {
    const game = buildGame('catalog-unlocked', {
      unlockedWeapons: ['blade', 'star', 'wave', 'fortress', 'magnet', 'corruptor'],
    });
    const ids = game.getWeaponCatalog().map((def) => def.id);
    expect(ids).toEqual(expect.arrayContaining(['blade', 'star', 'wave', 'fortress']));
    expect(ids).not.toContain('particle');
    const options = game.generateStartingWeaponOptions();
    expect(options).toHaveLength(3);
    expect(options.map((option) => option.id).sort()).toEqual(['blade', 'star', 'wave']);
    expect(options.every((option) => option.baseDamage > 0)).toBe(true);
  });

  it('offers unlocked support weapons (like Fortress) as bonus weapons', () => {
    const game = startWithRandomWeapon('catalog-bonus', {
      unlockedWeapons: ['blade', 'star', 'wave', 'fortress'],
    });
    const ids = game.getBonusWeaponOptions().map((option) => option.id);
    expect(ids).toContain('fortress');
    expect(ids).not.toContain(game.weapons[0].id.split('-')[0]);
  });

  it('enforces the six-weapon cap and rejects duplicate bonus weapons', () => {
    const game = startWithWeapon('weapon-cap', 'particle');
    const ids = ['particle2', 'blade', 'slash', 'star', 'wave'];
    for (const id of ids) addWeapon(game, id);
    expect(game.weapons).toHaveLength(MAX_WEAPONS);
    expect(() => addWeapon(game, 'magnet')).toThrow(/Weapon limit reached/);
    expect(() => addWeapon(game, 'particle')).toThrow(/already owned/);
  });
});

describe('Glyph Fusion', () => {
  it('fuses matching owned weapons into an evolved weapon and consumes components', () => {
    const game = startWithWeapon('fusion-flow', 'particle');
    addWeapon(game, 'particle2');
    addWeapon(game, 'star');
    addWeapon(game, 'wave');

    const available = game.getAvailableFusions();
    expect(available.map((fusion) => fusion.key).sort()).toEqual([
      'particle+particle2',
      'star+wave',
    ]);
    expect(game.snapshot().fusions.map((fusion) => fusion.key)).toContain('particle+particle2');

    const result = game.fuseAvailableWeapons('particle+particle2');
    expect(result.ok).toBe(true);
    expect(result.weapon.id).toMatch(/^wave-fusion-/);
    expect(result.weapon.name).toBe('Wave (Fused)');
    // 18 base + 25% of (5 + 7) components = 21.
    expect(result.weapon.baseDamage).toBe(21);
    // average cooldown (0.5 + 0.8) / 2 * 0.85, capped by result cooldown 1.2.
    expect(result.weapon.cooldown).toBeCloseTo(0.5525, 5);

    const ids = game.weapons.map((weapon) => weapon.id.split('-')[0]);
    expect(ids).not.toContain('particle');
    expect(ids).not.toContain('particle2');
    expect(game.weapons).toHaveLength(3);
    expect(game.getAvailableFusions().map((fusion) => fusion.key)).not.toContain(
      'particle+particle2',
    );
    // Fused weapon deals damage through the real weapon update loop.
    const enemy = spawnEnemyAt(game, 'fusion-target', 3, 0);
    const hpBefore = enemy.hp;
    game.updateWeapons(0.016);
    expect(enemy.hp).toBeLessThan(hpBefore);
  });

  it('fuses Blade and Blade2 into Slash and consumes both components', () => {
    const game = startWithWeapon('fusion-blade-blade2', 'blade');
    addWeapon(game, 'blade2');
    expect(game.getAvailableFusions().map((fusion) => fusion.key)).toContain('blade+blade2');
    expect(game.snapshot().fusions.map((fusion) => fusion.key)).toContain('blade+blade2');

    const result = game.fuseAvailableWeapons('blade+blade2');
    expect(result.ok).toBe(true);
    expect(result.weapon.id).toMatch(/^slash-fusion-/);
    expect(result.weapon.name).toBe('Slash (Fused)');
    expect(result.weapon.glyph.symbol).toBe('X');
    expect(game.weapons.map((weapon) => weapon.id.split('-')[0])).toEqual(['slash']);
    expect(game.getAvailableFusions().map((fusion) => fusion.key)).not.toContain('blade+blade2');

    const enemy = spawnEnemyAt(game, 'blade-fusion-target', 3, 0);
    const hpBefore = enemy.hp;
    game.updateWeapons(0.016);
    expect(enemy.hp).toBeLessThan(hpBefore);
  });

  it('rejects unknown or unavailable fusion keys', () => {
    const game = startWithWeapon('fusion-invalid', 'blade');
    const result = game.fuseAvailableWeapons('particle+particle2');
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/No matching fusion/);
    const automatic = game.fuseAvailableWeapons();
    expect(automatic.ok).toBe(false);
    expect(game.weapons).toHaveLength(1);
  });

  it('respects unlocked fusion recipes from permanent progression', () => {
    const locked = startWithWeapon('fusion-locked', 'star', {
      unlockedFusions: ['particle+particle2'],
    });
    addWeapon(locked, 'wave');
    expect(locked.getAvailableFusions()).toEqual([]);
    expect(locked.fuseAvailableWeapons('star+wave').ok).toBe(false);

    locked.unlockedFusions = ['particle+particle2', 'star+wave'];
    expect(locked.getAvailableFusions().map((fusion) => fusion.key)).toEqual(['star+wave']);
    const result = locked.fuseAvailableWeapons('star+wave');
    expect(result.ok).toBe(true);
    expect(result.weapon.name).toBe('Corruptor (Fused)');
    expect(result.weapon.id).toMatch(/^corruptor-fusion-/);
  });
});

describe('Support weapons', () => {
  it('Magnet pulls distant pickups within its extended radius', () => {
    const game = startWithWeapon('support-magnet', 'magnet');
    const pickup = game.spawnPickup('xp', game.player.x + 20, game.player.y, { value: 5 });
    game.updateWeapons(0);
    expect(pickup.x).toBeCloseTo(game.player.x + 16, 5);
    // Cooldown prevents pulling again on the same tick.
    game.updateWeapons(0);
    expect(pickup.x).toBeCloseTo(game.player.x + 16, 5);
    // Magnet has a 0.5s cooldown; after it elapses it pulls again.
    game.time = 0.6;
    game.updateWeapons(0);
    expect(pickup.x).toBeCloseTo(game.player.x + 12, 5);
  });

  it('Corruptor weakens enemies in range', () => {
    const game = startWithWeapon('support-corruptor', 'corruptor');
    const near = spawnEnemyAt(game, 'near', 5, 0);
    const far = spawnEnemyAt(game, 'far', 12, 0);
    game.time = 1;
    game.updateWeapons(0);
    expect(near.weakenedUntil).toBeCloseTo(5, 5);
    expect(far.weakenedUntil).toBeUndefined();
    expect(game.snapshot().enemies.find((enemy) => enemy.id === 'near').weakened).toBe(true);
    game.updateEnemyBuffs(near);
    expect(near.damageMultiplier).toBeCloseTo(0.75, 5);
  });

  it('Fortress reduces contact damage', () => {
    const withoutFortress = startWithWeapon('support-fortress', 'blade');
    const enemyA = spawnEnemyAt(withoutFortress, 'contact', 0, 0);
    enemyA.baseDamage = 20;
    withoutFortress.resolveContactCombat();
    const damageWithout = withoutFortress.contactAttacks[0].damage;

    const withFortress = startWithWeapon('support-fortress', 'fortress');
    expect(withFortress.hasFortressWeapon).toBe(true);
    const enemyB = spawnEnemyAt(withFortress, 'contact', 0, 0);
    enemyB.baseDamage = 20;
    withFortress.resolveContactCombat();
    const damageWith = withFortress.contactAttacks[0].damage;
    expect(damageWith).toBeLessThan(damageWithout);
    expect(withFortress.snapshot().weapons[0].name).toBe('Fortress');
  });
});

describe('Obstacle interaction with weapons', () => {
  it('blocks projectile weapons when a rock is between attacker and target', () => {
    const game = startWithWeapon('projectile-block', 'particle');
    const enemy = spawnEnemyAt(game, 'blocked-target', 4, 0);
    const rockX = Math.floor(game.player.x) + 2;
    const rockY = Math.floor(game.player.y);
    game.world.setTerrain(rockX, rockY, TerrainType.ROCK);
    const hpBefore = enemy.hp;
    game.updateWeapons(0);
    expect(enemy.hp).toBe(hpBefore);
    expect(game.attackEffects).toHaveLength(0);
    expect(game.weapons[0].lastAttackTime).toBeNull();

    game.world.setTerrain(rockX, rockY, TerrainType.FLOOR);
    game.updateWeapons(0);
    expect(enemy.hp).toBeLessThan(hpBefore);
    expect(game.attackEffects.some((effect) => effect.type === 'projectile')).toBe(true);
    expect(game.attackEffects.some((effect) => effect.type === 'blood')).toBe(true);
  });

  it('allows melee weapons to hit across a rock', () => {
    const game = startWithWeapon('melee-block', 'blade');
    const enemy = spawnEnemyAt(game, 'melee-target', 4, 0);
    const rockX = Math.floor(game.player.x) + 2;
    const rockY = Math.floor(game.player.y);
    game.world.setTerrain(rockX, rockY, TerrainType.ROCK);
    const hpBefore = enemy.hp;
    game.updateWeapons(0);
    expect(enemy.hp).toBeLessThan(hpBefore);
  });
});
