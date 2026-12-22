/**
 * @fileoverview Playable character catalog (data-driven, configurable).
 *
 * Each character changes the starting glyph and stats used by GameEngine.
 * The first four characters use ASCII glyphs (kept unchanged for existing
 * saves/tests); the additional characters use Unicode single-cell glyphs.
 * All gameplay numbers remain explicit data, never derived from code points.
 */

export const CHARACTER_CATALOG = [
  {
    id: 'wanderer',
    name: 'Wanderer',
    symbol: '@',
    description: 'Balanced survivor. Starts with standard HP, speed, and damage.',
    glyph: { symbol: '@', baseWeight: 10, visualDensity: 10 },
    stats: { hp: 100, maxHp: 100, baseSpeed: 5, baseDamage: 10 },
  },
  {
    id: 'warden',
    name: 'Warden',
    symbol: '#',
    description: 'Heavy bastion: +40 max HP, slower movement.',
    glyph: { symbol: '#', baseWeight: 6, visualDensity: 8 },
    stats: { hp: 140, maxHp: 140, baseSpeed: 4, baseDamage: 9 },
  },
  {
    id: 'caster',
    name: 'Caster',
    symbol: '*',
    description: 'Fragile spellcaster: +30% base damage, -20 max HP.',
    glyph: { symbol: '*', baseWeight: 4, visualDensity: 6 },
    stats: { hp: 80, maxHp: 80, baseSpeed: 5, baseDamage: 13 },
  },
  {
    id: 'medic',
    name: 'Medic',
    symbol: '+',
    description: 'Support survivor: regenerates 0.5 HP/s, slightly slower.',
    glyph: { symbol: '+', baseWeight: 4, visualDensity: 4 },
    stats: { hp: 100, maxHp: 100, baseSpeed: 4.5, baseDamage: 8 },
    regen: 0.5,
  },
  {
    id: 'oracle',
    name: 'Oracle',
    symbol: 'Ω',
    description: 'Farsighted seer: balanced rune caster with strong base damage.',
    glyph: { symbol: 'Ω', baseWeight: 8, visualDensity: 7 },
    stats: { hp: 95, maxHp: 95, baseSpeed: 5, baseDamage: 12 },
  },
  {
    id: 'templar',
    name: 'Templar',
    symbol: '☥',
    description: 'Anointed guardian: sturdy, regenerates 0.3 HP/s, slightly slower.',
    glyph: { symbol: '☥', baseWeight: 9, visualDensity: 8 },
    stats: { hp: 125, maxHp: 125, baseSpeed: 4.2, baseDamage: 10 },
    regen: 0.3,
  },
  {
    id: 'ranger',
    name: 'Ranger',
    symbol: '♞',
    description: 'Swift outrider: fast movement and light glyph weight, fragile.',
    glyph: { symbol: '♞', baseWeight: 5, visualDensity: 5 },
    stats: { hp: 85, maxHp: 85, baseSpeed: 6, baseDamage: 9 },
  },
  {
    id: 'mystic',
    name: 'Mystic',
    symbol: '✦',
    description: 'Glass-cannon adept: highest base damage, lowest HP.',
    glyph: { symbol: '✦', baseWeight: 4, visualDensity: 6 },
    stats: { hp: 75, maxHp: 75, baseSpeed: 5, baseDamage: 15 },
  },
];

export function getCharacterDef(id) {
  return CHARACTER_CATALOG.find((entry) => entry.id === id) ?? CHARACTER_CATALOG[0];
}

/**
 * Returns character definitions available for the given unlocked ids.
 * @param {Array<string>} [unlocked]
 * @returns {Array<Object>}
 */
export function getAvailableCharacters(unlocked) {
  if (!Array.isArray(unlocked) || unlocked.length === 0) return [...CHARACTER_CATALOG];
  const allowed = new Set(unlocked);
  return CHARACTER_CATALOG.filter((entry) => allowed.has(entry.id));
}
