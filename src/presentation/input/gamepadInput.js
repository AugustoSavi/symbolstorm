/**
 * @fileoverview Browser Gamepad API adapter with automatic detection.
 *
 * Works with controllers connected over USB or Bluetooth. Polling reads the
 * standard Gamepad API mapping (Xbox-compatible layout) implemented by modern
 * browsers for Microsoft and other controllers.
 */
import { CONTROL_ACTIONS, getActionForGamepadButton } from './controlBindings.js';

export const GAMEPAD_AXIS_DEADZONE = 0.25;
export const GAMEPAD_TRIGGER_THRESHOLD = 0.5;
const MENU_STICK_PRESS_THRESHOLD = 0.55;
const MENU_STICK_RELEASE_THRESHOLD = 0.3;

/**
 * Reads one cardinal direction from the first sufficiently tilted left stick.
 * @param {Array<Gamepad>} gamepads
 * @param {number} threshold
 * @returns {'up'|'down'|'left'|'right'|null}
 */
function readStickDirection(gamepads, threshold) {
  for (const pad of gamepads) {
    const [x, y] = Array.isArray(pad.axes) ? pad.axes : [];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (Math.max(Math.abs(x), Math.abs(y)) < threshold) continue;
    if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left';
    return y > 0 ? 'down' : 'up';
  }
  return null;
}

function defaultGetGamepads() {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return [];
  }
  return navigator.getGamepads();
}

/**
 * Returns all currently connected gamepads from an injected getter.
 * @param {() => ArrayLike<Gamepad|null>} [getGamepads]
 * @returns {Array<Gamepad>}
 */
export function getConnectedGamepads(getGamepads = defaultGetGamepads) {
  try {
    const source = typeof getGamepads === 'function' ? getGamepads() : [];
    if (!source) return [];
    return Array.from(source).filter((gamepad) => Boolean(gamepad) && gamepad.connected !== false);
  } catch {
    return [];
  }
}

/**
 * Describes a connected controller for status messages.
 * @param {Gamepad} gamepad
 * @returns {string}
 */
export function describeGamepad(gamepad) {
  const id = typeof gamepad?.id === 'string' ? gamepad.id.trim() : '';
  return id || 'Gamepad';
}

/**
 * Builds the user-facing controller detection status text.
 * @param {Array<Gamepad>} gamepads
 * @returns {string}
 */
export function formatControllerStatus(gamepads) {
  const pads = Array.isArray(gamepads) ? gamepads.filter(Boolean) : [];
  if (pads.length === 0) {
    return 'No controller detected. Connect via USB or Bluetooth, then press a button on the controller.';
  }
  return `Controller connected: ${pads.map(describeGamepad).join(', ')}`;
}

/**
 * Reads whether a Gamepad API button is currently pressed.
 * @param {GamepadButton|number|boolean|null|undefined} button
 * @returns {boolean}
 */
export function isGamepadButtonPressed(button) {
  if (button === null || button === undefined) return false;
  if (typeof button === 'number') return button > GAMEPAD_TRIGGER_THRESHOLD;
  if (typeof button === 'boolean') return button;
  if (typeof button !== 'object') return false;
  if (button.pressed) return true;
  return Number.isFinite(button.value) && button.value > GAMEPAD_TRIGGER_THRESHOLD;
}

/**
 * Returns all pressed button indices across connected controllers.
 * @param {Array<Gamepad>} gamepads
 * @returns {Set<number>}
 */
export function findPressedGamepadButtons(gamepads) {
  const pressed = new Set();
  for (const gamepad of gamepads ?? []) {
    const buttons = Array.isArray(gamepad?.buttons) ? gamepad.buttons : [];
    for (let index = 0; index < buttons.length; index += 1) {
      if (isGamepadButtonPressed(buttons[index])) pressed.add(index);
    }
  }
  return pressed;
}

/**
 * Translates raw controller state into movement and action sets.
 * Left stick axes drive analog movement; D-pad or rebound buttons can also
 * trigger movement actions.
 * @param {Array<Gamepad>} gamepads
 * @param {Object} bindings
 * @param {{deadZone?: number}} [options]
 * @returns {{gamepads: Array<Gamepad>, movement: {x: number, y: number}, pressedActions: Set<string>}}
 */
export function readGamepadState(gamepads, bindings, { deadZone = GAMEPAD_AXIS_DEADZONE } = {}) {
  if (!Number.isFinite(deadZone) || deadZone < 0 || deadZone >= 1) {
    throw new RangeError('Gamepad dead zone must be a finite number between 0 and 1');
  }
  const pads = Array.isArray(gamepads) ? gamepads.filter(Boolean) : [];
  const pressedActions = new Set();
  let x = 0;
  let y = 0;

  for (const gamepad of pads) {
    const axes = Array.isArray(gamepad.axes) ? gamepad.axes : [];
    const axisX = Number.isFinite(axes[0]) ? axes[0] : 0;
    const axisY = Number.isFinite(axes[1]) ? axes[1] : 0;
    const magnitude = Math.hypot(axisX, axisY);
    if (magnitude > deadZone) {
      const strength = Math.min(1, (magnitude - deadZone) / (1 - deadZone));
      x += (axisX / magnitude) * strength;
      y += (axisY / magnitude) * strength;
    }

    const buttons = Array.isArray(gamepad.buttons) ? gamepad.buttons : [];
    for (let index = 0; index < buttons.length; index += 1) {
      if (!isGamepadButtonPressed(buttons[index])) continue;
      const action = getActionForGamepadButton(bindings, index);
      if (action) pressedActions.add(action);
    }
  }

  if (pressedActions.has('moveLeft')) x -= 1;
  if (pressedActions.has('moveRight')) x += 1;
  if (pressedActions.has('moveUp')) y -= 1;
  if (pressedActions.has('moveDown')) y += 1;

  const length = Math.hypot(x, y);
  if (length > 1) {
    x /= length;
    y /= length;
  }

  return { gamepads: pads, movement: { x, y }, pressedActions };
}

/**
 * Stateful adapter that tracks connections and edge-triggered button actions.
 */
export class GamepadInput {
  /**
   * @param {Object} [options]
   * @param {() => ArrayLike<Gamepad|null>} [options.getGamepads]
   * @param {(gamepads: Array<Gamepad>) => void} [options.onStatusChange]
   * @param {number} [options.deadZone]
   * @param {EventTarget|null} [options.target] Connection event target (window).
   */
  constructor({
    getGamepads = defaultGetGamepads,
    onStatusChange = () => {},
    deadZone = GAMEPAD_AXIS_DEADZONE,
    target = typeof window !== 'undefined' ? window : null,
  } = {}) {
    this.getGamepads = getGamepads;
    this.onStatusChange = onStatusChange;
    this.deadZone = deadZone;
    this.target = target;
    this.previousActions = new Set();
    this.previousButtons = new Set();
    this.stickHeld = false;
    this.connectedGamepads = [];
    this.statusSignature = null;
    this.started = false;
    this.onGamepadConnected = () => {
      this.refreshStatus();
    };
    this.onGamepadDisconnected = () => {
      this.refreshStatus();
    };
  }

  /** Starts listening for automatic connection/disconnection events. */
  start() {
    if (this.started) return;
    this.started = true;
    this.target?.addEventListener?.('gamepadconnected', this.onGamepadConnected);
    this.target?.addEventListener?.('gamepaddisconnected', this.onGamepadDisconnected);
    this.refreshStatus();
  }

  /** Stops listening for connection events. */
  stop() {
    if (!this.started) return;
    this.started = false;
    this.target?.removeEventListener?.('gamepadconnected', this.onGamepadConnected);
    this.target?.removeEventListener?.('gamepaddisconnected', this.onGamepadDisconnected);
  }

  /**
   * Re-reads connected controllers and notifies when the list changes.
   * @returns {Array<Gamepad>}
   */
  refreshStatus() {
    return this.syncConnected(getConnectedGamepads(this.getGamepads));
  }

  syncConnected(gamepads) {
    this.connectedGamepads = gamepads;
    const signature = gamepads
      .map(
        (gamepad) =>
          `${gamepad.index ?? ''}:${gamepad.id ?? ''}:${gamepad.mapping ?? ''}:${
            gamepad.connected !== false
          }`,
      )
      .join('|');
    if (signature !== this.statusSignature) {
      this.statusSignature = signature;
      this.onStatusChange(gamepads);
    }
    return gamepads;
  }

  /**
   * Polls one frame of input.
   * @param {Object} bindings Current control bindings
   * @returns {{gamepads: Array<Gamepad>, movement: {x: number, y: number}, pressedActions: Set<string>, justPressedActions: Array<string>, justPressedButtons: Array<number>, justPressedStickDirection: 'up'|'down'|'left'|'right'|null}}
   */
  poll(bindings) {
    const gamepads = this.syncConnected(getConnectedGamepads(this.getGamepads));
    const state = readGamepadState(gamepads, bindings, { deadZone: this.deadZone });
    const justPressedActions = [];
    for (const action of state.pressedActions) {
      if (!this.previousActions.has(action)) justPressedActions.push(action);
    }
    this.previousActions = state.pressedActions;

    const pressedButtons = findPressedGamepadButtons(gamepads);
    const justPressedButtons = [];
    for (const button of pressedButtons) {
      if (!this.previousButtons.has(button)) justPressedButtons.push(button);
    }
    this.previousButtons = pressedButtons;
    // Keep arrays sorted for deterministic consumers/tests.
    justPressedButtons.sort((a, b) => a - b);

    // A held stick should not scroll through every option at the frame rate.
    const stickDirection = readStickDirection(
      gamepads,
      this.stickHeld ? MENU_STICK_RELEASE_THRESHOLD : MENU_STICK_PRESS_THRESHOLD,
    );
    const justPressedStickDirection = this.stickHeld ? null : stickDirection;
    this.stickHeld = stickDirection !== null;

    return {
      gamepads,
      movement: state.movement,
      pressedActions: state.pressedActions,
      justPressedActions,
      justPressedButtons,
      justPressedStickDirection,
    };
  }
}

/** Re-exported for UI code that displays default actions. */
export { CONTROL_ACTIONS };
