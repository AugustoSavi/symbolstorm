# Symbolstorm — Agent Kit

[![CI](https://github.com/AugustoSavi/symbolstorm/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/AugustoSavi/symbolstorm/actions/workflows/ci.yml?query=branch%3Amain)
![Coverage](https://img.shields.io/badge/coverage-95.8%25-brightgreen)

- `AGENTS.md`: repository-wide project and engineering instructions.
- `GAME_DESIGN_DOCUMENT.MD`: game design document and concept definition.
- `agents/*.md`: specialist role briefs for subagents.

These Markdown files define portable roles and boundaries. They do not, by themselves, register autonomous agents in every coding-agent platform. If your platform supports repository-local agent definitions, map each brief to that platform's required configuration format.

Suggested delegation:

1. Integration Architect breaks down cross-context work and defines contracts.
2. Domain specialists implement their owned modules in parallel after contracts are agreed.
3. Rendering and Infrastructure implement adapters against those contracts.
4. Quality Specialist adds/maintains tests and CI.
5. Integration Architect reviews and integrates the result.

Do not run multiple agents editing the same files concurrently.

## Screenshots

### Home

![Symbolstorm main menu](.github/resources/home.png)

### The Nine Circles

![The nine circle maps in Symbolstorm](.github/resources/maps.png)

Individual map captures are available in
[`.github/resources/maps/`](.github/resources/maps).

### Gameplay

![Symbolstorm gameplay](.github/resources/gameplay.png)

## Running locally

Requires Node.js 22.12 or newer. Run `npm install`, then `npm run dev`. Vite
listens on port 3000 on all network interfaces. Open `http://localhost:3000/`
on the host, or `http://<host-LAN-address>:3000/` on a phone connected to the
same network.
Your firewall must allow connections to that port.

Use WASD on a keyboard. On a touchscreen, drag on the game area to move and
release to stop. Weapons attack automatically. USB and Bluetooth controllers are
detected automatically (including Microsoft controllers): the left stick and
D-pad move, A dashes, B interacts, X uses the special ability, Y opens Glyph
Fusion, and Start pauses/resumes. Open **Remap Controls** to change any
keyboard or controller binding; defaults are included and changes are stored
locally.

Each defeated enemy grants `5 × (current level + 1)` XP. For example, each
kill at level 1 grants 10 XP. On level-up, choose an upgrade to resume play.

Run `npm test` for unit/integration tests, `npm run test:coverage` to enforce
the 90% statements/lines/functions and 80% branches thresholds,
`npm run test:e2e` for browser tests, `npm run lint` for linting and
`npm run build` for the production build. The GitHub Actions `CI` workflow runs
formatting, linting, coverage-gated tests, build, and Playwright E2E on pushes
and pull requests to `main`; the branch ruleset requires the `CI` check to pass
before merging. Playwright's Chromium browser must be installed
(`npx playwright install chromium`) for the browser tests.

## ASCII and Unicode glyphs

- Player and enemy glyphs may be **7-bit ASCII** or **single-grapheme Unicode**.
  `src/domain/glyph/index.js` classifies each symbol as `ascii` or `unicode`,
  rejects empty or multi-grapheme strings, and exposes explicit metrics:
  `codepoints` and `cellWidth` (`1` for narrow glyphs, `2` for wide
  East Asian/emoji glyphs). Gameplay weight is always calculated from explicit
  `baseWeight` + `visualDensity` + modifiers, never from code points.
- Playable characters (`src/domain/character/CharacterCatalog.js`):
  - ASCII: Wanderer (`@`), Warden (`#`), Caster (`*`), Medic (`+`).
  - Unicode: Oracle (`Ω`, strong rune caster), Templar (`☥`, sturdy
    regenerator), Ranger (`♞`, fast skirmisher), Mystic (`✦`, glass-cannon
    adept).
    Unicode characters are unlocked in Permanent Progression with Glyph
    Fragments/Data Cores and appear in the character selector once purchased.
- Entities render ASCII glyphs with the legacy left-aligned `monospace` path and
  Unicode glyphs centered within their cell width using a symbol-capable font
  fallback stack (`DejaVu Sans Mono`, `Noto Sans Symbols 2`, `Segoe UI Symbol`,
  `Apple Symbols`), so both kinds keep isometric grid alignment without
  mutating domain state.

## Enemy population

- The game exposes a catalog of 256 distinct enemy types in
  `src/domain/character/EnemyCatalog.js` (`ENEMY_CATALOG`), with explicit base
  stats and deterministic ids (`enemy-001` ... `enemy-256`). The first 200
  entries use ASCII glyphs; the final 56 are Unicode variants (8 distinct
  Unicode symbols per archetype) with explicit weights, stats, and spawn rates.
  Unicode variants become eligible from 60 seconds onward (available in tiers
  at 60/120/180/240 seconds), so the opening minute keeps the established ASCII
  composition before the roster expands. `availableAtSeconds` remains
  configurable per entry.
- At most 200 enemies are active at the same time; the cap is `MAX_ENEMIES = 200`
  (`src/application/game/EnemySpawner.js`). Population grows gradually according
  to `config/spawning.json`.
- Spawned enemies carry catalog identity (`typeId`, `name`, `archetype`,
  `symbol`) in the game snapshot.
- The renderer draws a mini life bar above each enemy glyph, proportional to
  its `hp / maxHp` from the snapshot.
- Attack animations live in the snapshot `effects`: projectile weapons draw
  a glyph flying from the player to the target with a trail and a delayed
  blood splatter on impact; non-projectile hits (melee/area/support) draw a
  blood splatter directly on the target; enemy contact attacks draw an
  expanding impact ring.
- The upgrade catalog has 19 upgrades: the 4 base stat upgrades plus 15 new
  ones — Attack Range +, Double Hit, Critical Chance +, Critical Damage +,
  Life Steal, Armor, Regeneration, Execute, First Strike, Giant Slayer,
  Swarm Slayer, XP Gain +, Thorns, Dodge, and Bloodlust. Each new upgrade has
  a description shown on the level-up modal and a stack cap.
- Enemy contact damage is limited to one attack per enemy every 0.5s
  (`CONTACT_ATTACK_COOLDOWN`), preventing DPS spikes while an enemy overlaps
  the player.
- Contact ("collision") only happens when characters are very close
  (`charactersCollide` uses a fixed contact radius of 0.5 per character,
  independent of glyph weight), so heavier enemies no longer drag the
  player into contact just by being near.
- The game-over screen lists the last 5 enemies that damaged the player,
  aggregated per enemy: enemy id, total damage dealt, number of hits,
  the simulation time the enemy appeared, and its distance from the player
  at spawn.
- At every 5th level the player gets a bonus weapon selection (an additional
  weapon from the base catalog, excluding already owned weapons).
- The HUD additionally shows FPS, current damage, current weapon cooldown,
  current velocity, all equipped weapons with their damage/cooldown/remaining
  cooldown, the chosen upgrades, HP/XP/Energy bars, phase, world, difficulty,
  weight, resources, and passive abilities.

## Main menu, controls, and settings

- The app boots into `#main-menu` with selectors for **Character**, **Circle /
  Map**, and **Difficulty**. Locked entries are disabled; locked circle maps
  show their gold cost (for example `100 gold`), and unlocks are read from
  permanent progression.
- **Start New Game** uses the selected character/circle map/difficulty and
  opens the three-choice weapon selection modal.
- **View Enemy Stats** shows base archetype stats. **Permanent Progression**
  opens the unlock shop where gold buys circle maps and other currencies unlock
  characters, difficulties, weapons, and fusions. **Controls & Buttons** opens a
  guide table listing the function of every keyboard/touch control, menu
  button, results button, and dialog action. **Settings** toggles sound and
  adjusts volume; settings persist locally.
- **Remap Controls** lists every keyboard and controller action with its
  default binding. Click a binding to capture a new key or controller button
  (conflicts swap automatically), reset to defaults at any time, and use the
  auto-detected controller status shown in the menu. Gamepads also navigate
  menus with D-pad or left stick. Up/down moves focus. Press A on **Character**,
  **Circle / Map**, or **Difficulty** to open a list of choices, including locked
  options and map prices. Use A to confirm an unlocked option or B to go back
  without changing it. Left/right on the main menu still quick-switches between
  unlocked choices.
- Keyboard controls: `WASD` move, `Shift` dash (brief immunity, 3s cooldown),
  `Space` special ability (20 energy, 8s cooldown, damages nearby enemies),
  `E` interact (paired portals, crystal harvesting for energy, nearby pickups),
  `F` Glyph Fusion menu, `Esc` pause/resume or close dialogs, `Enter` restart
  from results.
- Controller controls: left stick / D-pad move, `A` dash, `B` interact, `X`
  special ability, `Y` Glyph Fusion menu, `Start` pause/resume.
- Touch controls: drag on the canvas to move, plus on-screen **Dash**,
  **Special**, and **Interact** buttons and a **Pause** button.
- The pause menu offers Resume, Fuse Weapons, Controls & Buttons, Remap
  Controls, Settings, and Quit to Main Menu.

## Run systems

- **Run timeline** (`config/run.json`): a 1200-second run passes through
  Survival, Growth, Pressure, Chaos, and Boss phases. A run boss spawns at
  960s, escalates through three phases (summoning adds at phase 2 and gaining
  speed/damage at phase 3), and defeating it ends the run in Victory.
- **Procedural world events** begin after 720s at 30s intervals: glyph-storm,
  corruption-wave, mass-invasion, heavy-spawn, and data-collapse.
- **Nine circle maps**: inspired by Dante Alighieri's _Divine Comedy_ — more
  specifically the nine circles of Hell in _Inferno_ — each circle is a
  **standalone run map** (not a phase of a single campaign), with its own
  seeded terrain mix, palette, and circle identity. The maps are listed from
  the deepest circle upward (IDs in `src/domain/world/World.js`):
  - 9 — Treachery / Cocytus (`circle-9-treachery`): frozen lake, slippery
    water, crystal prisons, walls of ice.
  - 8 — Fraud / Malebolge (`circle-8-fraud`): false portals, stone walls,
    rocks, hidden shooters (`100 gold`).
  - 7 — Violence / Phlegethon (`circle-7-violence`): boiling blood/lava,
    water, scorched rock (`225 gold`).
  - 6 — Heresy / Dis (`circle-6-heresy`): flaming tombs, lava, stone, walls
    (`375 gold`).
  - 5 — Anger / Styx (`circle-5-anger`): swamp water, drowned trees,
    corrupted spirits (`550 gold`).
  - 4 — Greed (`circle-4-greed`): crystal vaults, heavy stone, rock
    (`750 gold`).
  - 3 — Gluttony (`circle-3-gluttony`): rain-soaked mud, trees, rock
    (`1000 gold`).
  - 2 — Lust (`circle-2-lust`): windy open ground, scattered trees, fast
    runners (`1300 gold`).
  - 1 — Limbo (`circle-1-limbo`): the final gate with portals and crystals
    (`1650 gold`).

  The deepest circle (9) is unlocked by default. The player starts there and
  buys the higher circles with gold collected and banked during runs; the map
  selector enables each circle once purchased. Unicode enemies join the spawn
  pool alongside the ASCII catalog. Every circle has deterministic seeded
  terrain generation and its own palette. Water slows movement (60%), lava
  deals periodic damage, portals pair teleport destinations, and crystals
  restore energy on interaction. Walls, rocks, and trees block both movement
  and projectile weapons; melee can attack over obstacles.

- **Enemies**: Swarm, Runner (periodic charge), Tank, Shooter (ranged
  projectiles), Corruptor (buffs nearby allies and slows nearby player), plus
  Elite and Boss telegraphed area attacks that can be escaped by leaving the
  ring. Enemy movement separates neighbors and respects blocked terrain.
- **Pickups and resources**: nearby kills award XP directly; distant kills drop
  XP orbs that are pulled within magnet range. Gold, energy, fragments, essence,
  and glyph pickups are collected; glyph absorption raises effective weight up
  to the configured cap (40).
- **Weapons and fusion**: six weapon slots and six passive slots. Every 5th
  level offers a bonus weapon, and every 3rd level offers a passive choice.
  Glyph Fusion consumes matching owned weapons to create an evolved weapon
  (recipes include Particle + Particle2 → Wave, Star + Wave → Corruptor, and
  Blade + Blade2 → Slash); some recipes are unlocked through permanent
  progression. Support weapons include Magnet (extended pickup pull),
  Corruptor (weakens enemies), and Fortress (reduces contact damage).
- **Permanent progression** (`MetaProgression`): finished runs award Glyph
  Fragments, Data Cores, Corrupted Essence, and persistent gold based on kills,
  level, survival time, resources, and victory. Gold buys the remaining eight
  circle maps (Circle 9 is the free default); the other currencies unlock
  characters, difficulties, the Fortress weapon, and fusion recipes.
  Everything is persisted in `localStorage`.
- **Difficulties** (`config/difficulties.json`): Normal, Veteran (+15% enemy HP,
  +10% enemy damage, +10% XP), and Nightmare (+35% enemy HP, +25% enemy damage,
  +25% XP).

## Tests

- `tests/architecture/dependencies.test.js` checks allowed runtime dependencies
  and detects module cycles without adding a dependency. It scans relative ES
  module imports, re-exports, and literal dynamic imports under `src/`, with an
  exception for local JSON in `config/`. It does not check JSDoc type references,
  computed imports, or browser API use.
- `npm test` runs Vitest unit and integration suites, including baseline
  determinism, combat, progression, enemy behaviors, timeline/boss/events,
  abilities/pickups/terrain, weapons/fusions, adapters, meta progression,
  ASCII/Unicode glyph metrics, and Unicode character/enemy rendering.
- `npx playwright test` runs the desktop/tablet/mobile E2E suites, including
  the controls guide, settings persistence, meta purchase/unlock flow, circle
  map purchase with gold, pause and fusion dialogs, passive selection, touch
  action buttons, Unicode character/enemy canvas rendering, and results restart
  flow.
