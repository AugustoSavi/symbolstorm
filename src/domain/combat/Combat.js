/**
 * @fileoverview Combat bounded context.
 *
 * Owns: damage calculation, hit resolution, resistance, knockback, collision outcomes,
 * and combat events.
 *
 * Weapons emit attack intents; Character supplies health/state facts.
 * Combat resolves hits deterministically and publishes events.
 */

// ---------------------------------------------------------------------------
// Combat events
// ---------------------------------------------------------------------------

/**
 * Combat event types.
 * @enum {string}
 */
export const CombatEventType = {
  DAMAGE_APPLIED: 'DamageApplied',
  CHARACTER_DEFEATED: 'CharacterDefeated',
  PROJECTILE_HIT: 'ProjectileHit',
  KNOCKBACK_APPLIED: 'KnockbackApplied',
};

// ---------------------------------------------------------------------------
// Damage resolution
// ---------------------------------------------------------------------------

/**
 * Maximum knockback resistance (above this, no knockback applies).
 */
const MAX_KNOCKBACK_RESISTANCE = 1;

/**
 * Resolves an attack from an attacker's intent against a target.
 *
 * @param {Object} params
 * @param {Object} params.attacker - {id, getDerivedStats(): stats, x, y}
 * @param {Object} params.target - {id, getDerivedStats(): stats, takeDamage(): boolean, getEffectiveWeight(): number, archetype: string}
 * @param {number} params.amount - Base damage from the attack intent.
 * @param {number} [params.knockback=0] - Knockback distance.
 * @returns {{events: Array<Object>, target: Object, targetDied: boolean}}
 */
export function resolveAttack({ attacker, target, amount, knockback = 0 }) {
  const events = [];
  const targetStats = target.getDerivedStats();

  // Higher target knockback resistance reduces knockback; damage mitigation
  // uses target resistance per the domain rules.
  const mitigation = 1 / (1 + targetStats.knockbackResistance * 0.1);
  const finalDamage = Math.max(1, Math.round(amount * mitigation));

  const targetDied = target.takeDamage(finalDamage);

  events.push({
    type: CombatEventType.DAMAGE_APPLIED,
    payload: {
      attackerId: attacker.id,
      targetId: target.id,
      amount: finalDamage,
    },
  });

  if (targetDied) {
    events.push({
      type: CombatEventType.CHARACTER_DEFEATED,
      payload: {
        attackerId: attacker.id,
        targetId: target.id,
        archetype: target.archetype,
      },
    });
  }

  if (knockback > 0) {
    const kbResistance = Math.min(targetStats.knockbackResistance, MAX_KNOCKBACK_RESISTANCE);
    const appliedKnockback = knockback * (1 - kbResistance);
    if (appliedKnockback > 0) {
      events.push({
        type: CombatEventType.KNOCKBACK_APPLIED,
        payload: {
          targetId: target.id,
          amount: appliedKnockback,
        },
      });
    }
  }

  return { events, target, targetDied };
}

// ---------------------------------------------------------------------------
// Collision detection (world-space, frame-rate independent)
// ---------------------------------------------------------------------------

/**
 * Computes the contact radius of a character.
 *
 * The radius is intentionally independent of the character's effective
 * weight so that contact damage only happens when characters are very
 * close to each other.
 *
 * @param {number} effectiveWeight
 * @param {number} [baseRadius=0.5]
 * @returns {number}
 */
function contactRadiusFromWeight(effectiveWeight, baseRadius = 0.5) {
  return baseRadius;
}

/**
 * Checks whether two characters overlap.
 * @param {Object} a - character with x, y and effectiveWeight().
 * @param {Object} b - character with x, y and effectiveWeight().
 * @returns {boolean}
 */
export function charactersCollide(a, b) {
  const radiusA = contactRadiusFromWeight(a.getEffectiveWeight());
  const radiusB = contactRadiusFromWeight(b.getEffectiveWeight());
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.hypot(dx, dy) <= radiusA + radiusB;
}

// ---------------------------------------------------------------------------
// Projectile hit resolution
// ---------------------------------------------------------------------------

/**
 * Resolves a projectile hitting a target.
 *
 * @param {Object} params
 * @param {Object} params.projectile - {id, glyph, baseDamage}
 * @param {Object} params.target
 * @returns {{events: Array<Object>, target: Object, targetDied: boolean}}
 */
export function resolveProjectileHit({ projectile, target }) {
  return resolveAttack({
    attacker: { id: projectile.id, ...{} },
    target,
    amount: projectile.baseDamage ?? 0,
  });
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export { MAX_KNOCKBACK_RESISTANCE };
