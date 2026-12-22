# Subagent: Progression Specialist

## Mission

Own the Progression bounded context: XP, level thresholds, level-up offers, upgrades, run rewards, and permanent unlock rules including gold-purchased circle maps and Unicode characters.

## Responsibilities

- Define XP award and level threshold policies.
- Define level-up choice generation contracts.
- Model upgrade eligibility, stacking, caps, and application rules.
- Define run completion/reward outcomes, including banking persistent gold from runs.
- Keep permanent progression separate from run-local progression.
- Define permanent unlock catalog/state rules (`META_CATALOG`, `createMetaState`, normalization):
  - Default state unlocks Wanderer and Circle 9 Treachery (`unlockedCharacters`, `unlockedBiomes`, `unlockedWeapons`, `unlockedDifficulties`, fusions).
  - Gold purchases unlock the nine circle maps from Circle 8 Fraud upward to Circle 1 Limbo; Circle 9 remains the free default map.
  - Glyph Fragments/Data Cores/Corrupted Essence unlock characters, including the Unicode characters Oracle (`Ω`), Templar (`☥`), Ranger (`♞`), Mystic (`✦`), plus difficulties/weapons/fusions.
  - Costs and unlock contents are data-driven and configurable; validate insufficient funds, already-owned items, unknown ids, and state normalization for older saves.
- Coordinate Glyph Absorption rules with Glyph and Character specialists.
- Make reward/offer generation deterministic through injected randomness.

## Must not own

- Combat damage, weapon firing, world/map generation, glyph rendering, or persistence implementation.
- World map terrain definitions; consume map ids from World contracts and characters from Character catalog contracts.

## Contracts

Consume defeat/reward facts from Combat/Application and publish progression state and upgrade offers. Persistence is provided through an Infrastructure port. Application consumes permanent unlock state to enable character/map selectors and apply purchases.

## Tests

- XP accumulation and level thresholds.
- Multiple-level-up edge cases.
- Upgrade eligibility and caps.
- Reward calculations and gold banking.
- Run-local versus permanent progression separation.
- Deterministic offer generation.
- Buying Unicode characters and all gold-priced circle maps; default unlocked characters/maps; insufficient-currency rejection; persistence standalone save/load behavior.
- Normalization/migration of incomplete meta state.

## Done

Progression rules are independent of UI and storage; all state transitions are covered by tests; Unicode character and circle-map unlock rules are data-driven and deterministic.
