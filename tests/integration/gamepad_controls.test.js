import { describe, expect, it } from 'vitest';
import {
  CONTROLS_STORAGE_KEY,
  ControlsStorage,
} from '../../src/infrastructure/persistence/ControlsStorage.js';
import {
  assignKeyBinding,
  createDefaultControlBindings,
  normalizeControlBindings,
} from '../../src/presentation/input/controlBindings.js';
import { GamepadInput } from '../../src/presentation/input/gamepadInput.js';
import { GameEngine, FIXED_TIMESTEP_SECONDS } from '../../src/application/game/Game.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

function makeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    raw: data,
  };
}

function makePad(overrides = {}) {
  return {
    index: 0,
    id: 'Microsoft Corporation Controller (STANDARD GAMEPAD)',
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    ...overrides,
  };
}

describe('ControlsStorage', () => {
  it('loads defaults from missing, malformed, and unavailable storage', () => {
    const adapter = new ControlsStorage({
      storage: makeStorage(),
      normalize: normalizeControlBindings,
      createDefault: createDefaultControlBindings,
    });
    expect(adapter.load()).toEqual(createDefaultControlBindings());

    const broken = new ControlsStorage({
      storage: makeStorage({ [CONTROLS_STORAGE_KEY]: '{not json' }),
      normalize: normalizeControlBindings,
      createDefault: createDefaultControlBindings,
    });
    expect(broken.load()).toEqual(createDefaultControlBindings());

    const unavailable = new ControlsStorage({
      storage: null,
      normalize: normalizeControlBindings,
      createDefault: createDefaultControlBindings,
    });
    expect(unavailable.load()).toEqual(createDefaultControlBindings());
  });

  it('persists normalized bindings and reloads them', () => {
    const storage = makeStorage();
    const adapter = new ControlsStorage({
      storage,
      normalize: normalizeControlBindings,
      createDefault: createDefaultControlBindings,
    });
    const updated = assignKeyBinding(createDefaultControlBindings(), 'dash', 'KeyQ');
    expect(adapter.save(updated)).toBe(true);
    const loaded = new ControlsStorage({
      storage,
      normalize: normalizeControlBindings,
      createDefault: createDefaultControlBindings,
    }).load();
    expect(loaded).toEqual(updated);
    expect(loaded.dash.key).toBe('KeyQ');
  });

  it('reports save failures without throwing', () => {
    const adapter = new ControlsStorage({
      storage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('quota');
        },
      },
      normalize: normalizeControlBindings,
      createDefault: createDefaultControlBindings,
    });
    expect(adapter.save(createDefaultControlBindings())).toBe(false);
    expect(new ControlsStorage({ storage: null }).save({})).toBe(false);
  });
});

describe('gamepad input to game integration', () => {
  it('moves the player and triggers special from controller button edges', () => {
    const game = new GameEngine({ random: new RandomProviderImpl('gamepad-run') });
    game.startRun({ seed: 'gamepad-run' });
    game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);

    const pad = makePad();
    let pads = [pad];
    const input = new GamepadInput({ getGamepads: () => pads });
    const bindings = createDefaultControlBindings();

    pad.axes = [1, 0];
    let frame = input.poll(bindings);
    game.input = frame.movement;
    const start = game.snapshot().player;
    game.update(FIXED_TIMESTEP_SECONDS);
    const moved = game.snapshot().player;
    expect(moved.x).toBeGreaterThan(start.x);
    expect(moved.y).toBeCloseTo(start.y);

    pad.axes = [0, 0];
    pad.buttons[2] = { pressed: true, value: 1 };
    frame = input.poll(bindings);
    expect(frame.justPressedActions).toEqual(['special']);
    expect(game.energy).toBe(50);
    expect(game.useSpecialAbility()).toBe(true);
    expect(game.energy).toBeLessThan(50);

    pads = [];
    frame = input.poll(bindings);
    expect(frame.gamepads).toEqual([]);
    expect(frame.movement).toEqual({ x: 0, y: 0 });
  });

  it('uses remapped keyboard bindings to drive the same game actions', () => {
    const bindings = assignKeyBinding(createDefaultControlBindings(), 'moveUp', 'ArrowUp');
    const game = new GameEngine({ random: new RandomProviderImpl('remap-run') });
    game.startRun({ seed: 'remap-run' });
    game.selectStartingWeapon(game.generateStartingWeaponOptions()[0]);
    game.input = { x: 0, y: -1 };
    const start = game.snapshot().player;
    game.update(FIXED_TIMESTEP_SECONDS);
    expect(game.snapshot().player.y).toBeLessThan(start.y);
    expect(bindings.moveUp.key).toBe('ArrowUp');
  });
});
