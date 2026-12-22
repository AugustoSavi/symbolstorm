import { describe, expect, it, vi } from 'vitest';
import {
  GAMEPAD_AXIS_DEADZONE,
  GamepadInput,
  describeGamepad,
  findPressedGamepadButtons,
  formatControllerStatus,
  getConnectedGamepads,
  isGamepadButtonPressed,
  readGamepadState,
} from '../../src/presentation/input/gamepadInput.js';
import {
  assignGamepadBinding,
  createDefaultControlBindings,
} from '../../src/presentation/input/controlBindings.js';

function makePad(overrides = {}) {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  return {
    index: 0,
    id: 'Microsoft Corporation Controller (STANDARD GAMEPAD)',
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons,
    ...overrides,
  };
}

function makeTarget() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener: vi.fn((type, handler) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
    }),
    removeEventListener: vi.fn((type, handler) => {
      listeners.get(type)?.delete(handler);
    }),
    emit(type) {
      for (const handler of listeners.get(type) ?? []) handler();
    },
  };
}

describe('gamepad discovery and status', () => {
  it('filters disconnected slots and handles missing or throwing getters', () => {
    const connected = makePad({ index: 0 });
    const disconnected = makePad({ index: 1, connected: false });
    expect(getConnectedGamepads(() => [null, connected, disconnected])).toEqual([connected]);
    expect(getConnectedGamepads(() => null)).toEqual([]);
    expect(getConnectedGamepads('not-a-function')).toEqual([]);
    expect(
      getConnectedGamepads(() => {
        throw new Error('blocked');
      }),
    ).toEqual([]);
  });

  it('describes controllers and formats status messages', () => {
    expect(describeGamepad({ id: '  Microsoft Controller  ' })).toBe('Microsoft Controller');
    expect(describeGamepad({ id: '   ' })).toBe('Gamepad');
    expect(describeGamepad({})).toBe('Gamepad');
    expect(formatControllerStatus([])).toContain('No controller detected');
    expect(formatControllerStatus(undefined)).toContain('No controller detected');
    expect(formatControllerStatus([makePad(), makePad({ id: 'Pad Two' })])).toBe(
      'Controller connected: Microsoft Corporation Controller (STANDARD GAMEPAD), Pad Two',
    );
  });
});

describe('gamepad state reading', () => {
  it('detects pressed buttons from standard and analog button shapes', () => {
    expect(isGamepadButtonPressed({ pressed: true, value: 1 })).toBe(true);
    expect(isGamepadButtonPressed({ pressed: false, value: 0.7 })).toBe(true);
    expect(isGamepadButtonPressed({ pressed: false, value: 0.1 })).toBe(false);
    expect(isGamepadButtonPressed(0.8)).toBe(true);
    expect(isGamepadButtonPressed(0.2)).toBe(false);
    expect(isGamepadButtonPressed(true)).toBe(true);
    expect(isGamepadButtonPressed(false)).toBe(false);
    expect(isGamepadButtonPressed(null)).toBe(false);
    expect(isGamepadButtonPressed(undefined)).toBe(false);
    expect(isGamepadButtonPressed('pressed')).toBe(false);

    const pad = makePad();
    pad.buttons[0] = { pressed: true, value: 1 };
    pad.buttons[5] = { pressed: false, value: 0.9 };
    expect([...findPressedGamepadButtons([pad])].sort()).toEqual([0, 5]);
    expect([...findPressedGamepadButtons(null)]).toEqual([]);
  });

  it('reads dead-zone filtered left stick movement', () => {
    const bindings = createDefaultControlBindings();
    const inside = readGamepadState([makePad({ axes: [0.1, 0.1, 0, 0] })], bindings);
    expect(inside.movement).toEqual({ x: 0, y: 0 });

    const full = readGamepadState([makePad({ axes: [1, 0, 0, 0] })], bindings);
    expect(full.movement).toEqual({ x: 1, y: 0 });

    const partial = readGamepadState(
      [makePad({ axes: [GAMEPAD_AXIS_DEADZONE + 0.25, 0] })],
      bindings,
      {
        deadZone: 0.25,
      },
    );
    expect(partial.movement.x).toBeGreaterThan(0);
    expect(partial.movement.x).toBeLessThan(1);

    const diagonal = readGamepadState([makePad({ axes: [1, 1, 0, 0] })], bindings);
    expect(diagonal.movement.x).toBeCloseTo(Math.SQRT1_2);
    expect(diagonal.movement.y).toBeCloseTo(Math.SQRT1_2);
  });

  it('maps default D-pad and rebound buttons to movement and actions', () => {
    const bindings = assignGamepadBinding(createDefaultControlBindings(), 'special', 5);
    const pad = makePad({ axes: [0, 0] });
    pad.buttons[12] = { pressed: true, value: 1 };
    pad.buttons[14] = { pressed: true, value: 1 };
    pad.buttons[5] = { pressed: true, value: 1 };
    pad.buttons[9] = { pressed: true, value: 1 };
    const state = readGamepadState([pad], bindings);
    expect(state.movement.x).toBeCloseTo(-Math.SQRT1_2);
    expect(state.movement.y).toBeCloseTo(-Math.SQRT1_2);
    expect([...state.pressedActions].sort()).toEqual(['moveLeft', 'moveUp', 'pause', 'special']);
  });

  it('clamps combined movement and tolerates malformed pad data', () => {
    const bindings = createDefaultControlBindings();
    const pad = makePad({ axes: [1, 0] });
    pad.buttons[15] = { pressed: true, value: 1 };
    const state = readGamepadState([pad, null, { axes: 'bad', buttons: 'bad' }], bindings);
    expect(Math.hypot(state.movement.x, state.movement.y)).toBeCloseTo(1);
    expect(state.movement.x).toBeGreaterThan(0);
    expect(state.gamepads).toHaveLength(2);

    const fallback = readGamepadState([makePad({ axes: [NaN, Infinity] })], bindings);
    expect(fallback.movement).toEqual({ x: 0, y: 0 });
    expect(() => readGamepadState([], bindings, { deadZone: 1 })).toThrow(RangeError);
  });
});

describe('GamepadInput edge tracking and connection events', () => {
  it('tracks connection changes through events and polling', () => {
    let pads = [];
    const onStatusChange = vi.fn();
    const target = makeTarget();
    const input = new GamepadInput({
      getGamepads: () => pads,
      onStatusChange,
      target,
    });
    input.start();
    input.start();
    expect(onStatusChange).toHaveBeenCalledTimes(1);
    expect(onStatusChange).toHaveBeenLastCalledWith([]);

    const pad = makePad();
    pads = [pad];
    target.emit('gamepadconnected');
    expect(onStatusChange).toHaveBeenCalledTimes(2);
    expect(input.connectedGamepads).toEqual([pad]);
    expect(input.refreshStatus()).toEqual([pad]);
    expect(onStatusChange).toHaveBeenCalledTimes(2);

    pads = [];
    target.emit('gamepaddisconnected');
    expect(onStatusChange).toHaveBeenCalledTimes(3);
    expect(input.connectedGamepads).toEqual([]);

    input.stop();
    input.stop();
    expect(target.removeEventListener).toHaveBeenCalledTimes(2);
  });

  it('emits actions only on press edges and resets after release', () => {
    const pad = makePad();
    const bindings = createDefaultControlBindings();
    const input = new GamepadInput({ getGamepads: () => [pad], target: makeTarget() });

    let frame = input.poll(bindings);
    expect(frame.justPressedActions).toEqual([]);

    pad.buttons[2] = { pressed: true, value: 1 };
    pad.axes = [1, 0];
    frame = input.poll(bindings);
    expect(frame.justPressedActions).toEqual(['special']);
    expect(frame.movement).toEqual({ x: 1, y: 0 });

    frame = input.poll(bindings);
    expect(frame.justPressedActions).toEqual([]);
    expect([...frame.pressedActions]).toEqual(['special']);

    pad.buttons[2] = { pressed: false, value: 0 };
    input.poll(bindings);
    pad.buttons[2] = { pressed: true, value: 1 };
    frame = input.poll(bindings);
    expect(frame.justPressedActions).toEqual(['special']);
  });

  it('exposes edge-triggered raw buttons for menu navigation', () => {
    const pad = makePad();
    const input = new GamepadInput({ getGamepads: () => [pad], target: makeTarget() });
    const bindings = createDefaultControlBindings();

    pad.buttons[13] = { pressed: true, value: 1 };
    pad.buttons[0] = { pressed: true, value: 1 };
    let frame = input.poll(bindings);
    expect(frame.justPressedButtons).toEqual([0, 13]);

    frame = input.poll(bindings);
    expect(frame.justPressedButtons).toEqual([]);

    pad.buttons[0] = { pressed: false, value: 0 };
    input.poll(bindings);
    pad.buttons[0] = { pressed: true, value: 1 };
    frame = input.poll(bindings);
    expect(frame.justPressedButtons).toEqual([0]);
  });

  it('emits one menu direction per stick tilt, with a lower release threshold', () => {
    const pad = makePad();
    const bindings = createDefaultControlBindings();
    const input = new GamepadInput({ getGamepads: () => [pad], target: makeTarget() });
    const tilt = (x, y) => {
      pad.axes = [x, y];
      return input.poll(bindings).justPressedStickDirection;
    };

    expect(tilt(0.4, 0)).toBeNull();
    expect(tilt(0.6, -0.9)).toBe('up');
    expect(tilt(0.1, -0.4)).toBeNull();
    expect(tilt(1, 0)).toBeNull();
    expect(tilt(0.1, 0.1)).toBeNull();
    expect(tilt(0.8, 0.2)).toBe('right');
    expect(tilt(0, 0)).toBeNull();
    expect(tilt(-1, 0)).toBe('left');
    expect(tilt(0, 0)).toBeNull();
    expect(tilt(0, 1)).toBe('down');
  });

  it('notifies status changes detected during polling', () => {
    let pads = [];
    const onStatusChange = vi.fn();
    const input = new GamepadInput({
      getGamepads: () => pads,
      onStatusChange,
      target: makeTarget(),
    });
    input.start();
    pads = [makePad()];
    input.poll(createDefaultControlBindings());
    expect(onStatusChange).toHaveBeenCalledTimes(2);
    expect(input.connectedGamepads).toHaveLength(1);
  });
});
