import { ARCHETYPE_BASE_STATS } from '../../domain/character/Character.js';
import { CHARACTER_CATALOG } from '../../domain/character/CharacterCatalog.js';
import { META_CATALOG } from '../../domain/progression/MetaProgression.js';
import { xpForLevel, MAX_PASSIVES } from '../../domain/progression/Progression.js';
import { WEAPON_BASE_DEFS } from '../../domain/weapon/Weapon.js';
import { BIOMES } from '../../domain/world/World.js';
import difficulties from '../../../config/difficulties.json';

/** Read-only catalog references for building menus and HUD labels. */
export const gameCatalogs = Object.freeze({
  characters: CHARACTER_CATALOG,
  biomes: BIOMES,
  unlocks: META_CATALOG,
  enemyStats: ARCHETYPE_BASE_STATS,
  difficulties,
  maxPassives: MAX_PASSIVES,
});

/** @param {string} id */
export function findWeaponDefinition(id) {
  return WEAPON_BASE_DEFS.find((definition) => definition.id === id);
}

/** @param {number} level Current player level. */
export function getNextLevelXp(level) {
  return xpForLevel(level + 1);
}
