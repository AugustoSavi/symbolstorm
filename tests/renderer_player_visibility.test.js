/**
 * @vitest
 * Integration test: guards against regressions where the main character
 * or enemies are culled even though they are inside the visible camera view.
 *
 * This test catches the bug where the player '@' symbol was never rendered
 * to the canvas despite the player existing in the game state.
 */
globalThis.window = { devicePixelRatio: 1 };

import { describe, it, expect } from 'vitest';
import { GameEngine, FIXED_TIMESTEP_SECONDS } from '../src/application/game/Game.js';
import { Renderer } from '../src/application/renderer.js';
import { RandomProviderImpl } from '../src/infrastructure/random/RandomProvider.js';
import { ENEMY_CATALOG } from '../src/domain/character/EnemyCatalog.js';
import { getGlyphEncoding } from '../src/domain/glyph/index.js';

class MockCanvas {
  constructor() {
    this.width = 800;
    this.height = 600;
    this.style = {};
    this.fillTextCalls = [];
    this.fillRectCalls = [];
    this.ctx = {
      fillStyle: '',
      font: '',
      clearRect: () => {},
      fillText: (text, x, y) => this.fillTextCalls.push({ text, x, y }),
      fillRect: (x, y, w, h) => this.fillRectCalls.push({ x, y, w, h }),
      beginPath: () => {},
      arc: () => {},
      stroke: () => {},
      scale: () => {},
    };
  }
  getContext() {
    return this.ctx;
  }
}

describe('Renderer player & enemy visibility regression guard', () => {
  it('draws the player symbol', () => {
    const random = new RandomProviderImpl('player-visible');
    const game = new GameEngine({ random });
    game.startRun({ seed: 'player-visible' });

    const options = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(options[0]);

    for (let i = 0; i < 5; i++) {
      game.input = { x: 1, y: 0 };
      game.update(FIXED_TIMESTEP_SECONDS);
    }

    const snapshot = game.snapshot();
    expect(snapshot.player).not.toBeNull();
    expect(snapshot.player.symbol).toBe('@');

    const canvas = new MockCanvas();
    const renderer = new Renderer(canvas);
    renderer.setup(800, 600);
    renderer.render(snapshot, 800, 600);

    const playerCalls = canvas.fillTextCalls.filter((c) => c.text === '@');
    expect(playerCalls.length).toBeGreaterThan(0);
  });

  it('draws enemies that are near the player', () => {
    const random = new RandomProviderImpl('enemy-visible');
    const game = new GameEngine({ random });
    game.startRun({ seed: 'enemy-visible' });

    const options = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(options[0]);

    for (let i = 0; i < 30; i++) {
      game.input = { x: 1, y: 0 };
      game.update(FIXED_TIMESTEP_SECONDS);
    }

    const snapshot = game.snapshot();
    expect(snapshot.enemies.length).toBeGreaterThan(0);
    expect(snapshot.player).not.toBeNull();

    const canvas = new MockCanvas();
    const renderer = new Renderer(canvas);
    renderer.setup(800, 600);
    renderer.render(snapshot, 800, 600);

    const enemySymbols = new Set(snapshot.enemies.map((e) => e.symbol));
    const drawnEnemyCalls = canvas.fillTextCalls.filter((c) => enemySymbols.has(c.text));
    expect(drawnEnemyCalls.length).toBeGreaterThan(0);
  });

  it('draws the selected Unicode character and a Unicode enemy near the player', () => {
    const random = new RandomProviderImpl('unicode-visible');
    const game = new GameEngine({ random });
    game.startRun({ seed: 'unicode-visible', character: 'oracle' });
    const options = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(options[0]);

    const unicodeType = ENEMY_CATALOG.find((entry) => getGlyphEncoding(entry.symbol) === 'unicode');
    expect(unicodeType).toBeDefined();
    const enemy = game.spawner.createSpawnedEnemy(game, unicodeType, {
      x: Math.floor(game.player.x) + 1,
      y: Math.floor(game.player.y),
    });
    expect(enemy.glyph.encoding).toBe('unicode');

    const snapshot = game.snapshot();
    expect(snapshot.player.symbol).toBe('Ω');
    expect(snapshot.enemies.map((entry) => entry.symbol)).toContain(unicodeType.symbol);

    const canvas = new MockCanvas();
    const renderer = new Renderer(canvas);
    renderer.setup(800, 600);
    renderer.render(snapshot, 800, 600);

    const playerCalls = canvas.fillTextCalls.filter((call) => call.text === 'Ω');
    expect(playerCalls.length).toBeGreaterThan(0);
    const enemyCalls = canvas.fillTextCalls.filter((call) => call.text === unicodeType.symbol);
    expect(enemyCalls.length).toBeGreaterThan(0);
  });

  it('draws a proportional mini life bar above the player from snapshot hp/maxHp', () => {
    const random = new RandomProviderImpl('player-health-bar');
    const game = new GameEngine({ random });
    game.startRun({ seed: 'player-health-bar' });
    const options = game.generateStartingWeaponOptions();
    game.selectStartingWeapon(options[0]);

    game.player.takeDamage(game.player.maxHp * 0.4);
    const snapshot = game.snapshot();
    expect(snapshot.player.maxHp).toBeGreaterThan(0);
    expect(snapshot.player.hp).toBeGreaterThan(0);
    expect(snapshot.player.hp).toBeLessThan(snapshot.player.maxHp);
    const beforeRender = JSON.stringify(snapshot);

    const canvas = new MockCanvas();
    const renderer = new Renderer(canvas);
    renderer.setup(800, 600);
    renderer.render(snapshot, 800, 600);

    const { x, y } = renderer.toScreen(snapshot.player.x, snapshot.player.y);
    const barY = y - 16 - 3;
    const ratio = snapshot.player.hp / snapshot.player.maxHp;
    const expectedFill = Math.round(24 * Math.min(1, Math.max(0, ratio)));
    expect(canvas.fillRectCalls).toContainEqual({ x: x - 12, y: barY, w: 24, h: 3 });
    expect(canvas.fillRectCalls).toContainEqual({ x: x - 12, y: barY, w: expectedFill, h: 3 });
    expect(JSON.stringify(snapshot)).toBe(beforeRender);
  });
});
