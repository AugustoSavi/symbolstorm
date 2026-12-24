/**
 * @vitest
 * World domain tests — deterministic, no browser dependencies.
 */
import { describe, it, expect } from 'vitest';
import { World, generateWorld } from '../../src/domain/world/World.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';
import { createGlyph } from '../../src/domain/glyph/index.js';

describe('World Domain', () => {
  describe('generateWorld', () => {
    it('creates a valid world with default params', () => {
      const random = new RandomProviderImpl(42);
      const world = generateWorld({ random, seed: 'test', width: 10, height: 10 });
      expect(world.width).toBe(10);
      expect(world.height).toBe(10);
      expect(world.seed).toBe('test');
    });

    it('validates world (player spawn traversable)', () => {
      const random = new RandomProviderImpl(42);
      const world = generateWorld({ random, seed: 'test', width: 10, height: 10 });
      const validation = world.validate();
      expect(validation.valid).toBe(true);
    });

    it('rejects invalid width/height', () => {
      const random = new RandomProviderImpl(42);
      expect(() => generateWorld({ random, seed: 'test', width: 0, height: 10 })).toThrow();
      expect(() => generateWorld({ random, seed: 'test', width: -1, height: 10 })).toThrow();
    });
  });

  describe('World methods', () => {
    it('getTerrain at valid coordinates', () => {
      const random = new RandomProviderImpl(42);
      const world = generateWorld({ random, seed: 'test', width: 5, height: 5 });
      expect(world.getTerrain(0, 0)).not.toBeNull();
    });

    it('getTerrain out of bounds returns null', () => {
      const random = new RandomProviderImpl(42);
      const world = generateWorld({ random, seed: 'test', width: 5, height: 5 });
      expect(world.getTerrain(10, 5)).toBeNull();
    });

    it('isTraversable checks traversable terrain', () => {
      const random = new RandomProviderImpl(42);
      const world = generateWorld({ random, seed: 'test', width: 5, height: 5 });
      world.setTerrain(2, 2, 'floor');
      world.setTerrain(1, 1, 'wall');
      expect(world.isTraversable(2, 2)).toBe(true);
      expect(world.isTraversable(1, 1)).toBe(false);
    });

    it('blocksProjectiles checks blocking terrain', () => {
      const random = new RandomProviderImpl(42);
      const world = generateWorld({ random, seed: 'test', width: 5, height: 5 });
      world.setTerrain(2, 2, 'wall');
      expect(world.blocksProjectiles(2, 2)).toBe(true);
    });
  });
});
