/**
 * @fileoverview Glyph bounded context.
 *
 * Owns: Glyph identity, symbol metadata, visual density, base weight, modifiers,
 * effective-weight rules, validation, and bounds.
 *
 * Rules (single authoritative policy):
 * - Effective weight W = baseWeight + visualDensity + sum(modifier.value).
 * - The glyph symbol is presentation identity, never its numeric weight.
 * - Weight and density are non-negative; upper bounds are defined per attribute.
 */

// ---------------------------------------------------------------------------
// Glyph categories
// ---------------------------------------------------------------------------

/**
 * Glyph categories (archetype / usage categories).
 * @enum {string}
 */
export const GlyphCategory = {
  SWARM: 'swarm',
  RUNNER: 'runner',
  TANK: 'tank',
  SHOOTER: 'shooter',
  CORRUPTOR: 'corruptor',
  ELITE: 'elite',
  BOSS: 'boss',
  PLAYER: 'player',
  PROJECTILE: 'projectile',
  AREA: 'area',
  SUPPORT: 'support',
  MELEE: 'melee',
};

/**
 * Glyph encodings supported by the single-cell glyph model.
 * ASCII glyphs use one 7-bit code point; everything else is Unicode.
 * @enum {string}
 */
export const GlyphEncoding = {
  ASCII: 'ascii',
  UNICODE: 'unicode',
};

// ---------------------------------------------------------------------------
// Symbol metrics (ASCII + Unicode)
// ---------------------------------------------------------------------------

// East Asian Wide/Fullwidth ranges render across two monospace cells.
const WIDE_CODE_POINT_RANGES = [
  [0x1100, 0x115f],
  [0x2329, 0x232a],
  [0x2e80, 0x303e],
  [0x3041, 0x33ff],
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xa000, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe10, 0xfe19],
  [0xfe30, 0xfe6f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x1f300, 0x1faff],
  [0x20000, 0x3fffd],
];

function isWideCodePoint(codePoint) {
  return WIDE_CODE_POINT_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end);
}

function isSingleGrapheme(symbol) {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    let count = 0;
    for (const { segment } of segmenter.segment(symbol)) {
      if (segment) count += 1;
      if (count > 1) return false;
    }
    return count === 1;
  }
  return Array.from(symbol).length === 1;
}

/**
 * Returns glyph symbol metrics without deriving gameplay weight from code points.
 * A glyph must be a single grapheme cluster; multi-cell glyphs are represented
 * explicitly by cellWidth instead of treating arbitrary strings as one cell.
 *
 * @param {string} symbol
 * @returns {{symbol:string, encoding:string, codepoints:Array<number>, cellWidth:number}}
 * @throws {TypeError} If symbol is not a non-empty string.
 * @throws {RangeError} If symbol is not a single grapheme cluster.
 */
export function getGlyphMetrics(symbol) {
  if (typeof symbol !== 'string' || symbol.length === 0) {
    throw new TypeError('Glyph symbol must be a non-empty string');
  }
  if (!isSingleGrapheme(symbol)) {
    throw new RangeError('Glyph symbol must be a single grapheme cluster');
  }
  const codepoints = Array.from(symbol, (character) => character.codePointAt(0));
  const encoding = codepoints.every((codePoint) => codePoint <= 0x7f)
    ? GlyphEncoding.ASCII
    : GlyphEncoding.UNICODE;
  const cellWidth = encoding === GlyphEncoding.UNICODE && codepoints.some(isWideCodePoint) ? 2 : 1;
  return Object.freeze({
    symbol,
    encoding,
    codepoints: Object.freeze(codepoints),
    cellWidth,
  });
}

/**
 * Returns the encoding for a glyph symbol.
 * @param {string} symbol
 * @returns {string}
 */
export function getGlyphEncoding(symbol) {
  return getGlyphMetrics(symbol).encoding;
}

/**
 * Whether a symbol belongs to the 7-bit ASCII glyph set.
 * @param {string} symbol
 * @returns {boolean}
 */
export function isAsciiGlyph(symbol) {
  return getGlyphEncoding(symbol) === GlyphEncoding.ASCII;
}

/**
 * Whether a symbol requires Unicode glyph support.
 * @param {string} symbol
 * @returns {boolean}
 */
export function isUnicodeGlyph(symbol) {
  return getGlyphEncoding(symbol) === GlyphEncoding.UNICODE;
}

/**
 * Returns the number of monospace cells a glyph occupies (1 narrow, 2 wide).
 * @param {string} symbol
 * @returns {number}
 */
export function getGlyphCellWidth(symbol) {
  return getGlyphMetrics(symbol).cellWidth;
}

// ---------------------------------------------------------------------------
// Default category per symbol (initial catalog)
// ---------------------------------------------------------------------------

const DEFAULT_CATEGORY_BY_SYMBOL = {
  '.': GlyphCategory.SWARM,
  ',': GlyphCategory.RUNNER,
  ':': GlyphCategory.SWARM,
  ';': GlyphCategory.SWARM,
  '+': GlyphCategory.SWARM,
  '=': GlyphCategory.SWARM,
  '#': GlyphCategory.TANK,
  '%': GlyphCategory.CORRUPTOR,
  '&': GlyphCategory.ELITE,
  '@': GlyphCategory.BOSS,
  '*': GlyphCategory.SHOOTER,
  '-': GlyphCategory.PROJECTILE,
  '/': GlyphCategory.MELEE,
  '\\': GlyphCategory.MELEE,
  X: GlyphCategory.MELEE,
  '~': GlyphCategory.AREA,
  o: GlyphCategory.SUPPORT,
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Upper bounds for weight and density (configurable defaults).
 */
export const GLYPH_BOUNDS = {
  maxBaseWeight: 1000,
  maxVisualDensity: 1000,
};

/**
 * Validates a glyph definition, throwing an Error on invalid input.
 *
 * @param {Object} def
 * @param {string} def.symbol
 * @param {number} def.baseWeight
 * @param {number} def.visualDensity
 * @returns {void}
 * @throws {TypeError} If any required field is missing or wrong type.
 * @throws {RangeError} If baseWeight, visualDensity, or symbol is out of bounds.
 */
export function validateGlyphDef(def) {
  if (!def || typeof def !== 'object') {
    throw new TypeError('Glyph definition must be an object');
  }
  if (typeof def.symbol !== 'string' || def.symbol.length === 0) {
    throw new TypeError('Glyph definition requires a non-empty symbol string');
  }
  getGlyphMetrics(def.symbol);
  if (typeof def.baseWeight !== 'number' || !Number.isFinite(def.baseWeight)) {
    throw new TypeError('Glyph baseWeight must be a finite number');
  }
  if (def.baseWeight < 0) {
    throw new RangeError(`Glyph baseWeight must be >= 0, got ${def.baseWeight}`);
  }
  if (def.baseWeight > GLYPH_BOUNDS.maxBaseWeight) {
    throw new RangeError(`Glyph baseWeight exceeds upper bound ${GLYPH_BOUNDS.maxBaseWeight}`);
  }
  if (typeof def.visualDensity !== 'number' || !Number.isFinite(def.visualDensity)) {
    throw new TypeError('Glyph visualDensity must be a finite number');
  }
  if (def.visualDensity < 0) {
    throw new RangeError(`Glyph visualDensity must be >= 0, got ${def.visualDensity}`);
  }
  if (def.visualDensity > GLYPH_BOUNDS.maxVisualDensity) {
    throw new RangeError(
      `Glyph visualDensity exceeds upper bound ${GLYPH_BOUNDS.maxVisualDensity}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Glyph class
// ---------------------------------------------------------------------------

/**
 * Represents a Glyph with explicit metadata.
 *
 * @class Glyph
 * @param {Object} params
 * @param {string} params.symbol
 * @param {number} params.baseWeight
 * @param {number} params.visualDensity
 * @param {Array<{type:string, value:number, duration?:number}>} [params.modifiers]
 * @param {string} [params.category]
 */
export class Glyph {
  /**
   * @param {Object} params
   */
  constructor({
    symbol,
    baseWeight,
    visualDensity,
    modifiers = [],
    category,
    elementalAffinity,
    rarity,
  } = {}) {
    validateGlyphDef({ symbol, baseWeight, visualDensity });
    const glyphMetrics = getGlyphMetrics(symbol);
    this.symbol = symbol;
    /** Encoding derived from the symbol: 'ascii' or 'unicode'. */
    this.encoding = glyphMetrics.encoding;
    /** Monospace cell width: 1 for narrow glyphs, 2 for wide Unicode glyphs. */
    this.cellWidth = glyphMetrics.cellWidth;
    this.baseWeight = baseWeight;
    this.visualDensity = visualDensity;
    this.modifiers = modifiers.map((m) => ({ ...m }));
    this.category = category || DEFAULT_CATEGORY_BY_SYMBOL[symbol] || GlyphCategory.PLAYER;
    /** Optional elemental affinity (e.g. fire, ice, corruption). */
    this.elementalAffinity = elementalAffinity;
    /** Optional rarity tier (common, rare, epic, legendary...). */
    this.rarity = rarity;
  }

  /**
   * Returns the current effective weight: W = B + D + M.
   * @returns {number}
   */
  getEffectiveWeight() {
    const M = this.modifiers.reduce((sum, m) => sum + m.value, 0);
    return this.baseWeight + this.visualDensity + M;
  }

  /**
   * Adds a modifier to this glyph (returns a new Glyph).
   * @param {{type: string, value: number, duration?: number}} modifier
   * @returns {Glyph}
   */
  withModifier(modifier) {
    if (!modifier || typeof modifier.type !== 'string') {
      throw new TypeError('Modifier requires a type string');
    }
    if (typeof modifier.value !== 'number') {
      throw new TypeError('Modifier requires a numeric value');
    }
    return new Glyph({
      symbol: this.symbol,
      baseWeight: this.baseWeight,
      visualDensity: this.visualDensity,
      modifiers: [...this.modifiers, { ...modifier }],
      category: this.category,
      elementalAffinity: this.elementalAffinity,
      rarity: this.rarity,
    });
  }

  /**
   * Removes all modifiers of the given type (returns a new Glyph).
   * @param {string} type
   * @returns {Glyph}
   */
  withModifiersOfTypeRemoved(type) {
    return new Glyph({
      symbol: this.symbol,
      baseWeight: this.baseWeight,
      visualDensity: this.visualDensity,
      modifiers: this.modifiers.filter((m) => m.type !== type),
      category: this.category,
      elementalAffinity: this.elementalAffinity,
      rarity: this.rarity,
    });
  }
}

// ---------------------------------------------------------------------------
// Factory functions
// ---------------------------------------------------------------------------

/**
 * Creates a Glyph from a definition.
 *
 * @param {Object} def
 * @returns {Glyph}
 */
export function createGlyph(def) {
  return new Glyph({
    symbol: def.symbol,
    baseWeight: def.baseWeight,
    visualDensity: def.visualDensity,
    modifiers: def.modifiers || [],
    category: def.category,
    elementalAffinity: def.elementalAffinity,
    rarity: def.rarity,
  });
}

/**
 * Computes the effective weight for a glyph (authoritative policy: W = B + D + M).
 * @param {Glyph} glyph
 * @returns {number}
 */
export function calculateEffectiveWeight(glyph) {
  if (!glyph) throw new TypeError('calculateEffectiveWeight requires a Glyph');
  return glyph.getEffectiveWeight();
}

// ---------------------------------------------------------------------------
// Initial glyph catalog (density table from the GDD, configurable)
// ---------------------------------------------------------------------------

const DENSITY_TABLE = {
  '.': 1,
  ',': 2,
  ':': 3,
  ';': 4,
  '+': 5,
  '=': 6,
  '#': 8,
  '%': 9,
  '&': 0, // & used for boss; density from configuration
  '@': 10,
  // Unicode character defaults use explicit config, never code points.
  Ω: 7,
  '☥': 8,
  '♞': 6,
  '✦': 7,
};

/**
 * Returns the visual density for a symbol, from configuration or defaults.
 * @param {string} symbol
 * @returns {number}
 */
export function getVisualDensity(symbol) {
  return DENSITY_TABLE[symbol] ?? 1;
}

/**
 * Creates glyphs from a symbol, with base weight defaulting to density,
 * per the design that base weight is defined by configuration.
 * @param {string} symbol
 * @returns {Glyph}
 */
export function createGlyphFromSymbol(symbol) {
  const density = getVisualDensity(symbol);
  return new Glyph({
    symbol,
    baseWeight: density,
    visualDensity: density,
  });
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export default Glyph;
