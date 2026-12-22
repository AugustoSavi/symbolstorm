# Enemy Configuration Reference (`config/enemies.json`)

This JSON file defines the base stats for all enemy archetypes and the player. Stats are used by `src/domain/character/Character.js` to create enemy and player characters.

## Structure

```json
{
  "archetypes": {
    "swarm": {
      "hp": 10,
      "maxHp": 10,
      "baseSpeed": 4,
      "baseDamage": 3,
      "spawnRate": 0.5,
      "description": "Small enemies that quickly approach the player"
    },
    "runner": {
      "hp": 20,
      "maxHp": 20,
      "baseSpeed": 8,
      "baseDamage": 5,
      "spawnRate": 0.7,
      "description": "Fast enemies prioritizing speed over life"
    }
    // ...other archetypes
  },
  "player": {
    "hp": 100,
    "maxHp": 100,
    "baseSpeed": 5,
    "baseDamage": 10,
    "description": "Player-controlled character"
  }
}
```

## Fields

| Field         | Type     | Description                                                               |
| ------------- | -------- | ------------------------------------------------------------------------- |
| `hp`          | `number` | Starting HP                                                               |
| `maxHp`       | `number` | Maximum HP cap                                                            |
| `baseSpeed`   | `number` | Base movement speed before weight modifiers                               |
| `baseDamage`  | `number` | Base damage per attack                                                    |
| `spawnRate`   | `number` | Weight used by the spawner within the archetype family (see "Spawn Rate") |
| `description` | `string` | Human-readable description (editor aid)                                   |

## Derived Stats

Stats from this config are **not final values**. During gameplay, the following modifiers apply via `getDerivedStats()` in `Character.js`:

- **HP**: `maxHp * (1 + 0.25 * weight)`
- **Speed**: `Math.max(0.1, baseSpeed / (1 + 0.08 * weight))`
- **Damage**: `baseDamage * (1 + 0.15 * weight)`
- **Knockback Resistance**: `1 + weight * 0.1`

Where `weight` comes from the character's glyph via `calculateEffectiveWeight()`.

## Spawn Rate

`spawnRate` weights enemy type selection in the spawner. Eligible catalog
types are grouped by archetype, and each type's weight is its `spawnRate`
divided by its archetype family's size. This balances the mix of archetypes
without changing per-tick behavior.

## Spawning configuration (`config/spawning.json`)

The spawner parameters live in `config/spawning.json`:

| Field                       | Type     | Description                                                       |
| --------------------------- | -------- | ----------------------------------------------------------------- |
| `initialPopulation`         | `number` | Enemies present shortly after a run starts                        |
| `populationGrowthPerSecond` | `number` | How fast the gradual population target grows over simulation time |
| `spawnsPerSecond`           | `number` | Spawn budget accrual rate (capped by `maxSpawnBurst`)             |
| `maxSpawnBurst`             | `number` | Maximum pending spawn credits at once                             |
| `placementAttempts`         | `number` | Random placement attempts per spawn                               |
| `minDistance`               | `number` | Minimum distance from the player for a spawn tile                 |
| `maxDistance`               | `number` | Maximum distance from the player for a spawn tile                 |

Enemy types come from the catalog in `src/domain/character/EnemyCatalog.js`
(256 distinct types: 200 preserved ASCII entries plus 56 Unicode variants, 8
distinct single-grapheme Unicode symbols per archetype). Unicode variants have
explicit weights/stats and staged `availableAtSeconds` tiers
(`60/120/180/240` seconds) so the opening minute keeps the ASCII composition.
The simultaneous active enemy cap is `MAX_ENEMIES = 200`
(`src/application/game/EnemySpawner.js`), enforced by the gradual target
`min(MAX_ENEMIES, initialPopulation + floor(time * populationGrowthPerSecond))`.
Spawned enemies expose catalog identity (`typeId`, `name`, `archetype`,
`symbol`) in the game snapshot. Symbols are validated through
`src/domain/glyph/index.js` as single-grapheme ASCII or Unicode glyphs; weight
and density are always explicit catalog data, never derived from code points.

## Adding New Archetypes

1. Add a new key under `archetypes` in `config/enemies.json`.
2. Ensure the key name matches the string used in `CharacterArchetype` enum (e.g., `MY_ARCHETYPE`).
3. The `createEnemy({ archetype })` function will automatically pick up the base stats.

## Balance Notes

- Lower `baseSpeed` = slower enemies (tanks).
- Higher `baseDamage` = more dangerous per hit.
- `spawnRate` weights archetype-family selection in the spawner; it is not a per-tick probability.
- The `weight` formula makes heavier glyphs (`@`, `#`) reduce speed more and increase damage/knockback resistance.
- Weights and densities for Unicode enemy entries are explicit catalog fields, not derived from Unicode code points.
- This config is the **single source of truth** for ASCII archetype stats; changing values here balances the entire game without touching code.
