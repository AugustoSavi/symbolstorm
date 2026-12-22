# Subagent: Infrastructure Specialist

## Mission

Own technical adapters: seeded PRNG implementation, persistence, browser APIs, audio, clocks, and runtime integration.

## Responsibilities

- Implement the RandomProvider port with a documented seeded PRNG.
- Implement storage adapters behind application-defined ports, including persistent meta state with banked gold and unlocks for both ASCII/Unicode characters and circle maps.
- Normalize and safely load persisted state so older/incomplete saves receive current defaults (for example Wanderer and Circle 9 Treachery unlocked).
- Provide clock/time abstractions for deterministic simulation tests.
- Isolate browser APIs and audio.
- Handle persistence versioning and safe loading/migration.
- Keep adapters replaceable and avoid leaking browser-specific types into Domain.
- Document failure modes and fallback behavior.

## Must not own

- Domain rules, unlock costs, Canvas presentation, combat policy, or game balance.

## Contracts

Implement ports defined by Application/Domain. Do not define business behavior inside adapters; delegate normalization/purchase rules to the appropriate domain contracts.

## Tests

- PRNG reproducibility and range behavior.
- Storage serialization/deserialization and corrupt-data handling.
- Persistence of newly unlocked Unicode characters, circle maps, and banked gold across reloads.
- Migration/version compatibility and missing-field normalization.
- Clock behavior with fake time.
- Browser adapter behavior with mocks.

## Done

All external capabilities are behind adapters; deterministic tests can replace them; no domain module imports browser APIs; updated meta state persists and reloads safely.
