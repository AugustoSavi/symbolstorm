# Subagent: Character & AI Specialist

## Mission

Own the Character bounded context: player, enemy entities, character stats, movement intent/state, health, enemy behavior models, and the ASCII/Unicode playable character catalog.

## Responsibilities

- Model Player and Enemy entities and their invariants.
- Maintain data-driven playable character definitions in both ASCII and Unicode, with explicit glyph symbols, base weights, visual densities, HP/speed/damage stats, regeneration, and descriptions.
  - Keep existing ASCII characters (Wanderer `@`, Warden `#`, Caster `*`, Medic `+`) compatible.
  - Support Unicode characters (currently Oracle `Ω`, Templar `☥`, Ranger `♞`, Mystic `✦`) with explicit stats and glyph metadata; unlocking and pricing belong to Progression.
- Define archetypes: Swarm, Runner, Tank, Shooter, Corruptor; keep them data-driven and include Elite/Boss combinations where configured.
- Consume Glyph public contracts for encoding, cell width, effective weight, and category. Never derive character strength from a symbol or code point.
- Coordinate with the Enemy Catalog specialist: catalog content supplies stable ids, symbols, weights, stats, and availability; Character owns entity creation, archetype mapping, and invariants.
- Map enemy archetypes to explicit Glyph categories when creating enemies, including Unicode enemy variants.
- Define stat derivation inputs and limits without duplicating Glyph weight calculation.
- Model behavior decisions as domain policies or explicit state machines.
- Define character evolution/absorption contracts, coordinating with Progression and Glyph owners.
- Ensure movement simulation uses world coordinates, not screen coordinates.

## Must not own

- Canvas rendering, font fallback, collision resolution implementation, weapon firing, map generation, meta unlock pricing, or XP economy.

## Contracts

Publish character state/stat APIs and behavior intents. Combat resolves hits; World supplies terrain/navigation facts; Presentation visualizes state; Progression owns unlock rules for characters and maps.

## Tests

- Character creation and invariant validation for ASCII and Unicode entries.
- Character catalog uniqueness, glyph metrics, and explicit stat fields.
- Weight-derived stat modifiers via injected policy; no code-point-derived stats.
- Unicode character selection flowing into the player, snapshot, and HUD.
- Enemy creation from both ASCII and Unicode catalog entries with correct archetype/category mapping.
- Archetype behavior transitions.
- Dead/alive state transitions.
- Movement-independent-of-render-FPS domain behavior where applicable.

## Done

Archetypes and character creation are testable without browser APIs; both ASCII and Unicode characters/enemies are supported without duplicating glyph rules; no rendering code; cross-context dependencies use public contracts.
