# AGENTS.md — Symbolstorm

## 1. Project mission

Build **Symbolstorm**, a browser-based isometric action roguelite in which the world, characters, enemies, weapons, projectiles, and effects are represented primarily by colored monospaced glyphs (both 7-bit ASCII and single-grapheme Unicode symbols).

The core gameplay loop is: generate a seeded world → move and survive → fight enemies → collect experience/resources → upgrade or fuse weapons → defeat elites/bosses → finish or lose the run.

The defining mechanic is **Glyph Weight**: a configurable value derived from base weight, visual density, and modifiers. Weight influences gameplay attributes, but it must not be treated as a universal measure of danger; archetypes and behavior matter too.

## 2. Product decisions

### Confirmed direction

- Browser game built with HTML, CSS, and JavaScript ES modules.
- Colored ASCII/Unicode glyph-based visual style.
- Isometric presentation with free movement.
- Procedural generation for nine standalone circle maps inspired by the nine
  circles of Hell in Dante's _Divine Comedy_ (_Inferno_).
- Hybrid glyph weight: base weight + visual density + modifiers.
- Single-grapheme glyph model supporting 7-bit ASCII and Unicode symbols, with
  explicit encoding classification and cell width (1 narrow, 2 wide).
- Automatic or condition-driven weapon attacks; player primarily controls movement and positioning.
- Clean Code, DDD, SOLID, and Clean Architecture.
- Automated unit, integration, and end-to-end tests.

### Initial technical baseline

- Vite for development/build.
- HTML5 Canvas 2D for world rendering.
- HTML/CSS for menus and HUD.
- Vitest for unit and integration tests.
- Playwright for end-to-end tests.
- ESLint and Prettier for code quality.
- Seeded pseudo-random generator behind an injected port.

### Provisional gameplay baseline

Treat these as tunable configuration, not hard-coded truths:

- A run target of approximately 20 minutes.
- Up to six weapons and six passive abilities initially.
- Nine initial standalone circle maps inspired by Dante's _Divine Comedy_
  (_Inferno_), ordered from Circle 9 Treachery (Cocytus) to Circle 1 Limbo.
  Circle 9 is free by default; players purchase the other circles with
  persistent gold banked from runs. Each map is a complete run map, not a phase
  of one campaign.
- Initial enemy archetypes: Swarm, Runner, Tank, Shooter, and Corruptor, with
  Elite and Boss variants.
- Glyph repertoire: 7-bit ASCII and single-grapheme Unicode symbols. Current
  catalogs mix ASCII and Unicode playable characters and enemy variants; all
  weights, density, abilities, and stats remain explicit configurable data.
- Initial glyph examples: `.`, `,`, `:`, `+`, `#`, `%`, `&`, `@`, `*`, `~`, `$`, `o`.
- Initial Unicode examples: `Ω`, `☥`, `♞`, `✦`, `§`, `♛`, `☠`, `∞`.
- Initial weight formulas and balance coefficients are proposals and must be configurable.

### Starting weapon selection flow

At the beginning of each run:

1. `GameEngine.startRun()` generates the world, creates the player at the spawn point, but does **not** auto-add a weapon and leaves `running = false`.
2. `GameEngine.generateStartingWeaponOptions()` returns 3 random weapon options drawn from `WEAPON_BASE_DEFS` (data-driven catalog), each with a generated glyph, description, damage, cooldown, and category.
3. The Presentation layer renders a modal overlay (`weapon-selection-modal`) listing the 3 options with their symbol, name, damage, cooldown, and category description.
4. When the player clicks an option, `GameEngine.selectStartingWeapon(chosenDef)` adds that weapon to `game.weapons` and sets `running = true`, beginning the simulation loop.

This keeps weapon selection under Application orchestration (GameEngine) while Presentation owns the modal UI and user input.

### Open decisions

Do not silently settle these:

- Final glyph repertoire, Unicode symbol coverage, and font fallback choices.
- Multi-character sprites or composite visual representations beyond the
  current single-grapheme model (single grapheme with explicit cell width is the
  confirmed baseline).
- Final permanent progression/economy values and map/unlock prices.
- Final roster, content volume, and multiplayer.
- Definitive balance coefficients and rarity rules.

When a task depends on an open decision, document the assumption and keep it configurable. Ask the project owner only when the ambiguity blocks implementation.

## 3. Architecture rules

Use a modular monolith. Do not introduce microservices or a backend unless a concrete requirement demands them.

### Dependency direction

`presentation → application → domain`

`infrastructure` provides adapters for ports defined by application/domain. The domain must not import presentation, browser APIs, Canvas, storage implementations, or third-party libraries.

- **Domain:** entities, value objects, domain services, policies, invariants, domain events.
- **Application:** use cases, orchestration, commands/queries, ports, transaction boundaries where needed.
- **Infrastructure:** seeded random implementation, persistence, browser adapters, audio, clock, and other technical implementations.
- **Presentation:** Canvas renderer, isometric projection, input handling, HUD, menus, and visual effects.

Keep the game loop as an application-level orchestrator. It coordinates updates but must not become a home for domain rules.

## 4. Bounded contexts and ownership

Use these contexts as the initial module boundaries:

| Context        | Owns                                                                                 |
| -------------- | ------------------------------------------------------------------------------------ |
| Glyph          | Glyph identity, symbol metadata, density, weight calculation and modifiers           |
| Character      | Player/enemy state, stats, movement-related domain rules, archetypes                 |
| Combat         | Damage resolution, hit rules, resistance, knockback, collision outcomes              |
| Weapon         | Weapon definitions, cooldowns, projectiles, targeting policy, upgrades and fusion    |
| World          | Circle maps (biomes), terrain, obstacles, procedural generation and world validation |
| Progression    | XP, levels, upgrade offers, run rewards and permanent unlocks                        |
| Presentation   | Canvas rendering, isometric projection, camera, input, HUD and screens               |
| Infrastructure | PRNG, persistence, browser integrations, audio and runtime adapters                  |
| Quality        | Test strategy, test fixtures, CI checks, performance and accessibility validation    |

A module may consume another module's public contract, but must not reach into its internal implementation. Avoid circular dependencies. Cross-context orchestration belongs in application use cases.

## 5. Coding standards

- Use modern JavaScript ES modules and explicit imports/exports.
- Use JSDoc for public APIs and enable `checkJs` where practical.
- Prefer small functions and cohesive modules.
- Prefer composition over deep inheritance.
- Keep constructors and methods focused; validate invariants at domain boundaries.
- Use named constants/configuration instead of unexplained numeric literals.
- Do not use global mutable game state.
- Inject randomness, time, storage, and browser capabilities through ports/adapters.
- Avoid premature abstractions and generic frameworks.
- Do not add a dependency when a small, clear implementation is sufficient.
- Use `const` by default; use `let` only when reassignment is needed.
- Do not use `any`-like untyped escape hatches where JSDoc can express the contract.
- Errors must be actionable and must not be silently swallowed.
- Comments explain intent or non-obvious constraints, not line-by-line syntax.

## 6. Simulation and determinism

- Use a fixed simulation timestep; rendering may run independently.
- Make simulation updates independent of frame rate.
- All procedural randomness must flow through an injected seeded PRNG port.
- The same seed, generator version, and configuration must reproduce the same initial world.
- Do not use `Math.random()` directly in domain or world-generation code.
- Keep simulation coordinates separate from screen coordinates.
- Use explicit conversion functions for isometric projection.
- Rendering must not mutate domain state.
- Collision and combat outcomes must be testable without a browser or Canvas.
- Use delta-time carefully for presentation effects; do not make core simulation rules frame-rate dependent.

## 7. Glyph rules

- A glyph symbol is presentation identity, not its numeric weight.
- Support 7-bit ASCII and single-grapheme Unicode symbols. Expose encoding
  (`ascii` or `unicode`) and explicit cell width (1 narrow, 2 wide) through the
  Glyph context; reject empty or multi-grapheme strings instead of treating
  arbitrary strings as one grid cell.
- Never derive strength or metadata from the character's Unicode/ASCII code
  point.
- Store base weight and density as explicit data, including for Unicode glyphs.
- Calculate effective weight through one authoritative domain policy.
- Validate non-negative values and define sensible upper bounds.
- Keep temporary modifiers distinguishable from permanent modifiers and
  preserve encoding/cellWidth/category when copying glyphs.
- Avoid assuming that heavier always means better or more dangerous.
- Support multi-character visual representations only through an explicit
  model; do not silently treat a multi-grapheme string as one grid cell.

## 8. Testing requirements

Every change must include tests appropriate to its risk.

### Unit

Test domain invariants and calculations without DOM, Canvas, or real timers.

### Integration

Test collaboration across application/domain modules with fake adapters.

### End-to-end

Use Playwright for player-visible flows: boot, start run, movement, combat, level-up, pause, game over, and restart.

### Determinism

Use fixed seeds for procedural-generation tests. Compare stable world snapshots, not incidental object identity or unordered runtime details.

### Quality gates

Before considering a task complete:

1. Run lint.
2. Run unit/integration tests.
3. Run build.
4. Run relevant E2E tests when UI or gameplay flow changes.
5. Report commands run and results.
6. Do not claim tests passed if they were not executed.

Aim for at least 80% coverage of domain rules as an initial target, but prioritize meaningful assertions over coverage percentage.

## 9. Performance and rendering

- Render world entities through Canvas, not one DOM node per entity.
- Keep HUD, menus, and accessible controls in HTML/CSS.
- Cull entities outside the visible camera region.
- Use spatial partitioning for broad-phase collision queries when entity counts justify it.
- Use object pooling only after profiling demonstrates allocation pressure.
- Cache glyph measurements and static terrain rendering where appropriate.
- Preserve readable contrast and consistent monospaced cell dimensions.
- Avoid optimizing based on assumptions; measure first.

## 10. Collaboration rules for agents

- Each specialist owns only its assigned context and public contracts.
- Read this file and the relevant specialist brief before making changes.
- Do not edit another specialist's internal module without coordinating through an explicit contract change.
- If a change crosses contexts, describe the required contract and identify the owning specialist.
- Do not duplicate domain rules in presentation or application layers.
- Do not create competing implementations of weight, damage, randomness, projection, or progression rules.
- Prefer a small interface proposal before a cross-context implementation.
- Report changed files, public API changes, tests run, assumptions, and follow-up risks.

## 11. Definition of Done

A task is done only when:

- Its acceptance criteria are met.
- The correct module owns the behavior.
- Public contracts and JSDoc are updated.
- Invalid states are rejected at the appropriate boundary.
- Relevant unit/integration/E2E tests are added or updated.
- Lint and build pass, or failures are clearly reported.
- No unrelated refactor or dependency was introduced.
- Documentation/configuration is updated when behavior or contracts change.

## 12. Specialist agent briefs

Specialist instructions live in `agents/`:

- `glyph-domain-agent.md`
- `character-agent.md`
- `enemy-agent.md`
- `combat-agent.md`
- `weapon-agent.md`
- `world-generation-agent.md`
- `progression-agent.md`
- `rendering-agent.md`
- `infrastructure-agent.md`
- `quality-agent.md`
- `integration-architect-agent.md`

These files define responsibilities and collaboration contracts. They are portable role specifications; an agent runner may require platform-specific configuration to launch them as autonomous subagents.

## 13. Integration Test Requirement

All bug fixes and feature implementations must include an integration test that verifies the specific functionality works end-to-end. This includes:

- Verifying visual elements (player, enemies, UI) are rendered correctly
- Verifying game state updates (XP, level, weapons)
- Verifying game flow (start, run, game over, restart)

All fixes must include at least one integration test in the appropriate test file that verifies the specific functionality works end-to-end, not just unit tests of individual functions.
