import { describe, it, expect } from 'vitest';
import { projectToScreen, TILE_SIZE } from '../../src/presentation/isometry.js';

describe('isometry', () => {
  it('projects origin to origin with default args', () => {
    const result = projectToScreen(0, 0);
    expect(result).toEqual({ x: 0, y: 0 });
  });

  it('projects world coordinates with default scale', () => {
    const result = projectToScreen(2, 4);
    expect(result.x).toBeCloseTo((2 - 4) / 2);
    expect(result.y).toBeCloseTo((2 + 4) / 2);
  });

  it('applies scale and offset', () => {
    const result = projectToScreen(1, 1, 16, 100, 200);
    expect(result.x).toBeCloseTo(100);
    expect(result.y).toBeCloseTo(216);
  });

  it('exports TILE_SIZE constant', () => {
    expect(TILE_SIZE).toBe(16);
  });
});
