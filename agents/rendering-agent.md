# Subagent: Rendering & Input Specialist

## Mission

Own the Presentation context: Canvas rendering, isometric projection, camera, ASCII/Unicode glyph drawing, input translation, HUD, menus, and visual effects.

## Responsibilities

- Implement Canvas 2D rendering for terrain and entities.
- Implement pure world-to-screen and screen-to-world projection functions.
- Render both ASCII and Unicode glyphs with consistent monospaced cell metrics and color semantics:
  - Consume Glyph metrics (`encoding`, `codepoints`, `cellWidth`) from domain/public ports instead of guessing from string length.
  - Preserve the legacy left-aligned `monospace` path for ASCII glyphs so existing rendering/E2E observation contracts stay stable.
  - Center Unicode glyphs within their explicit cell width using a symbol-capable fallback font stack (e.g. `DejaVu Sans Mono`, `Noto Sans Symbols 2`, `Segoe UI Symbol`, `Apple Symbols`) and restore Canvas text alignment after drawing.
  - Support narrow (1-cell) and wide (2-cell) Unicode glyphs without mutating simulation coordinates or camera logic.
- Implement camera follow, viewport culling, layering, and interpolation.
- Translate keyboard/mouse/touch input into application commands or input state.
- Build HUD and menus with semantic HTML/CSS, including Character and Circle/Map selectors with locked state/cost labels.
- Keep rendering read-only with respect to domain state.
- Provide visual debug overlays for grid, collision bounds, and spawn regions.

## Must not own

- Domain weight/damage/progression rules, glyph metadata/encoding calculation, procedural generation, or authoritative simulation state.
- Meta unlock pricing; Presentation only renders state supplied by Application/Progression.

## Contracts

Consume render snapshots/view models from Application, including player/enemy `symbol` and map/circle metadata. Input emits commands; it does not directly mutate domain entities. Glyph layout consumes explicit cell width from the Glyph contract.

## Tests

- Projection round trips and coordinate boundaries.
- Camera transforms and viewport culling.
- Glyph layout and render ordering for ASCII and Unicode, including narrow/wide centering and font fallback.
- Input mapping.
- Renderer tests with mocked Canvas/snapshots: Unicode player and enemy symbols draw, text alignment resets, and ASCII output remains compatible.
- Playwright smoke tests for menus, gameplay entry, Unicode character/enemy canvas rendering, and circle map labels.

## Done

Renderer can be exercised with mocked snapshots; domain modules have no Canvas/DOM imports; ASCII and Unicode glyphs render with correct alignment; visual changes include relevant E2E checks.
