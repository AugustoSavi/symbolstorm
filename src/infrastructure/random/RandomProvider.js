/**
 * @fileoverview Seeded RandomProvider implementation (Infrastructure layer).
 *
 * Concrete implementation of the RandomProvider port (src/application/ports/random.js).
 * Uses a well-known PRNG algorithm with documented reproducibility.
 *
 * Quality attributes:
 * - Deterministic: same seed -> same sequence of random numbers.
 * - Fast: O(1) per call, no allocation.
 * - Uniform: outputs are uniformly distributed over [0, 1).
 */

/**
 * The generator version. Bump when the PRNG algorithm changes in a way that
 * alters the produced sequence, so world seeds stay reproducible per version.
 * @type {string}
 */
export const RANDOM_GENERATOR_VERSION = 'xorshift32-v1';

/**
 * @typedef {import('../../application/ports/random.js').RandomProviderLike} RandomProviderLike
 */

/**
 * Xorshift32 pseudo-random number generator.
 * Reference: Marsaglia, "Xorshift RNGs", 2003.
 * This implementation keeps state as a 32-bit unsigned integer.
 */
export class Xorshift32 {
  /**
   * @param {number} seed - A non-zero 32-bit integer seed.
   */
  constructor(seed) {
    // Xorshift requires a non-zero state; fall back to a constant if zero.
    this.state = seed === 0 ? 0x9e3779b9 : seed >>> 0;
  }

  /**
   * Produces the next raw 32-bit unsigned integer in the sequence.
   * @returns {number}
   */
  nextUint32() {
    let x = this.state;
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    this.state = x;
    return x >>> 0;
  }

  /**
   * Produces the next float in [0, 1).
   * @returns {number}
   */
  nextFloat() {
    return this.nextUint32() / 4294967296; // 2^32
  }
}

/**
 * Creates a 32-bit hash from a string seed (FNV-1a inspired).
 * @param {string} str
 * @returns {number} 32-bit unsigned integer.
 */
export function hashStringToSeed(str) {
  let hash = 0x811c9dc5; // FNV-1a 32-bit offset basis
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193); // FNV-1a 32-bit prime
    hash >>>= 0;
  }
  return hash >>> 0;
}

/**
 * Seeded RandomProvider port implementation.
 *
 * Provides: next(), int(), float(), pick(), seed().
 * Consumers must not depend on the specific algorithm, only the contract.
 */
export class RandomProviderImpl {
  /**
   * @param {string|number} [seed] - Seed string or number. When omitted, a
   *   non-deterministic seed is generated (use only outside reproducible runs).
   */
  constructor(seed) {
    let numericSeed;
    if (typeof seed === 'string') {
      numericSeed = hashStringToSeed(seed);
    } else if (typeof seed === 'number' && Number.isFinite(seed)) {
      numericSeed = seed >>> 0;
    } else {
      // Non-deterministic fallback for non-reproducible usage (menus, etc).
      numericSeed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
    }
    this._originalSeed = seed ?? String(numericSeed);
    this._generator = new Xorshift32(numericSeed);
  }

  /**
   * Returns the original seed used to construct this provider.
   * @returns {string}
   */
  seed() {
    return String(this._originalSeed);
  }

  /**
   * Returns a pseudo-random float in [0, 1).
   * @returns {number}
   */
  next() {
    return this._generator.nextFloat();
  }

  /**
   * Returns a pseudo-random integer in [min, max], inclusive.
   * @param {number} min
   * @param {number} max
   * @returns {number}
   * @throws {RangeError} When min > max or arguments are not finite integers.
   */
  int(min, max) {
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
      throw new RangeError(`RandomProvider.int: invalid range [${min}, ${max}]`);
    }
    const range = max - min + 1;
    return min + Math.floor(this.next() * range);
  }

  /**
   * Returns a pseudo-random float in [min, max).
   * @param {number} min
   * @param {number} max
   * @returns {number}
   * @throws {RangeError} When min > max or arguments are not finite.
   */
  float(min, max) {
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
      throw new RangeError(`RandomProvider.float: invalid range [${min}, ${max})`);
    }
    const range = max - min;
    return min + this.next() * range;
  }

  /**
   * Returns a pseudo-random element from an array (undefined when empty).
   * @template T
   * @param {Array<T>} arr
   * @returns {T|undefined}
   * @throws {TypeError} When arr is not an array.
   */
  pick(arr) {
    if (!Array.isArray(arr)) {
      throw new TypeError('RandomProvider.pick: expects an array');
    }
    if (arr.length === 0) {
      return undefined;
    }
    return arr[this.int(0, arr.length - 1)];
  }
}

export default RandomProviderImpl;
