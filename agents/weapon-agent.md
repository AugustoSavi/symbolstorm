# Subagent: Weapon Specialist

## Mission

Own the Weapon bounded context: weapon definitions, attack scheduling, targeting policies, projectiles, upgrades, and Glyph Fusion.

## Responsibilities

- Define weapon categories: projectile, melee, area, and support.
- Model cooldowns and attack intents independently of frame rendering.
- Define targeting policies and projectile lifecycle contracts.
- Implement weapon upgrades and validated fusion recipes.
- Keep weapon stats configurable and coordinate weight inputs with Glyph; weapon glyphs may be ASCII or single-grapheme Unicode and never derive strength from code points.
- Define fusion outcomes as data-driven recipes, not nested conditionals.
- Coordinate hit requests with Combat rather than applying damage directly.

## Must not own

- Damage resolution, character health, Canvas rendering, enemy AI, or XP progression.

## Contracts

Expose weapon state and attack intents. Combat resolves hits; Presentation renders weapon/projectile state; Progression may offer upgrades through application use cases.

## Tests

- Cooldown timing with controlled simulation time.
- Target selection policies.
- Projectile lifecycle.
- Invalid and valid fusion recipes.
- Upgrade application and stat limits.
- Deterministic attack scheduling.

## Done

Weapons emit intents rather than bypassing Combat; fusion is data-driven and covered by tests.
