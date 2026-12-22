import { describe, expect, it, vi } from 'vitest';
import { Renderer } from '../../src/application/renderer.js';

function canvasMock() {
  const ctx = {
    currentScale: 1,
    scale(x) {
      this.currentScale *= x;
    },
    clearRect: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    stroke: vi.fn(),
  };
  let width = 0;
  let height = 0;
  return {
    ctx,
    style: {},
    get width() {
      return width;
    },
    set width(value) {
      width = value;
      ctx.currentScale = 1;
    },
    get height() {
      return height;
    },
    set height(value) {
      height = value;
      ctx.currentScale = 1;
    },
    getContext: () => ctx,
  };
}

describe('responsive canvas', () => {
  it('uses CSS dimensions for drawing and scales the backing store once per setup', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    renderer.setup(375, 667, 2);
    expect(canvas.style).toEqual({ width: '375px', height: '667px' });
    expect([canvas.width, canvas.height, renderer.scale]).toEqual([750, 1334, 2]);
    expect(canvas.ctx.currentScale).toBe(2);
    renderer.render({ player: { x: 30, y: 24, symbol: '@' } }, 375, 667);
    expect(canvas.ctx.clearRect).toHaveBeenCalledWith(0, 0, 375, 667);
    expect(canvas.ctx.fillText).toHaveBeenCalledWith('@', 187.5, 333.5);

    renderer.setup(667, 375, 3);
    expect([canvas.width, canvas.height, canvas.ctx.currentScale]).toEqual([2001, 1125, 3]);
    expect(canvas.style).toEqual({ width: '667px', height: '375px' });
    renderer.setup(667, 375, 3);
    expect(canvas.ctx.currentScale).toBe(3);
    renderer.setup(300, 200, 1.25);
    expect([canvas.width, canvas.height, canvas.ctx.currentScale]).toEqual([375, 250, 1.25]);
  });

  it('rejects invalid dimensions and pixel ratios', () => {
    const renderer = new Renderer(canvasMock());
    expect(() => renderer.setup(-1, 200, 1)).toThrow(RangeError);
    expect(() => renderer.setup(100, NaN, 1)).toThrow(RangeError);
    expect(() => renderer.setup(100, 200, 0)).toThrow(RangeError);
  });
});

describe('terrain viewport culling', () => {
  it.each([
    [2, 3, 100, 70],
    [120.25, 98.75, 375, 667],
    [255, 255, 640, 360],
    [140, 130, 801, 601],
  ])('includes every tile in the padded viewport at camera (%s, %s)', (px, py, width, height) => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    const worldWidth = 256;
    const worldHeight = 256;
    const tiles = [];
    renderer.drawTile = (_symbol, x, y) => tiles.push(`${x},${y}`);
    renderer.render(
      {
        player: { x: px, y: py, symbol: '@' },
        world: {
          width: worldWidth,
          height: worldHeight,
          terrain: Array(worldWidth * worldHeight).fill('floor'),
        },
      },
      width,
      height,
    );
    const actual = new Set(tiles);
    const expected = new Set();
    for (let y = 0; y < worldHeight; y++) {
      for (let x = 0; x < worldWidth; x++) {
        const screen = renderer.toScreen(x, y);
        if (
          screen.x >= -16 &&
          screen.x <= width + 16 &&
          screen.y >= -16 &&
          screen.y <= height + 16
        ) {
          expected.add(`${x},${y}`);
        }
      }
    }
    expect(actual).toEqual(expected);
    expect(tiles.length).toBeLessThan((worldWidth * worldHeight) / 2);
  });

  it('does not read offscreen terrain on a large map', () => {
    let reads = 0;
    const terrain = new Proxy([], {
      get(target, property) {
        if (typeof property === 'string' && /^\d+$/.test(property)) reads++;
        return Reflect.get(target, property);
      },
    });
    const renderer = new Renderer(canvasMock());
    renderer.render(
      {
        player: { x: 5000, y: 5000, symbol: '@' },
        world: { width: 10000, height: 10000, terrain },
      },
      320,
      240,
    );
    expect(reads).toBeGreaterThan(0);
    expect(reads).toBeLessThan(2000);
  });
});

describe('mini life bar above enemies', () => {
  it('draws a track and a fill proportional to the hp ratio', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    renderer.drawMiniLifeBar(5, 5, 0.5);
    expect(canvas.ctx.fillRect).toHaveBeenCalledTimes(2);
    expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(1, -12, 61, 24, 3);
    expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(2, -12, 61, 12, 3);
  });

  it('draws a full-width fill at ratio 1 and a zero-width fill at ratio 0', () => {
    const full = canvasMock();
    new Renderer(full).drawMiniLifeBar(5, 5, 1);
    expect(full.ctx.fillRect).toHaveBeenNthCalledWith(2, -12, 61, 24, 3);
    const zero = canvasMock();
    new Renderer(zero).drawMiniLifeBar(5, 5, 0);
    expect(zero.ctx.fillRect).toHaveBeenNthCalledWith(2, -12, 61, 0, 3);
  });

  it('throws on a non-finite ratio', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    expect(() => renderer.drawMiniLifeBar(5, 5, NaN)).toThrow(TypeError);
  });

  it('render draws a mini life bar above each enemy from snapshot hp/maxHp', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    renderer.render(
      {
        player: { x: 5, y: 5, symbol: '@' },
        enemies: [
          { x: 5, y: 5, symbol: 'o', hp: 3, maxHp: 6, archetype: 'swarm' },
          { x: 8, y: 2, symbol: ',', hp: 1, maxHp: 4, archetype: 'runner' },
        ],
      },
      320,
      240,
    );
    // Two enemies -> two track rects (full width) and two fill rects (proportional).
    const trackCalls = canvas.ctx.fillRect.mock.calls.filter((c) => c[2] === 24);
    const fillCalls = canvas.ctx.fillRect.mock.calls.filter((c) => c[2] < 24);
    expect(trackCalls).toHaveLength(2);
    expect(fillCalls).toHaveLength(2);
    expect(fillCalls.map((c) => c[2])).toEqual([12, 6]);
  });
});

describe('mini life bar above player', () => {
  it('render draws a mini life bar above the player from snapshot hp/maxHp', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    const player = Object.freeze({ x: 5, y: 5, symbol: '@', hp: 30, maxHp: 60 });
    renderer.render({ player, enemies: [] }, 320, 240);
    const { x, y } = renderer.toScreen(player.x, player.y);
    const barY = y - 16 - 3;
    expect(canvas.ctx.fillRect).toHaveBeenCalledTimes(2);
    expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(1, x - 12, barY, 24, 3);
    expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(2, x - 12, barY, 12, 3);
  });

  it('clamps the player life bar fill at full and empty health', () => {
    const full = canvasMock();
    new Renderer(full).render(
      { player: { x: 5, y: 5, symbol: '@', hp: 120, maxHp: 100 }, enemies: [] },
      320,
      240,
    );
    expect(full.ctx.fillRect).toHaveBeenNthCalledWith(2, 148, 101, 24, 3);

    const empty = canvasMock();
    new Renderer(empty).render(
      { player: { x: 5, y: 5, symbol: '@', hp: 0, maxHp: 100 }, enemies: [] },
      320,
      240,
    );
    expect(empty.ctx.fillRect).toHaveBeenNthCalledWith(2, 148, 101, 0, 3);
  });

  it('skips the player life bar when hp or maxHp is missing or invalid', () => {
    for (const stats of [
      {},
      { hp: 5 },
      { maxHp: 10 },
      { hp: 5, maxHp: 0 },
      { hp: 5, maxHp: -1 },
      { hp: NaN, maxHp: 10 },
    ]) {
      const canvas = canvasMock();
      new Renderer(canvas).render(
        { player: { x: 5, y: 5, symbol: '@', ...stats }, enemies: [] },
        320,
        240,
      );
      expect(canvas.ctx.fillRect).not.toHaveBeenCalled();
    }
  });
});

describe('ASCII and Unicode entity glyph rendering', () => {
  it('keeps legacy ASCII coordinates and monospace font unchanged', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    const { x, y } = renderer.toScreen(5, 5);
    renderer.drawEntity('@', 5, 5, '#ffffff', 16);
    expect(canvas.ctx.fillText).toHaveBeenCalledWith('@', x, y);
    expect(canvas.ctx.font).toBe('16px monospace');
    expect(canvas.ctx.textAlign).toBe('start');
  });

  it('centers narrow Unicode glyphs over one cell using a symbol fallback font', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    const drawn = [];
    canvas.ctx.fillText = vi.fn(function (text, x, y) {
      drawn.push({ text, x, y, font: this.font, textAlign: this.textAlign });
    });
    const { x, y } = renderer.toScreen(5, 5);
    renderer.drawEntity('☥', 5, 5, '#ffffff', 16);
    expect(drawn).toHaveLength(1);
    expect(drawn[0].text).toBe('☥');
    expect(drawn[0].x).toBeCloseTo(x + 16 * 0.3, 10);
    expect(drawn[0].y).toBe(y);
    expect(drawn[0].font).toContain('DejaVu Sans Mono');
    expect(drawn[0].font).toContain('Noto Sans Symbols 2');
    expect(drawn[0].textAlign).toBe('center');
    // Alignment resets so terrain and ASCII glyphs render normally afterwards.
    expect(canvas.ctx.textAlign).toBe('start');
  });

  it('centers wide Unicode glyphs over two cells', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    const drawn = [];
    canvas.ctx.fillText = vi.fn(function (text, x, y) {
      drawn.push({ text, x, y, textAlign: this.textAlign });
    });
    const { x, y } = renderer.toScreen(5, 5);
    renderer.drawEntity('漢', 5, 5, '#ffffff', 16);
    expect(drawn[0]).toMatchObject({ text: '漢', textAlign: 'center' });
    expect(drawn[0].x).toBeCloseTo(x + 16 * 0.6, 10);
    expect(drawn[0].y).toBe(y);
  });

  it('renders Unicode player and enemy glyphs through render()', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    renderer.render(
      {
        player: { x: 5, y: 5, symbol: 'Ω' },
        enemies: [{ x: 6, y: 5, symbol: '§', hp: 2, maxHp: 4, archetype: 'swarm' }],
        world: null,
      },
      320,
      240,
    );
    const calls = canvas.ctx.fillText.mock.calls;
    expect(calls.some((call) => call[0] === 'Ω')).toBe(true);
    expect(calls.some((call) => call[0] === '§')).toBe(true);
  });
});

describe('transient attack effects', () => {
  it('draws an expanding ring for snapshot effects that have not expired', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    renderer.render(
      {
        player: null,
        enemies: [],
        world: null,
        time: 0.1,
        kills: 0,
        running: true,
        gameOver: false,
        effects: [{ x: 5, y: 5, t: 0 }],
      },
      320,
      240,
    );
    expect(canvas.ctx.arc).toHaveBeenCalledTimes(1);
    expect(canvas.ctx.stroke).toHaveBeenCalledTimes(1);
    // radius = 4 + progress * 14, progress = 0.1 / 0.2 = 0.5 -> 11
    expect(canvas.ctx.arc).toHaveBeenCalledWith(
      expect.any(Number),
      expect.any(Number),
      11,
      0,
      Math.PI * 2,
    );
  });

  it('skips effects that have expired', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    renderer.render(
      {
        player: null,
        enemies: [],
        world: null,
        time: 1,
        kills: 0,
        running: true,
        gameOver: false,
        effects: [{ x: 5, y: 5, t: 0 }],
      },
      320,
      240,
    );
    expect(canvas.ctx.arc).not.toHaveBeenCalled();
  });
});

describe('weapon effect animations', () => {
  it('draws a projectile glyph travelling to its target with a trail', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    renderer.render(
      {
        player: null,
        enemies: [],
        world: null,
        time: 0.1,
        effects: [
          {
            type: 'projectile',
            x: 0,
            y: 0,
            targetX: 10,
            targetY: 0,
            symbol: '*',
            color: '#ffd54f',
            t: 0,
            duration: 0.2,
          },
        ],
      },
      320,
      240,
    );
    const { x, y } = renderer.toScreen(5, 0);
    expect(canvas.ctx.fillText).toHaveBeenCalledWith('*', x, y);
    // Three fading trail segments behind the projectile.
    expect(canvas.ctx.fillRect).toHaveBeenCalledTimes(3);
  });

  it('draws a red blood splatter on non-projectile hits', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    renderer.render(
      {
        player: null,
        enemies: [],
        world: null,
        time: 0.15,
        effects: [{ type: 'blood', x: 5, y: 5, color: '#e53935', t: 0, duration: 0.3 }],
      },
      320,
      240,
    );
    // Six droplets plus the central splat.
    expect(canvas.ctx.fillRect).toHaveBeenCalledTimes(7);
    expect(String(canvas.ctx.fillStyle)).toContain('rgba(198, 40, 40');
  });

  it('waits until its start time before drawing a delayed blood splatter', () => {
    const canvas = canvasMock();
    const renderer = new Renderer(canvas);
    renderer.render(
      {
        player: null,
        enemies: [],
        world: null,
        time: 0.1,
        effects: [{ type: 'blood', x: 5, y: 5, color: '#e53935', t: 0.2, duration: 0.3 }],
      },
      320,
      240,
    );
    expect(canvas.ctx.fillRect).not.toHaveBeenCalled();
  });
});
