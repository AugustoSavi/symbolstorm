/**
 * @vitest
 * Integration test: the expanded upgrade catalog and the gameplay effects of
 * the new behavioral upgrades.
 */
import { describe, it, expect } from 'vitest';
import { GameEngine, FIXED_TIMESTEP_SECONDS } from '../../src/application/game/Game.js';
import { CharacterArchetype, createEnemy } from '../../src/domain/character/Character.js';
import { createGlyph } from '../../src/domain/glyph/index.js';
import { UPGRADE_CATALOG } from '../../src/domain/progression/Progression.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

function createGame(seed = 'upgrades-behavior') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({ seed, width: 80, height: 80, world: { obstacleDensity: 0.08 } });
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  game.weapons[0].baseDamage = 100;
  game.weapons[0].cooldown = 0.5;
  game.world.spawnRegions = [];
  return game;
}

function makeEnemy(
  game,
  id,
  { offset = 2, hp = 1000, maxHp = hp, archetype = CharacterArchetype.SWARM } = {},
) {
  const enemy = createEnemy({
    id,
    glyph: createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 }),
    archetype,
    x: game.player.x + offset,
    y: game.player.y,
  });
  enemy.maxHp = maxHp;
  enemy.hp = hp;
  return enemy;
}

function unlockOnly(game, ids) {
  const selected = Array.isArray(ids) ? ids : [ids];
  const keep = new Set(selected);
  for (const def of UPGRADE_CATALOG) {
    if (!keep.has(def.id)) game.progression.upgrades.set(def.id, def.maxStacks);
  }
  for (const id of selected) {
    game.progression.pendingLevelUps = 1;
    game.levelUpOffers = [];
    expect(game.getLevelUpOffers().map((offer) => offer.id)).toContain(id);
    const result = game.selectLevelUpUpgrade(id);
    expect(result.applied).toBe(true);
  }
}

function fireOnce(game, enemies) {
  game.enemies = enemies;
  game.weapons[0].lastAttackTime = null;
  game.updateWeapons(0);
}

function hitDamage({
  upgradeId = null,
  archetype = CharacterArchetype.SWARM,
  hpRatio = 1,
  seed = 'damage-compare',
} = {}) {
  const game = createGame(seed);
  if (upgradeId) unlockOnly(game, upgradeId);
  const enemy = makeEnemy(game, 'target', { hp: 1000, maxHp: 1000, archetype });
  enemy.hp = Math.round(enemy.maxHp * hpRatio);
  const before = enemy.hp;
  fireOnce(game, [enemy]);
  return before - enemy.hp;
}

function contactSetup(seed = 'contact') {
  const game = createGame(seed);
  game.world.spawnRegions = [];
  game.player.maxHp = 1000000;
  game.player.hp = 1000000;
  const enemy = makeEnemy(game, 'attacker', { offset: 0, hp: 1000, maxHp: 1000 });
  enemy.baseDamage = 100;
  enemy.x = game.player.x;
  enemy.y = game.player.y;
  game.enemies = [enemy];
  game.random.next = () => 0.9;
  return { game, enemy };
}

describe('expanded upgrade catalog', () => {
  it('contains 15 additional upgrades with unique ids, descriptions, and stack caps', () => {
    const expectedNew = [
      'range-up',
      'double-hit',
      'crit-chance',
      'crit-damage',
      'lifesteal',
      'armor',
      'regen',
      'execute',
      'first-strike',
      'giant-slayer',
      'swarm-slayer',
      'xp-gain',
      'thorns',
      'dodge',
      'bloodlust',
    ];
    expect(UPGRADE_CATALOG).toHaveLength(19);
    expect(new Set(UPGRADE_CATALOG.map((def) => def.id)).size).toBe(UPGRADE_CATALOG.length);
    for (const id of expectedNew) {
      const def = UPGRADE_CATALOG.find((entry) => entry.id === id);
      expect(def, id).toBeDefined();
      expect(def.description).toBeTruthy();
      expect(def.maxStacks).toBeGreaterThanOrEqual(1);
      expect(def.effect.value).toBeGreaterThan(0);
    }
  });
});

describe('new upgrade gameplay effects', () => {
  it('Attack Range + lets weapons target enemies farther away', () => {
    const game = createGame('range-upgrade');
    const enemy = makeEnemy(game, 'far', { offset: 25 });
    fireOnce(game, [enemy]);
    expect(enemy.hp).toBe(enemy.maxHp); // beyond the base range (20 tiles)
    unlockOnly(game, 'range-up'); // +4 -> range 24
    fireOnce(game, [enemy]);
    expect(enemy.hp).toBe(enemy.maxHp);
    unlockOnly(game, 'range-up'); // +8 -> range 28
    fireOnce(game, [enemy]);
    expect(enemy.hp).toBeLessThan(enemy.maxHp);
  });

  it('Double Hit hits one additional enemy per stack', () => {
    const game = createGame('double-hit-upgrade');
    const first = makeEnemy(game, 'first', { offset: 2 });
    const second = makeEnemy(game, 'second', { offset: 3 });
    fireOnce(game, [first, second]);
    expect(first.hp).toBeLessThan(first.maxHp);
    expect(second.hp).toBe(second.maxHp);
    unlockOnly(game, 'double-hit');
    const nextFirst = makeEnemy(game, 'next-first', { offset: 2 });
    const nextSecond = makeEnemy(game, 'next-second', { offset: 3 });
    fireOnce(game, [nextFirst, nextSecond]);
    expect(nextFirst.hp).toBeLessThan(nextFirst.maxHp);
    expect(nextSecond.hp).toBeLessThan(nextSecond.maxHp);
  });

  it('Critical Chance and Critical Damage increase damage on critical hits', () => {
    const normal = hitDamage({ seed: 'crit-compare' });
    const critGame = createGame('crit-compare');
    unlockOnly(critGame, ['crit-chance', 'crit-damage']);
    critGame.random.next = () => 0; // always roll a critical hit
    const enemy = makeEnemy(critGame, 'target');
    const before = enemy.hp;
    fireOnce(critGame, [enemy]);
    const critDamage = before - enemy.hp;
    expect(critDamage).toBeGreaterThan(normal * 2);
    expect(critGame.snapshot().effects.some((effect) => effect.color === '#ffeb3b')).toBe(true);
  });

  it('First Strike, Execute, Giant Slayer and Swarm Slayer modify damage by condition', () => {
    const base = hitDamage({ seed: 'damage-conditions' });
    expect(hitDamage({ upgradeId: 'first-strike', seed: 'damage-conditions' })).toBeGreaterThan(
      base,
    );
    const executeBase = hitDamage({ hpRatio: 0.2, seed: 'damage-conditions' });
    expect(
      hitDamage({ upgradeId: 'execute', hpRatio: 0.2, seed: 'damage-conditions' }),
    ).toBeGreaterThan(executeBase);
    const tankBase = hitDamage({ archetype: CharacterArchetype.TANK, seed: 'damage-conditions' });
    expect(
      hitDamage({
        upgradeId: 'giant-slayer',
        archetype: CharacterArchetype.TANK,
        seed: 'damage-conditions',
      }),
    ).toBeGreaterThan(tankBase);
    expect(hitDamage({ upgradeId: 'swarm-slayer', seed: 'damage-conditions' })).toBeGreaterThan(
      base,
    );
    // Non-matching archetype does not get the slayer bonus.
    expect(
      hitDamage({
        upgradeId: 'swarm-slayer',
        archetype: CharacterArchetype.TANK,
        seed: 'damage-conditions',
      }),
    ).toBe(tankBase);
  });

  it('Life Steal heals on every hit, Regen heals over time, and Bloodlust heals on kills', () => {
    const lifeGame = createGame('healing-upgrades');
    lifeGame.player.takeDamage(50);
    unlockOnly(lifeGame, 'lifesteal');
    const hpBeforeHit = lifeGame.player.hp;
    fireOnce(lifeGame, [makeEnemy(lifeGame, 'target')]);
    expect(lifeGame.player.hp).toBe(hpBeforeHit + 1);

    const regenGame = createGame('regen-upgrade');
    regenGame.player.takeDamage(50);
    unlockOnly(regenGame, 'regen');
    regenGame.enemies = [];
    const hpBeforeRegen = regenGame.player.hp;
    regenGame.update(1);
    expect(regenGame.player.hp).toBeCloseTo(hpBeforeRegen + 0.5, 5);

    const bloodlustGame = createGame('bloodlust-upgrade');
    bloodlustGame.player.takeDamage(50);
    unlockOnly(bloodlustGame, 'bloodlust');
    const hpBeforeKill = bloodlustGame.player.hp;
    const victim = makeEnemy(bloodlustGame, 'victim', { hp: 1, maxHp: 100 });
    bloodlustGame.enemies = [victim];
    bloodlustGame.update(FIXED_TIMESTEP_SECONDS);
    expect(bloodlustGame.kills).toBe(1);
    expect(bloodlustGame.player.hp).toBe(hpBeforeKill + 5);
  });

  it('Armor reduces contact damage and Dodge can avoid it entirely', () => {
    const baseline = contactSetup('armor-compare');
    const baselineHp = baseline.game.player.hp;
    baseline.game.resolveContactCombat();
    const baselineDamage = baselineHp - baseline.game.player.hp;
    expect(baselineDamage).toBeGreaterThan(0);

    const armored = contactSetup('armor-compare');
    unlockOnly(armored.game, 'armor');
    const armoredHp = armored.game.player.hp;
    armored.game.resolveContactCombat();
    const armoredDamage = armoredHp - armored.game.player.hp;
    expect(armoredDamage).toBeLessThan(baselineDamage);
    expect(armoredDamage).toBeCloseTo(baselineDamage * 0.92, 0);

    const dodgy = contactSetup('dodge-upgrade');
    unlockOnly(dodgy.game, 'dodge');
    dodgy.game.random.next = () => 0; // always dodge
    const dodgyHp = dodgy.game.player.hp;
    dodgy.game.resolveContactCombat();
    expect(dodgy.game.player.hp).toBe(dodgyHp);
    expect(dodgy.game.contactAttacks).toHaveLength(0);
  });

  it('Thorns damages enemies that hit the player and records blood', () => {
    const { game, enemy } = contactSetup('thorns-upgrade');
    unlockOnly(game, 'thorns');
    const enemyHp = enemy.hp;
    game.resolveContactCombat();
    expect(enemy.hp).toBeLessThan(enemyHp);
    expect(game.contactAttacks).toHaveLength(1);
    expect(game.snapshot().effects.some((effect) => effect.type === 'blood')).toBe(true);
  });

  it('XP Gain increases XP awarded for defeated enemies', () => {
    const game = createGame('xp-gain-upgrade');
    unlockOnly(game, 'xp-gain');
    const victim = makeEnemy(game, 'victim', { hp: 1, maxHp: 100 });
    game.enemies = [victim];
    game.update(FIXED_TIMESTEP_SECONDS);
    expect(game.kills).toBe(1);
    // Base XP at level 1 is 10; +15% -> 11.5 rounded to 12.
    expect(game.progression.xp).toBe(12);
  });
});
