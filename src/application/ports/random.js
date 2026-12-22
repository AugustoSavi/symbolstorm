/**
 * @fileoverview RandomProvider port definition (contract only).
 *
 * The domain and application must never call Math.random() directly. All
 * procedural randomness flows through this injected port so runs are
 * reproducible given the same seed, generator version, and configuration.
 *
 * See infrastructure/random for implementations.
 */

/**
 * Returns a pseudo-random floating-point number in the range [0, 1).
 * @type {() => number}
 */

/**
 * Returns a pseudo-random integer in the range [min, max], inclusive.
 * @type {((min: number, max: number) => number)}
 */

/**
 * Returns a pseudo-random floating-point number in the range [min, max).
 * @type {((min: number, max: number) => number)}
 */

/**
 * Returns a pseudo-random element from the given array.
 * @type {((arr: Array<any>) => any)}
 */

/**
 * Returns the seed currently in use by this provider, if any.
 * @type {() => string|null}
 */
