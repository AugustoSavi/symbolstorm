import { describe, expect, it } from 'vitest';
import {
  TouchGesture,
  screenDeltaToWorldDirection,
} from '../../src/presentation/input/touchGesture.js';
import { Renderer } from '../../src/application/renderer.js';

describe('screen-space touch direction', () => {
  it.each([
    [100, 0],
    [-100, 0],
    [0, -100],
    [0, 100],
    [30, 40],
    [-30, 40],
    [30, -40],
    [-30, -40],
  ])('projects displacement (%i, %i) back in the same visual direction', (dx, dy) => {
    const direction = screenDeltaToWorldDirection(dx, dy);
    const renderer = new Renderer({ getContext: () => ({}) });
    const projected = renderer.toScreen(direction.x, direction.y);
    const length = Math.hypot(dx, dy);
    const projectedLength = Math.hypot(projected.x, projected.y);
    expect(Math.hypot(direction.x, direction.y)).toBeCloseTo(1);
    expect(projected.x / projectedLength).toBeCloseTo(dx / length);
    expect(projected.y / projectedLength).toBeCloseTo(dy / length);
  });

  it('uses a configurable radial dead zone including its boundary', () => {
    expect(screenDeltaToWorldDirection(6, 8)).toEqual({ x: 0, y: 0 });
    expect(screenDeltaToWorldDirection(0, 0, 0)).toEqual({ x: 0, y: 0 });
    expect(screenDeltaToWorldDirection(0, 11).x).toBeGreaterThan(0);
    expect(() => new TouchGesture({ deadZone: -1 })).toThrow(RangeError);
  });
});

describe('TouchGesture', () => {
  it('tracks displacement from the initial finger position and resets on release', () => {
    const gesture = new TouchGesture();
    expect(gesture.start(12, 300, 600)).toBe(true);
    expect(gesture.move(12, 305, 605)).toEqual({ x: 0, y: 0 });
    const direction = gesture.move(12, 340, 600);
    expect(direction.x).toBeCloseTo(Math.SQRT1_2);
    expect(direction.y).toBeCloseTo(-Math.SQRT1_2);
    expect(gesture.move(12, 300, 600)).toEqual({ x: 0, y: 0 });
    expect(gesture.end(12)).toEqual({ x: 0, y: 0 });
    expect(gesture.move(12, 500, 600)).toEqual({ x: 0, y: 0 });
    expect(gesture.start(13, 0, 0)).toBe(true);
  });

  it('ignores secondary fingers and cancels even during active movement', () => {
    const gesture = new TouchGesture();
    gesture.start(1, 50, 80);
    const direction = gesture.move(1, 50, 120);
    expect(gesture.start(2, 100, 100)).toBe(false);
    expect(gesture.move(2, 300, 100)).toEqual(direction);
    expect(gesture.end(2)).toEqual(direction);
    expect(gesture.activeIdentifier).toBe(1);
    expect(gesture.cancel()).toEqual({ x: 0, y: 0 });
    expect(gesture.activeIdentifier).toBeNull();
    expect(gesture.move(1, 50, 200)).toEqual({ x: 0, y: 0 });
  });
});
