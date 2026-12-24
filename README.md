# Symbolstorm — A Browser-Based Isometric Action Roguelite

**Symbolstorm** is a fast-paced isometric action roguelite played directly in the browser. Everything in the world — the player, enemies, weapons, projectiles, and effects — is rendered as colored monospaced glyphs (7‑bit ASCII and single‑grapheme Unicode symbols).

### Core loop

1. **Start a run** — choose a character, circle map, and difficulty, then pick your starting weapon from three options.
2. **Move and survive** — navigate the circle map with free movement while your weapons attack automatically.
3. **Fight enemies** — defeat swarms of foes, collect XP, gold, energy, and glyph pickups.
4. **Level up** — choose upgrades and passive abilities every few levels.
5. **Face elites and bosses** — survive until the circle’s boss appears, defeat it, and finish the run in Victory.
6. **Progress permanently** — bank gold and fragments to unlock new circle maps, characters, difficulties, weapons, and fusion recipes for your next run.

---

## Screenshots

### Home

![Symbolstorm main menu](.github/resources/home.png)

### The Nine Circles

![The nine circle maps in Symbolstorm](.github/resources/maps.png)

Individual map captures are available in [`.github/resources/maps/`](.github/resources/maps).

### Gameplay

![Symbolstorm gameplay](.github/resources/gameplay.png)

---

## Features

- **Glyph-based visuals** — every entity is a single grapheme with an explicit cell width (1 narrow, 2 wide). Colorful, monospaced, and CRT-friendly.
- **Nine circle maps** — inspired by Dante’s _Divine Comedy_ (_Inferno_). Circle 9 (Treachery) is free; Circles 1–8 are unlocked with gold earned across runs.
- **Enemy archetypes** — Swarm, Runner, Tank, Shooter, Corruptor, plus Elite and Boss variants with telegraphed area attacks.
- **Automatic weapon attacks** — you control movement and positioning; weapons fire on their own cooldowns.
- **Glyph Fusion** — combine matching owned weapons to create evolved weapons with new patterns.
- **Permanent progression** — finished runs award Glyph Fragments, Data Cores, Corrupted Essence, and gold to spend on unlocks.
- **Dynamic music** — consonant, harmonic background music whose tension escalates over time, phase changes, and enemy presence.
- **Accessibility and input** — keyboard (WASD, Shift, Space, Esc), gamepad auto-detection, and touch controls (drag to move, on‑screen buttons).

---

## Controls

### Keyboard

| Action               | Key     |
| -------------------- | ------- |
| Move                 | `WASD`  |
| Dash                 | `Shift` |
| Special ability      | `Space` |
| Interact / pickups   | `E`     |
| Glyph Fusion menu    | `F`     |
| Pause / resume       | `Esc`   |
| Restart from results | `Enter` |

### Gamepad (auto‑detected)

- Left stick / D‑pad: move
- `A`: dash
- `B`: interact
- `X`: special ability
- `Y`: Glyph Fusion menu
- `Start`: pause / resume

### Touch

- Drag on the canvas to move, release to stop.
- On‑screen **Dash**, **Special**, and **Interact** buttons plus a **Pause** button.

---

## Getting Started

Requires Node.js 22.12 or newer.

```bash
# Install dependencies
npm install

# Start the development server (Vite on port 3000)
npm run dev
```

Open `http://localhost:3000/` on your host, or `http://<host-LAN-address>:3000/` on a phone on the same network.

---

## Scripts

| Command                 | Description                                                                       |
| ----------------------- | --------------------------------------------------------------------------------- |
| `npm run dev`           | Start the Vite development server                                                 |
| `npm run build`         | Production build with Vite                                                        |
| `npm run lint`          | Run ESLint over `src/`                                                            |
| `npm test`              | Run Vitest unit and integration tests                                             |
| `npm run test:coverage` | Run tests with coverage thresholds (90% statements/lines/functions, 80% branches) |
| `npm run test:e2e`      | Run Playwright end‑to‑end tests                                                   |
| `npm run ci`            | Run lint → coverage → build (the CI entry point)                                  |

The GitHub Actions **CI** workflow runs formatting, linting, coverage‑gated tests, build, and Playwright E2E on pushes and pull requests to `main`; the branch ruleset requires CI to pass before merging. Playwright’s Chromium browser must be installed (`npx playwright install chromium`) for the browser tests.

---

## Tech Stack

- **Runtime**: modern browsers (HTML5 Canvas 2D)
- **Build tool**: Vite
- **Language**: JavaScript ES modules with JSDoc (`checkJs` enabled where practical)
- **Testing**: Vitest (unit + integration), Playwright (E2E)
- **Linting**: ESLint + Prettier

---

## Project Structure

```
src/
  domain/          # Domain entities and value objects (glyph, character, combat, weapon, world, progression)
  application/     # Use cases, orchestration, ports
  infrastructure/  # PRNG, storage, browser adapters, audio
  presentation/    # Canvas renderer, isometric projection, input, HUD, menus
config/            # Game configuration (run, difficulty, spawning, music)
tests/             # Vitest unit/integration + Playwright E2E
```

---

## License

MIT License — see [LICENSE](LICENSE) for details.
