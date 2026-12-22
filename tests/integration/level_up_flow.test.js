import { describe, expect, it, vi } from 'vitest';
import { GameEngine, FIXED_TIMESTEP_SECONDS } from '../../src/application/game/Game.js';
import { CharacterArchetype, createEnemy } from '../../src/domain/character/Character.js';
import { createGlyph } from '../../src/domain/glyph/index.js';
import { ProgressionState, UPGRADE_CATALOG } from '../../src/domain/progression/Progression.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

function createGame(seed = 'level-up') {
  const game = new GameEngine({ random: new RandomProviderImpl(seed) });
  game.startRun({ seed, width: 64, height: 64 });
  game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
  game.weapons[0].baseDamage = 100;
  return game;
}

function createTestEnemy(game, id, offset = 0) {
  return createEnemy({
    id,
    glyph: createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 }),
    archetype: CharacterArchetype.SWARM,
    x: game.player.x + offset,
    y: game.player.y,
  });
}

// Leave one possible upgrade to exercise each effect independently of the draw.
function offerOnly(game, id) {
  for (const def of UPGRADE_CATALOG) {
    if (def.id !== id) game.progression.upgrades.set(def.id, def.maxStacks);
  }
  game.progression.addXp(100);
  expect(game.getLevelUpOffers().map((offer) => offer.id)).toEqual([id]);
}

describe('level-up integration', () => {
  it('awards scaled XP for real defeats across level-ups', () => {
    const game = createGame();
    // Exclude the XP Gain upgrade so the base XP schedule is asserted.
    game.progression.upgrades.set('xp-gain', 5);
    game.world.spawnRegions = [];

    function defeatEnemy(id) {
      // Wait for the weapon cooldown using normal fixed simulation updates.
      for (let tick = 0; tick < 120 && !game.weapons[0].canAttack(game.time); tick++) {
        game.update(FIXED_TIMESTEP_SECONDS);
      }
      expect(game.weapons[0].canAttack(game.time)).toBe(true);
      const enemy = createTestEnemy(game, id, 2);
      game.enemies.push(enemy);
      game.update(FIXED_TIMESTEP_SECONDS);
      expect(enemy.isAlive()).toBe(false);
      expect(game.enemies).not.toContain(enemy);
    }

    for (let kill = 1; kill <= 9; kill++) {
      defeatEnemy(`level-1-${kill}`);
      expect(game.kills).toBe(kill);
      expect(game.progression.level).toBe(1);
      expect(game.progression.xp).toBe(kill * 10);
    }

    defeatEnemy('level-1-10');
    expect(game.kills).toBe(10);
    expect(game.progression.level).toBe(2);
    expect(game.progression.xp).toBe(0);
    expect(game.progression.pendingLevelUps).toBe(1);
    expect(game.running).toBe(false);
    expect(game.selectLevelUpUpgrade(game.getLevelUpOffers()[0].id).applied).toBe(true);
    expect(game.running).toBe(true);

    for (let kill = 1; kill <= 8; kill++) {
      defeatEnemy(`level-2-${kill}`);
      expect(game.kills).toBe(10 + kill);
      expect(game.progression.level).toBe(2);
      expect(game.progression.xp).toBe(kill * 15);
    }

    defeatEnemy('level-2-9');
    expect(game.kills).toBe(19);
    expect(game.progression.level).toBe(3);
    expect(game.progression.xp).toBe(10);
    expect(game.progression.pendingLevelUps).toBe(1);
    expect(game.running).toBe(false);
    expect(game.selectLevelUpUpgrade(game.getLevelUpOffers()[0].id).applied).toBe(true);
    expect(game.running).toBe(true);

    defeatEnemy('level-3-1');
    expect(game.kills).toBe(20);
    expect(game.progression.level).toBe(3);
    expect(game.progression.xp).toBe(30);
  });

  it('pauses immediately after a real kill grants enough XP and resumes after a choice', () => {
    const game = createGame();
    game.progression.addXp(90);
    game.enemies.push(createTestEnemy(game, 'target', 2));
    game.update(FIXED_TIMESTEP_SECONDS);

    expect(game.kills).toBe(1);
    expect(game.progression.level).toBe(2);
    expect(game.progression.pendingLevelUps).toBe(1);
    expect(game.running).toBe(false);
    const time = game.time;
    const x = game.player.x;
    game.input = { x: 1, y: 0 };
    game.update(FIXED_TIMESTEP_SECONDS);
    expect(game.time).toBe(time);
    expect(game.player.x).toBe(x);

    const offers = game.getLevelUpOffers();
    expect(offers).toHaveLength(3);
    expect(game.selectLevelUpUpgrade(offers[0].id).applied).toBe(true);
    expect(game.running).toBe(true);
    game.update(FIXED_TIMESTEP_SECONDS);
    expect(game.time).toBeGreaterThan(time);
    expect(game.player.x).toBeGreaterThan(x);
  });

  it('draws deterministic, stable offers and processes multiple choices without accepting invalid IDs', () => {
    const a = createGame('same-seed');
    const b = createGame('same-seed');
    for (const game of [a, b]) game.progression.addXp(300);
    a.update();
    b.update();
    const first = a.getLevelUpOffers();
    expect(first).toEqual(b.getLevelUpOffers());
    const initialIds = first.map((offer) => offer.id);
    expect(new Set(initialIds).size).toBe(3);
    first[0].effect.value = 999;
    expect(a.getLevelUpOffers()[0].effect.value).not.toBe(999);
    expect(a.selectLevelUpUpgrade('not-offered').applied).toBe(false);
    expect(a.progression.pendingLevelUps).toBe(2);
    a.resume();
    expect(a.running).toBe(false);
    const originalWeapon = a.weapons[0];
    a.selectStartingWeapon(null);
    expect(a.weapons[0]).toBe(originalWeapon);
    expect(a.running).toBe(false);

    expect(a.selectLevelUpUpgrade(initialIds[0]).applied).toBe(true);
    expect(b.selectLevelUpUpgrade(initialIds[0]).applied).toBe(true);
    expect(a.progression.pendingLevelUps).toBe(1);
    expect(a.running).toBe(false);
    expect(a.getLevelUpOffers()).toEqual(b.getLevelUpOffers());
    expect(a.selectLevelUpUpgrade(a.getLevelUpOffers()[0].id).applied).toBe(true);
    expect(a.progression.pendingLevelUps).toBe(0);
    expect(a.getLevelUpOffers()).toEqual([]);
    expect(a.running).toBe(true);
  });

  it('applies damage to the weapon used by combat', () => {
    const game = createGame();
    const enemy = createTestEnemy(game, 'target', 2);
    enemy.hp = enemy.maxHp = 1000;
    game.enemies = [enemy];
    game.updateWeapons(0);
    const firstDamage = 1000 - enemy.hp;
    offerOnly(game, 'damage-up');
    expect(game.selectLevelUpUpgrade('damage-up')).toMatchObject({ applied: true, stacks: 1 });
    expect(game.weapons[0].baseDamage).toBeCloseTo(110);
    enemy.hp = 1000;
    game.time += game.weapons[0].cooldown;
    game.updateWeapons(0);
    expect(1000 - enemy.hp).toBeGreaterThan(firstDamage);
  });

  it('applies speed to real movement', () => {
    const game = createGame();
    const speed = game.player.getDerivedStats().speed;
    offerOnly(game, 'speed-up');
    expect(game.selectLevelUpUpgrade('speed-up').applied).toBe(true);
    expect(game.player.getDerivedStats().speed).toBeCloseTo(speed * 1.08);
    const x = game.player.x;
    game.input = { x: 1, y: 0 };
    game.update(FIXED_TIMESTEP_SECONDS);
    expect(game.player.x - x).toBeCloseTo(speed * 1.08 * FIXED_TIMESTEP_SECONDS);
  });

  it('increases maximum and current HP without exceeding the maximum', () => {
    const game = createGame();
    game.player.takeDamage(10);
    const hp = game.player.hp;
    const maxHp = game.player.maxHp;
    offerOnly(game, 'hp-up');
    expect(game.selectLevelUpUpgrade('hp-up').applied).toBe(true);
    expect(game.player.maxHp).toBe(maxHp + 20);
    expect(game.player.hp).toBe(hp + 20);
    expect(game.player.hp).toBeLessThanOrEqual(game.player.maxHp);
  });

  it('applies cooldown reduction to weapon attack scheduling', () => {
    const game = createGame();
    const weapon = game.weapons[0];
    const cooldown = weapon.cooldown;
    weapon.tryAttack(0);
    offerOnly(game, 'cooldown-down');
    expect(game.selectLevelUpUpgrade('cooldown-down').applied).toBe(true);
    expect(weapon.cooldown).toBeCloseTo(cooldown * 0.9);
    expect(weapon.canAttack(cooldown * 0.89)).toBe(false);
    expect(weapon.canAttack(cooldown * 0.95)).toBe(true);
  });

  it('enforces caps and discards remaining choices when all upgrades are exhausted', () => {
    const game = createGame();
    for (const def of UPGRADE_CATALOG) game.progression.upgrades.set(def.id, def.maxStacks);
    game.progression.upgrades.set('hp-up', 4);
    game.progression.addXp(300);
    game.update();
    expect(game.getLevelUpOffers().map((offer) => offer.id)).toEqual(['hp-up']);
    expect(game.selectLevelUpUpgrade('hp-up')).toMatchObject({ applied: true, stacks: 5 });
    expect(game.progression.pendingLevelUps).toBe(0);
    expect(game.getLevelUpOffers()).toEqual([]);
    expect(game.running).toBe(true);
    expect(game.selectLevelUpUpgrade('hp-up').applied).toBe(false);
    expect(game.progression.upgrades.get('hp-up')).toBe(5);
  });

  it('applies every stack only up to the catalog limits even with excess levels', () => {
    const game = createGame();
    const weapon = game.weapons[0];
    const damage = weapon.baseDamage;
    const cooldown = weapon.cooldown;
    const speed = game.player.baseSpeed;
    const hp = game.player.maxHp;
    const maxChoices = UPGRADE_CATALOG.reduce((sum, def) => sum + def.maxStacks, 0);
    game.progression.pendingLevelUps = maxChoices;
    game.getLevelUpOffers();
    let choices = 0;
    while (game.progression.pendingLevelUps > 0) {
      const offers = game.getLevelUpOffers();
      expect(offers.length).toBeGreaterThan(0);
      expect(game.selectLevelUpUpgrade(offers[0].id).applied).toBe(true);
      choices += 1;
      expect(choices).toBeLessThanOrEqual(maxChoices);
    }
    expect(choices).toBe(maxChoices);
    expect(game.running).toBe(true);
    for (const def of UPGRADE_CATALOG) {
      expect(game.progression.upgrades.get(def.id)).toBe(def.maxStacks);
    }
    expect(weapon.baseDamage).toBeCloseTo(damage * 1.1 ** 5);
    expect(weapon.cooldown).toBeCloseTo(cooldown * 0.9 ** 3);
    expect(game.player.baseSpeed).toBeCloseTo(speed * 1.08 ** 5);
    expect(game.player.maxHp).toBe(hp + 100);
  });

  it('prioritizes simultaneous player death over a level-up and resets progression on restart', () => {
    const game = createGame();
    game.progression.addXp(90);
    game.player.hp = 1;
    game.world.spawnRegions = [];
    const randomDraw = vi.spyOn(game.random, 'int');
    game.enemies = [createTestEnemy(game, 'target'), createTestEnemy(game, 'attacker')];
    game.update(FIXED_TIMESTEP_SECONDS);
    expect(randomDraw).not.toHaveBeenCalled();
    expect(game.kills).toBe(1);
    expect(game.progression.level).toBe(2);
    expect(game.gameOver).toBe(true);
    expect(game.running).toBe(false);
    expect(game.getLevelUpOffers()).toEqual([]);
    expect(game.selectLevelUpUpgrade('hp-up').applied).toBe(false);
    game.resume();
    expect(game.running).toBe(false);

    game.restartGame('new-run');
    expect(game.progression.level).toBe(1);
    expect(game.progression.xp).toBe(0);
    expect(game.progression.pendingLevelUps).toBe(0);
    expect(game.progression.upgrades.size).toBe(0);
    expect(game.getLevelUpOffers()).toEqual([]);
    expect(game.running).toBe(false);
  });

  it('resets applied upgrades and entity stats on a new run', () => {
    const game = createGame();
    const speed = game.player.baseSpeed;
    offerOnly(game, 'speed-up');
    game.selectLevelUpUpgrade('speed-up');
    expect(game.player.baseSpeed).toBeCloseTo(speed * 1.08);
    game.startRun({ seed: 'fresh-run', width: 64, height: 64 });
    expect(game.progression.upgrades.size).toBe(0);
    expect(game.progression.level).toBe(1);
    expect(game.player.baseSpeed).toBe(speed);
    expect(game.weapons).toEqual([]);
    expect(game.running).toBe(false);
  });

  it('rejects invalid XP and threshold configurations without mutating progression', () => {
    const progression = new ProgressionState();
    for (const xp of [-1, NaN, Infinity]) expect(() => progression.addXp(xp)).toThrow(RangeError);
    for (const config of [{ baseXp: 0 }, { growth: 0.5 }, { growth: NaN }]) {
      expect(() => progression.addXp(100, config)).toThrow(RangeError);
    }
    expect(progression.xp).toBe(0);
    expect(progression.level).toBe(1);
  });
});
