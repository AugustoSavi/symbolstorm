/**
 * @fileoverview Keyboard and gamepad control bindings with safe defaults.
 *
 * Bindings are pure presentation data. Every action always has a keyboard
 * binding and a gamepad button binding. Assigning a binding that is already
 * used by another action swaps the two actions, preventing duplicate input.
 */

/** Actions that can be rebound from the Controls menu. */
export const CONTROL_ACTIONS = Object.freeze([
  { id: 'moveUp', label: 'Move Up', description: 'Move up' },
  { id: 'moveDown', label: 'Move Down', description: 'Move down' },
  { id: 'moveLeft', label: 'Move Left', description: 'Move left' },
  { id: 'moveRight', label: 'Move Right', description: 'Move right' },
  { id: 'dash', label: 'Dash', description: 'Dash in the movement direction' },
  { id: 'special', label: 'Special Ability', description: 'Damages nearby enemies' },
  { id: 'interact', label: 'Interact', description: 'Use portals, crystals and pickups' },
  { id: 'fusion', label: 'Fusion Menu', description: 'Open the Glyph Fusion menu' },
  { id: 'pause', label: 'Pause / Resume', description: 'Pause or resume the run' },
]);

export const MAX_GAMEPAD_BUTTON_INDEX = 31;

/**
 * Default bindings matching the existing keyboard layout and a standard
 * Xbox-compatible controller layout (D-pad + left stick move).
 */
export const DEFAULT_CONTROL_BINDINGS = Object.freeze({
  moveUp: Object.freeze({ key: 'KeyW', gamepadButton: 12 }),
  moveDown: Object.freeze({ key: 'KeyS', gamepadButton: 13 }),
  moveLeft: Object.freeze({ key: 'KeyA', gamepadButton: 14 }),
  moveRight: Object.freeze({ key: 'KeyD', gamepadButton: 15 }),
  dash: Object.freeze({ key: 'ShiftLeft', gamepadButton: 0 }),
  special: Object.freeze({ key: 'Space', gamepadButton: 2 }),
  interact: Object.freeze({ key: 'KeyE', gamepadButton: 1 }),
  fusion: Object.freeze({ key: 'KeyF', gamepadButton: 3 }),
  pause: Object.freeze({ key: 'Escape', gamepadButton: 9 }),
});

const ACTION_IDS = new Set(CONTROL_ACTIONS.map((action) => action.id));

const KEYBOARD_LABELS = Object.freeze({
  ArrowUp: 'Up Arrow',
  ArrowDown: 'Down Arrow',
  ArrowLeft: 'Left Arrow',
  ArrowRight: 'Right Arrow',
  Backspace: 'Backspace',
  CapsLock: 'Caps Lock',
  Delete: 'Delete',
  Enter: 'Enter',
  Escape: 'Esc',
  Insert: 'Insert',
  NumpadAdd: 'Num +',
  NumpadDecimal: 'Num .',
  NumpadDivide: 'Num /',
  NumpadEnter: 'Num Enter',
  NumpadMultiply: 'Num *',
  NumpadSubtract: 'Num -',
  PageDown: 'Page Down',
  PageUp: 'Page Up',
  Pause: 'Pause',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  Space: 'Space',
  Tab: 'Tab',
});

const GAMEPAD_LABELS = Object.freeze([
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'Back',
  'Start',
  'L3',
  'R3',
  'D-pad Up',
  'D-pad Down',
  'D-pad Left',
  'D-pad Right',
  'Guide',
]);

/**
 * Returns a human-readable keyboard key label.
 * @param {string|null|undefined} code Event.code value
 * @returns {string}
 */
export function formatKeyboardCode(code) {
  if (typeof code !== 'string' || code.length === 0) return 'Unbound';
  if (KEYBOARD_LABELS[code]) return KEYBOARD_LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  return code;
}

/**
 * Returns a human-readable gamepad button label for standard mappings.
 * @param {number|null|undefined} index Standard gamepad button index
 * @returns {string}
 */
export function formatGamepadButton(index) {
  if (!Number.isInteger(index) || index < 0) return 'Unbound';
  return GAMEPAD_LABELS[index] ?? `Button ${index}`;
}

function normalizeKeyCode(rawKey) {
  if (typeof rawKey !== 'string') return null;
  const code = rawKey.trim();
  if (code.length === 0 || code.length > 32) return null;
  return code;
}

function normalizeGamepadButton(rawIndex) {
  if (!Number.isInteger(rawIndex)) return null;
  if (rawIndex < 0 || rawIndex > MAX_GAMEPAD_BUTTON_INDEX) return null;
  return rawIndex;
}

function cloneBindings(bindings) {
  const next = {};
  for (const action of CONTROL_ACTIONS) {
    const binding = bindings[action.id];
    next[action.id] = { key: binding.key, gamepadButton: binding.gamepadButton };
  }
  return next;
}

/**
 * Creates a complete, duplicate-free binding map, filling invalid or missing
 * entries from defaults.
 * @param {Object<string, {key?: string|null, gamepadButton?: number|null}>} [raw]
 * @returns {Object<string, {key: string|null, gamepadButton: number|null}>}
 */
export function normalizeControlBindings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const result = {};
  const usedKeys = new Set();
  const usedButtons = new Set();

  for (const action of CONTROL_ACTIONS) {
    const fallback = DEFAULT_CONTROL_BINDINGS[action.id];
    const rawEntry =
      source[action.id] && typeof source[action.id] === 'object' ? source[action.id] : {};

    let key = normalizeKeyCode(rawEntry.key);
    if (key === null || usedKeys.has(key)) {
      const fallbackKey = normalizeKeyCode(fallback.key);
      key = fallbackKey !== null && !usedKeys.has(fallbackKey) ? fallbackKey : null;
    }
    if (key !== null) usedKeys.add(key);

    let gamepadButton = normalizeGamepadButton(rawEntry.gamepadButton);
    if (gamepadButton === null || usedButtons.has(gamepadButton)) {
      const fallbackButton = normalizeGamepadButton(fallback.gamepadButton);
      gamepadButton =
        fallbackButton !== null && !usedButtons.has(fallbackButton) ? fallbackButton : null;
    }
    if (gamepadButton !== null) usedButtons.add(gamepadButton);

    result[action.id] = { key, gamepadButton };
  }

  return result;
}

/**
 * Returns the default bindings as a fresh mutable object.
 * @returns {Object<string, {key: string|null, gamepadButton: number|null}>}
 */
export function createDefaultControlBindings() {
  return normalizeControlBindings(DEFAULT_CONTROL_BINDINGS);
}

function assertKnownAction(actionId) {
  if (!ACTION_IDS.has(actionId)) {
    throw new RangeError(`Unknown control action: ${String(actionId)}`);
  }
}

/**
 * Assigns a keyboard key to an action, swapping any conflicting action.
 * @param {Object} bindings Current bindings
 * @param {string} actionId Action to update
 * @param {string} code KeyboardEvent.code value
 * @returns {Object} New bindings object
 */
export function assignKeyBinding(bindings, actionId, code) {
  assertKnownAction(actionId);
  const normalizedCode = normalizeKeyCode(code);
  if (normalizedCode === null) {
    throw new RangeError('Keyboard binding must be a non-empty key code');
  }
  const next = cloneBindings(normalizeControlBindings(bindings));
  const previousCode = next[actionId].key;
  const conflict = CONTROL_ACTIONS.find(
    (action) => action.id !== actionId && next[action.id].key === normalizedCode,
  );
  if (conflict) next[conflict.id].key = previousCode;
  next[actionId].key = normalizedCode;
  return next;
}

/**
 * Assigns a gamepad button to an action, swapping any conflicting action.
 * @param {Object} bindings Current bindings
 * @param {string} actionId Action to update
 * @param {number} buttonIndex Standard gamepad button index
 * @returns {Object} New bindings object
 */
export function assignGamepadBinding(bindings, actionId, buttonIndex) {
  assertKnownAction(actionId);
  const normalizedButton = normalizeGamepadButton(buttonIndex);
  if (normalizedButton === null) {
    throw new RangeError(
      `Gamepad button index must be an integer between 0 and ${MAX_GAMEPAD_BUTTON_INDEX}`,
    );
  }
  const next = cloneBindings(normalizeControlBindings(bindings));
  const previousButton = next[actionId].gamepadButton;
  const conflict = CONTROL_ACTIONS.find(
    (action) => action.id !== actionId && next[action.id].gamepadButton === normalizedButton,
  );
  if (conflict) next[conflict.id].gamepadButton = previousButton;
  next[actionId].gamepadButton = normalizedButton;
  return next;
}

/**
 * Resolves a keyboard event code to its bound action.
 * @param {Object} bindings
 * @param {string} code
 * @returns {string|null}
 */
export function getActionForKeyCode(bindings, code) {
  if (typeof code !== 'string' || !bindings) return null;
  for (const action of CONTROL_ACTIONS) {
    if (bindings[action.id]?.key === code) return action.id;
  }
  return null;
}

/**
 * Resolves a standard gamepad button index to its bound action.
 * @param {Object} bindings
 * @param {number} buttonIndex
 * @returns {string|null}
 */
export function getActionForGamepadButton(bindings, buttonIndex) {
  if (!Number.isInteger(buttonIndex) || !bindings) return null;
  for (const action of CONTROL_ACTIONS) {
    if (bindings[action.id]?.gamepadButton === buttonIndex) return action.id;
  }
  return null;
}
