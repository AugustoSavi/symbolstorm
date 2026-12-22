import { describe, expect, it } from 'vitest';
import {
  CONTROL_ACTIONS,
  DEFAULT_CONTROL_BINDINGS,
  assignGamepadBinding,
  assignKeyBinding,
  createDefaultControlBindings,
  formatGamepadButton,
  formatKeyboardCode,
  getActionForKeyCode,
  getActionForGamepadButton,
  normalizeControlBindings,
} from '../../src/presentation/input/controlBindings.js';

describe('control binding formats', () => {
  it('formats keyboard codes into readable labels', () => {
    expect(formatKeyboardCode('KeyW')).toBe('W');
    expect(formatKeyboardCode('Digit7')).toBe('7');
    expect(formatKeyboardCode('F12')).toBe('F12');
    expect(formatKeyboardCode('ShiftLeft')).toBe('Left Shift');
    expect(formatKeyboardCode('Escape')).toBe('Esc');
    expect(formatKeyboardCode('ArrowUp')).toBe('Up Arrow');
    expect(formatKeyboardCode('Semicolon')).toBe('Semicolon');
    expect(formatKeyboardCode('')).toBe('Unbound');
    expect(formatKeyboardCode(null)).toBe('Unbound');
  });

  it('formats standard gamepad buttons and falls back to numeric labels', () => {
    expect(formatGamepadButton(0)).toBe('A');
    expect(formatGamepadButton(9)).toBe('Start');
    expect(formatGamepadButton(12)).toBe('D-pad Up');
    expect(formatGamepadButton(25)).toBe('Button 25');
    expect(formatGamepadButton(-1)).toBe('Unbound');
    expect(formatGamepadButton(1.5)).toBe('Unbound');
    expect(formatGamepadButton(undefined)).toBe('Unbound');
  });
});

describe('normalizeControlBindings', () => {
  it('returns fresh defaults for missing or malformed input', () => {
    expect(normalizeControlBindings()).toEqual(DEFAULT_CONTROL_BINDINGS);
    expect(normalizeControlBindings(null)).toEqual(DEFAULT_CONTROL_BINDINGS);
    expect(normalizeControlBindings('not-an-object')).toEqual(DEFAULT_CONTROL_BINDINGS);
    const defaults = createDefaultControlBindings();
    defaults.dash.key = 'KeyQ';
    expect(DEFAULT_CONTROL_BINDINGS.dash.key).toBe('ShiftLeft');
  });

  it('merges valid partial bindings and rejects invalid values', () => {
    const bindings = normalizeControlBindings({
      dash: { key: '  KeyQ  ', gamepadButton: 5 },
      special: { key: '', gamepadButton: -2 },
      interact: { key: 'x'.repeat(40), gamepadButton: 99 },
      fusion: null,
    });
    expect(bindings.dash).toEqual({ key: 'KeyQ', gamepadButton: 5 });
    expect(bindings.special).toEqual(DEFAULT_CONTROL_BINDINGS.special);
    expect(bindings.interact).toEqual(DEFAULT_CONTROL_BINDINGS.interact);
    expect(bindings.fusion).toEqual(DEFAULT_CONTROL_BINDINGS.fusion);
    expect(Object.keys(bindings)).toHaveLength(CONTROL_ACTIONS.length);
  });

  it('removes duplicates by falling back to available defaults', () => {
    const bindings = normalizeControlBindings({
      dash: { key: 'KeyW', gamepadButton: 12 },
      special: { key: 'KeyW', gamepadButton: 12 },
      interact: { key: 'KeyE', gamepadButton: 1 },
    });
    expect(bindings.moveUp.key).toBe('KeyW');
    expect(bindings.dash.key).toBe('ShiftLeft');
    expect(bindings.special.key).toBe('Space');
    expect(bindings.moveUp.gamepadButton).toBe(12);
    expect(bindings.dash.gamepadButton).toBe(0);
    expect(bindings.special.gamepadButton).toBe(2);
    expect(bindings.interact).toEqual({ key: 'KeyE', gamepadButton: 1 });
  });

  it('leaves a binding null when no unique default remains', () => {
    const bindings = normalizeControlBindings({
      moveUp: { key: 'KeyZ', gamepadButton: 1 },
      moveDown: { key: 'KeyX', gamepadButton: 2 },
      moveLeft: { key: 'KeyC', gamepadButton: 3 },
      moveRight: { key: 'KeyV', gamepadButton: 4 },
      dash: { key: 'KeyB', gamepadButton: 5 },
      special: { key: 'KeyN', gamepadButton: 6 },
      interact: { key: 'KeyM', gamepadButton: 7 },
      fusion: { key: 'Comma', gamepadButton: 8 },
      pause: { key: 'Period', gamepadButton: 9 },
    });
    expect(bindings.pause).toEqual({ key: 'Period', gamepadButton: 9 });

    const allConflicting = normalizeControlBindings({
      moveUp: { key: 'KeyQ', gamepadButton: 20 },
      moveDown: { key: 'KeyQ', gamepadButton: 20 },
    });
    expect(allConflicting.moveUp).toEqual({ key: 'KeyQ', gamepadButton: 20 });
    expect(allConflicting.moveDown).toEqual(DEFAULT_CONTROL_BINDINGS.moveDown);
  });
});

describe('binding assignment and lookup', () => {
  it('assigns a keyboard binding and swaps conflicts without mutating input', () => {
    const original = createDefaultControlBindings();
    const updated = assignKeyBinding(original, 'dash', 'KeyS');
    expect(updated.dash.key).toBe('KeyS');
    expect(updated.moveDown.key).toBe('ShiftLeft');
    expect(original.dash.key).toBe('ShiftLeft');
    expect(original.moveDown.key).toBe('KeyS');
    // Assigning the same key back swaps again, restoring the original layout.
    const restored = assignKeyBinding(updated, 'moveDown', 'ShiftLeft');
    expect(restored.moveDown.key).toBe('ShiftLeft');
    expect(restored.dash.key).toBe('KeyS');
  });

  it('assigns a gamepad button and swaps conflicts', () => {
    const updated = assignGamepadBinding(createDefaultControlBindings(), 'special', 0);
    expect(updated.special.gamepadButton).toBe(0);
    expect(updated.dash.gamepadButton).toBe(2);
  });

  it('rejects unknown actions and invalid binding values', () => {
    const bindings = createDefaultControlBindings();
    expect(() => assignKeyBinding(bindings, 'unknown', 'KeyQ')).toThrow(RangeError);
    expect(() => assignKeyBinding(bindings, 'dash', '')).toThrow(RangeError);
    expect(() => assignKeyBinding(bindings, 'dash', 'x'.repeat(40))).toThrow(RangeError);
    expect(() => assignGamepadBinding(bindings, 'unknown', 1)).toThrow(RangeError);
    expect(() => assignGamepadBinding(bindings, 'dash', -1)).toThrow(RangeError);
    expect(() => assignGamepadBinding(bindings, 'dash', 2.5)).toThrow(RangeError);
    expect(() => assignGamepadBinding(bindings, 'dash', 99)).toThrow(RangeError);
  });

  it('resolves keyboard and gamepad actions', () => {
    const bindings = assignKeyBinding(
      assignGamepadBinding(createDefaultControlBindings(), 'special', 5),
      'dash',
      'KeyQ',
    );
    expect(getActionForKeyCode(bindings, 'KeyQ')).toBe('dash');
    expect(getActionForKeyCode(bindings, 'KeyZ')).toBeNull();
    expect(getActionForKeyCode(bindings, null)).toBeNull();
    expect(getActionForKeyCode(null, 'KeyQ')).toBeNull();
    expect(getActionForGamepadButton(bindings, 5)).toBe('special');
    expect(getActionForGamepadButton(bindings, 30)).toBeNull();
    expect(getActionForGamepadButton(bindings, '5')).toBeNull();
    expect(getActionForGamepadButton(null, 0)).toBeNull();
  });
});
