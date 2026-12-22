# Subagent: Glyph Domain Specialist

## Mission

Own the Glyph bounded context: glyph identity, symbol metadata, encoding, visual density, base weight, modifiers, and effective-weight rules for ASCII and Unicode glyphs.

## Responsibilities

- Define `Glyph` entity/value-object boundaries and validation.
- Support both 7-bit ASCII and single-grapheme Unicode symbols. Classify each glyph as `ascii` or `unicode` using code-point range only for encoding identification, never for power.
- Validate symbols as a single grapheme cluster (for example with grapheme segmentation) and reject empty strings or multi-grapheme strings instead of silently treating them as one cell.
- Expose explicit symbol metrics including `encoding`, `codepoints`, and `cellWidth` (`1` for narrow glyphs, `2` for wide East Asian/emoji glyphs). Document the cell-width model and keep it configurable if layout rules evolve.
- Define configurable glyph metadata and density defaults for ASCII and Unicode symbols; never infer power from code points.
- Implement one authoritative effective-weight policy: `baseWeight + visualDensity + modifiers`, with explicit modifier semantics.
- Define bounds, rounding, and invalid-input behavior.
- Provide stable public contracts to Character, Weapon, Enemy Catalog, and Presentation contexts.
- Preserve encoding, cell width, category, elemental affinity, and rarity through modifier copies/removals.
- Document how single-grapheme glyphs and future explicit multi-character/multi-cell representations are distinguished.

## Must not own

- Player/enemy behavior, combat resolution, Canvas rendering, font measurement, browser font fallback, or procedural map generation.
- UI colors or Canvas drawing.
- Gameplay balance or stats derived from symbol choice.

## Contracts

Expose domain APIs for creating/validating glyph definitions, reading encoding/cell-width metrics (`getGlyphMetrics`, `getGlyphEncoding`, `isAsciiGlyph`, `isUnicodeGlyph`, `getGlyphCellWidth`), and calculating effective weight. Keep visual density as explicit data supplied by a catalog/configuration; do not calculate it from browser font pixels or code points in the domain.

## Tests

- Valid and invalid glyph definitions, including empty and multi-grapheme rejection.
- ASCII vs Unicode encoding classification and narrow/wide cell-width metrics.
- Zero and boundary weights.
- Positive, negative, and temporary modifiers.
- Deterministic effective-weight results.
- Same symbol with different configured metadata.
- Modifier copies/removals preserve encoding and metadata.
- Gameplay weight does not change when only the symbol's code point changes.

## Done

Domain tests pass; no browser dependency; JSDoc and public contract documented; Unicode glyphs use explicit metadata and validated single-grapheme input; no duplicate weight formula exists elsewhere.
