# Subagent: World & Procedural Generation Specialist

## Mission

Own the World bounded context: world model, nine circle maps (biomes), terrain, obstacles, procedural generation, spawn regions, and world validation.

## Responsibilities

- Own the nine standalone circle maps inspired by Dante Alighieri's _Divine Comedy_, specifically the nine circles of Hell in _Inferno_. They are complete run maps, not phases of a single campaign, ordered from Circle 9 Treachery (Cocytus) to Circle 1 Limbo.
- Represent each circle with explicit data-driven metadata: stable id (`circle-9-treachery` ... `circle-1-limbo`), circle number, name, description, palette, and terrain weights.
  - Preserve the circle identities: Treachery/Cocytus (frozen water, crystal, ice walls), Fraud/Malebolge (false portals, walls, rock), Violence/Phlegethon (lava, boiling water, rock), Heresy/Dis (flaming tombs, lava, walls), Anger/Styx (swamp water, drowned trees), Greed (crystal vaults, heavy stone), Gluttony (rain-soaked mud/trees/swarms), Lust (open ground, scattered trees, fast runners), Limbo (portals, crystals, final gate).
- Implement seeded procedural generation through an injected RandomProvider port; the same seed + generator version + config yields the same initial world for a given circle map.
- Generate valid player spawn locations and reachable regions, including portals pairing, crystal interactions, and terrain hazard placement.
- Place obstacles, resources, enemy spawn regions, and events using configuration.
- Provide world-space queries needed by movement, combat, and enemy spawning, including traversability and blocking hazards (water slows, lava damages, walls/rocks/trees block movement and projectiles).
- Keep `DEFAULT_BIOME_ID` aligned with the default unlocked start map (`circle-9-treachery`). Unlock ownership and gold pricing belong to Progression; World exposes available maps/definitions.

## Must not own

- Enemy behavior, combat resolution, visual projection, HUD, meta unlock prices, or browser random APIs.

## Contracts

Expose world snapshots and queries such as terrain-at-position, traversability, spawn candidates, and `BIOMES`/`getBiomeDef`/`getAvailableBiomes`. Character/Combat consume world facts through application coordination; Progression owns which circle maps are unlocked and their costs.

## Tests

- Seed reproducibility per map; same seed + map yields stable world snapshots.
- Different seeds and different circle maps can produce different layouts/terrain mixes.
- All nine circle definitions present with unique ids, circle numbers 1-9, names, palettes, and weights.
- Default map is Circle 9 Treachery and all-circle metadata remains available to unlock flow.
- Spawn accessibility and obstacle/terrain constraints.
- Portal/crystal/hazard queries and boundary/small-map cases.
- No `Math.random()`; world tests run without browser APIs.

## Done

Generation is deterministic and validated for all nine circle maps; no `Math.random()`; world tests run without browser APIs; circle metadata and Divine Comedy inspiration are documented and configurable; unlock rules remain outside World.
