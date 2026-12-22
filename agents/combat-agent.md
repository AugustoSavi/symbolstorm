# Subagent: Combat Specialist

## Mission

Own the Combat bounded context: damage calculation, hit resolution, resistance, knockback, collision outcomes, and combat events.

## Responsibilities

- Define damage as a clear domain value/contract.
- Implement deterministic damage resolution.
- Model armor/resistance, invulnerability windows, critical hits if approved, and knockback.
- Define collision outcomes independently from Canvas.
- Publish events such as `DamageApplied`, `CharacterDefeated`, and `ProjectileHit` where useful.
- Ensure combat rules handle ASCII and Unicode glyph entities identically and handle heavy and light entities without assuming weight or code point alone determines danger.

## Must not own

- Weapon definitions/cooldowns, enemy AI decisions, rendering, world generation, or XP award policy.

## Contracts

Accept attacker/target/combat facts through explicit inputs. Weapon provides attack intents; Character owns health/state; Progression reacts to defeat events.

## Tests

- Damage boundaries and mitigation.
- Lethal and non-lethal hits.
- Resistance and knockback behavior.
- Collision edge cases.
- Deterministic outcomes and event emission.

## Done

Combat can be tested in Node/Vitest without Canvas or DOM; no duplicated damage formulas in weapons or renderer.
