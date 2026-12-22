/**
 * @vitest
 * Glyph domain tests — deterministic, no browser dependencies.
 */
import { describe, it, expect } from 'vitest';
import {
  createGlyph,
  calculateEffectiveWeight,
  Glyph,
  GlyphCategory,
  GlyphEncoding,
  validateGlyphDef,
  GLYPH_BOUNDS,
  getVisualDensity,
  getGlyphMetrics,
  getGlyphEncoding,
  isAsciiGlyph,
  isUnicodeGlyph,
  getGlyphCellWidth,
} from '../../src/domain/glyph/index.js';

describe('Glyph Domain', () => {
  describe('createGlyph', () => {
    it('creates a glyph with baseWeight and visualDensity', () => {
      const g = createGlyph({ symbol: '@', baseWeight: 10, visualDensity: 10 });
      expect(g.symbol).toBe('@');
      expect(g.baseWeight).toBe(10);
      expect(g.visualDensity).toBe(10);
      expect(g.category).toBe(GlyphCategory.BOSS); // '@' maps to BOSS
    });

    it('allows explicit category override', () => {
      const g = createGlyph({
        symbol: '#',
        baseWeight: 8,
        visualDensity: 8,
        category: GlyphCategory.TANK,
      });
      expect(g.category).toBe(GlyphCategory.TANK);
    });

    it('initializes with empty modifiers', () => {
      const g = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });
      expect(g.modifiers).toHaveLength(0);
    });
  });

  describe('calculateEffectiveWeight (W = B + D + M)', () => {
    it('computes base + density when no modifiers', () => {
      const g = createGlyph({ symbol: '@', baseWeight: 10, visualDensity: 10 });
      expect(calculateEffectiveWeight(g)).toBe(20);
    });

    it('includes positive modifiers', () => {
      const g = createGlyph({ symbol: '@', baseWeight: 10, visualDensity: 10 });
      const g2 = g.withModifier({ type: 'temporary', value: 5, duration: 100 });
      expect(calculateEffectiveWeight(g2)).toBe(25);
    });

    it('includes negative modifiers', () => {
      const g = createGlyph({ symbol: '@', baseWeight: 10, visualDensity: 10 });
      const g2 = g.withModifier({ type: 'corruption', value: -3, duration: 0 });
      expect(calculateEffectiveWeight(g2)).toBe(17);
    });

    it('is deterministic for same inputs', () => {
      const a = createGlyph({ symbol: '#', baseWeight: 8, visualDensity: 8 });
      const b = createGlyph({ symbol: '#', baseWeight: 8, visualDensity: 8 });
      const a2 = a.withModifier({ type: 'perm', value: 2, duration: 0 });
      const b2 = b.withModifier({ type: 'perm', value: 2, duration: 0 });
      expect(calculateEffectiveWeight(a2)).toBe(calculateEffectiveWeight(b2));
    });
  });

  describe('withModifier / withModifiersOfTypeRemoved', () => {
    it('adds a modifier and returns a new Glyph', () => {
      const g = createGlyph({ symbol: '.', baseWeight: 1, visualDensity: 1 });
      const g2 = g.withModifier({ type: 'temp', value: 3, duration: 10 });
      expect(calculateEffectiveWeight(g)).toBe(2);
      expect(calculateEffectiveWeight(g2)).toBe(5);
    });

    it('removes modifiers by type', () => {
      const g = createGlyph({ symbol: '#', baseWeight: 8, visualDensity: 8 });
      const g2 = g.withModifier({ type: 'a', value: 2, duration: 0 });
      const g3 = g2.withModifier({ type: 'b', value: 4, duration: 0 });
      const g4 = g3.withModifiersOfTypeRemoved('a');
      expect(calculateEffectiveWeight(g4)).toBe(20); // 8 + 8 + 4 (b remains)
    });
  });

  describe('validateGlyphDef', () => {
    it('accepts a valid definition', () => {
      expect(() =>
        validateGlyphDef({ symbol: '.', baseWeight: 1, visualDensity: 1 }),
      ).not.toThrow();
    });

    it('rejects missing symbol', () => {
      expect(() => validateGlyphDef({ baseWeight: 1, visualDensity: 1 })).toThrow();
    });

    it('rejects negative baseWeight', () => {
      expect(() => validateGlyphDef({ symbol: '.', baseWeight: -1, visualDensity: 1 })).toThrow();
    });

    it('rejects negative visualDensity', () => {
      expect(() => validateGlyphDef({ symbol: '.', baseWeight: 1, visualDensity: -1 })).toThrow();
    });

    it('enforces upper bounds', () => {
      expect(() =>
        validateGlyphDef({
          symbol: '.',
          baseWeight: GLYPH_BOUNDS.maxBaseWeight + 1,
          visualDensity: 1,
        }),
      ).toThrow();
    });
  });

  describe('getVisualDensity (catalog)', () => {
    it('returns configured density for known symbols', () => {
      expect(getVisualDensity('.')).toBe(1);
      expect(getVisualDensity('#')).toBe(8);
      expect(getVisualDensity('@')).toBe(10);
    });

    it('returns configured density for Unicode symbols too', () => {
      expect(getVisualDensity('Ω')).toBe(7);
      expect(getVisualDensity('☥')).toBe(8);
      expect(getVisualDensity('♞')).toBe(6);
      expect(getVisualDensity('✦')).toBe(7);
    });

    it('returns default density for unknown symbols', () => {
      expect(getVisualDensity('?')).toBe(1);
      expect(getVisualDensity('☃')).toBe(1);
    });
  });

  describe('ASCII and Unicode symbol support', () => {
    it('classifies ASCII glyphs as single-cell ASCII', () => {
      for (const symbol of ['@', '#', '.', '\\', '~', 'X']) {
        expect(isAsciiGlyph(symbol)).toBe(true);
        expect(isUnicodeGlyph(symbol)).toBe(false);
        expect(getGlyphEncoding(symbol)).toBe(GlyphEncoding.ASCII);
        expect(getGlyphCellWidth(symbol)).toBe(1);
        expect(getGlyphMetrics(symbol)).toMatchObject({
          symbol,
          encoding: 'ascii',
          cellWidth: 1,
        });
      }
    });

    it('classifies single-cell Unicode glyphs as narrow Unicode', () => {
      for (const symbol of ['Ω', '☥', '♞', '✦', '§', '♛', '☠', '∞']) {
        expect(isAsciiGlyph(symbol)).toBe(false);
        expect(isUnicodeGlyph(symbol)).toBe(true);
        expect(getGlyphEncoding(symbol)).toBe(GlyphEncoding.UNICODE);
        expect(getGlyphCellWidth(symbol)).toBe(1);
        expect(getGlyphMetrics(symbol).codepoints).toHaveLength(1);
      }
    });

    it('reports wide Unicode glyphs with an explicit two-cell width', () => {
      expect(getGlyphCellWidth('漢')).toBe(2);
      expect(getGlyphCellWidth('Ａ')).toBe(2); // fullwidth Latin A
      expect(getGlyphMetrics('漢')).toMatchObject({
        encoding: 'unicode',
        cellWidth: 2,
      });
    });

    it('stores encoding and cell width on Glyph instances', () => {
      const unicode = createGlyph({ symbol: '☥', baseWeight: 9, visualDensity: 8 });
      expect(unicode.encoding).toBe(GlyphEncoding.UNICODE);
      expect(unicode.cellWidth).toBe(1);
      expect(calculateEffectiveWeight(unicode)).toBe(17);
      const wide = createGlyph({ symbol: '漢', baseWeight: 5, visualDensity: 4 });
      expect(wide.encoding).toBe(GlyphEncoding.UNICODE);
      expect(wide.cellWidth).toBe(2);
      expect(calculateEffectiveWeight(wide)).toBe(9);
    });

    it('does not derive weight from code points', () => {
      const first = createGlyph({ symbol: 'Ω', baseWeight: 7, visualDensity: 5 });
      const second = createGlyph({ symbol: '☠', baseWeight: 7, visualDensity: 5 });
      expect(first.symbol).not.toBe(second.symbol);
      expect(calculateEffectiveWeight(first)).toBe(calculateEffectiveWeight(second));
    });

    it('rejects multi-grapheme or empty symbols instead of treating them as one cell', () => {
      expect(() => getGlyphMetrics('')).toThrow(TypeError);
      expect(() => getGlyphMetrics('@@')).toThrow(RangeError);
      expect(() => validateGlyphDef({ symbol: '@@', baseWeight: 1, visualDensity: 1 })).toThrow(
        RangeError,
      );
      expect(() => validateGlyphDef({ symbol: '☥✦', baseWeight: 1, visualDensity: 1 })).toThrow(
        RangeError,
      );
    });

    it('preserves encoding and metadata through modifier copies', () => {
      const glyph = createGlyph({
        symbol: '✦',
        baseWeight: 4,
        visualDensity: 6,
        elementalAffinity: 'light',
        rarity: 'rare',
      });
      const modified = glyph.withModifier({ type: 'temp', value: 3 });
      const removed = modified.withModifiersOfTypeRemoved('temp');
      expect(modified.symbol).toBe('✦');
      expect(modified.encoding).toBe(GlyphEncoding.UNICODE);
      expect(modified.elementalAffinity).toBe('light');
      expect(removed.encoding).toBe(GlyphEncoding.UNICODE);
      expect(removed.rarity).toBe('rare');
      expect(calculateEffectiveWeight(removed)).toBe(10);
    });
  });
});
