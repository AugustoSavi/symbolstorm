import { describe, expect, it, vi } from 'vitest';
import { GameEngine, FIXED_TIMESTEP_SECONDS } from '../../src/application/game/Game.js';
import { Renderer } from '../../src/application/renderer.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { TouchGesture } from '../../src/presentation/input/touchGesture.js';

describe('gesture, simulation and rendering integration', () => {
  it('moves visually right from an arbitrary touch origin, stops on release, and renders after resize', () => {
    const game = new GameEngine({ random: new RandomProviderImpl('touch-render') });
    game.startRun({ seed: 'touch-render' });
    game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
    const context = {
      scale: vi.fn(),
      clearRect: vi.fn(),
      fillText: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      stroke: vi.fn(),
    };
    const canvas = { style: {}, getContext: () => context };
    const renderer = new Renderer(canvas);
    renderer.setup(320, 568, 2);
    const initial = game.snapshot().player;
    const gesture = new TouchGesture();
    gesture.start(7, 42, 500);
    game.input = gesture.move(7, 102, 500);
    game.update(FIXED_TIMESTEP_SECONDS);
    const moved = game.snapshot().player;
    const before = renderer.toScreen(initial.x, initial.y);
    const after = renderer.toScreen(moved.x, moved.y);
    expect(after.x).toBeGreaterThan(before.x);
    expect(after.y).toBeCloseTo(before.y);

    game.input = gesture.end(7);
    game.update(FIXED_TIMESTEP_SECONDS);
    const stopped = game.snapshot();
    expect(stopped.player.x).toBeCloseTo(moved.x);
    expect(stopped.player.y).toBeCloseTo(moved.y);
    renderer.setup(568, 320, 2);
    renderer.render(stopped, 568, 320);
    expect(canvas.width).toBe(1136);
    expect(canvas.height).toBe(640);
    expect(context.fillText).toHaveBeenCalledWith('@', 284, 160);
  });
});
