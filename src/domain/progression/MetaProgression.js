/**
 * @fileoverview Permanent progression between runs.
 *
 * Pure domain state and rules; persistence is supplied by infrastructure.
 * Currencies: Glyph Fragments, Data Cores, Corrupted Essence.
 */

export const META_CATALOG = [
  {
    id: 'character-warden',
    type: 'character',
    name: 'Unlock Warden (#)',
    cost: { fragments: 20 },
    unlock: { characters: ['warden'] },
  },
  {
    id: 'character-caster',
    type: 'character',
    name: 'Unlock Caster (*)',
    cost: { fragments: 35 },
    unlock: { characters: ['caster'] },
  },
  {
    id: 'character-medic',
    type: 'character',
    name: 'Unlock Medic (+)',
    cost: { cores: 2 },
    unlock: { characters: ['medic'] },
  },
  {
    id: 'character-oracle',
    type: 'character',
    name: 'Unlock Oracle (Ω)',
    cost: { fragments: 50, cores: 1 },
    unlock: { characters: ['oracle'] },
  },
  {
    id: 'character-templar',
    type: 'character',
    name: 'Unlock Templar (☥)',
    cost: { fragments: 60 },
    unlock: { characters: ['templar'] },
  },
  {
    id: 'character-ranger',
    type: 'character',
    name: 'Unlock Ranger (♞)',
    cost: { cores: 3 },
    unlock: { characters: ['ranger'] },
  },
  {
    id: 'character-mystic',
    type: 'character',
    name: 'Unlock Mystic (✦)',
    cost: { fragments: 75, cores: 2 },
    unlock: { characters: ['mystic'] },
  },
  {
    id: 'map-circle-8-fraud',
    type: 'map',
    name: 'Unlock Circle 8 — Fraud (Malebolge)',
    cost: { gold: 100 },
    unlock: { biomes: ['circle-8-fraud'] },
  },
  {
    id: 'map-circle-7-violence',
    type: 'map',
    name: 'Unlock Circle 7 — Violence (Phlegethon)',
    cost: { gold: 225 },
    unlock: { biomes: ['circle-7-violence'] },
  },
  {
    id: 'map-circle-6-heresy',
    type: 'map',
    name: 'Unlock Circle 6 — Heresy (Dis)',
    cost: { gold: 375 },
    unlock: { biomes: ['circle-6-heresy'] },
  },
  {
    id: 'map-circle-5-anger',
    type: 'map',
    name: 'Unlock Circle 5 — Anger (Styx)',
    cost: { gold: 550 },
    unlock: { biomes: ['circle-5-anger'] },
  },
  {
    id: 'map-circle-4-greed',
    type: 'map',
    name: 'Unlock Circle 4 — Greed',
    cost: { gold: 750 },
    unlock: { biomes: ['circle-4-greed'] },
  },
  {
    id: 'map-circle-3-gluttony',
    type: 'map',
    name: 'Unlock Circle 3 — Gluttony',
    cost: { gold: 1000 },
    unlock: { biomes: ['circle-3-gluttony'] },
  },
  {
    id: 'map-circle-2-lust',
    type: 'map',
    name: 'Unlock Circle 2 — Lust',
    cost: { gold: 1300 },
    unlock: { biomes: ['circle-2-lust'] },
  },
  {
    id: 'map-circle-1-limbo',
    type: 'map',
    name: 'Unlock Circle 1 — Limbo',
    cost: { gold: 1650 },
    unlock: { biomes: ['circle-1-limbo'] },
  },
  {
    id: 'difficulty-veteran',
    type: 'difficulty',
    name: 'Unlock Veteran (+15% enemy HP, +10% enemy damage)',
    cost: { cores: 3 },
    unlock: { difficulties: ['veteran'] },
  },
  {
    id: 'difficulty-nightmare',
    type: 'difficulty',
    name: 'Unlock Nightmare (+35% enemy HP, +25% enemy damage)',
    cost: { cores: 5, essence: 1 },
    unlock: { difficulties: ['nightmare'] },
  },
  {
    id: 'weapon-fortress',
    type: 'weapon',
    name: 'Unlock Fortress weapon (#)',
    cost: { fragments: 15 },
    unlock: { weapons: ['fortress'] },
  },
  {
    id: 'fusion-star-wave',
    type: 'fusion',
    name: 'Unlock Star + Wave fusion (&)',
    cost: { essence: 1 },
    unlock: { fusions: ['star+wave'] },
  },
];

export function createMetaState() {
  return {
    fragments: 0,
    cores: 0,
    essence: 0,
    unlockedCharacters: ['wanderer'],
    unlockedBiomes: ['circle-9-treachery'],
    unlockedDifficulties: ['normal'],
    unlockedWeapons: [
      'particle',
      'particle2',
      'blade',
      'blade2',
      'slash',
      'star',
      'wave',
      'magnet',
      'corruptor',
    ],
    unlockedFusions: ['particle+particle2', 'blade+blade2'],
    gold: 0,
    runs: 0,
    wins: 0,
    unlocks: [],
  };
}

/**
 * Computes permanent currency rewards for a finished run.
 * @param {{kills:number, level:number, time:number, victory:boolean}} run
 * @returns {{fragments:number, cores:number, essence:number}}
 */
export function computeRunRewards({
  kills = 0,
  level = 1,
  time = 0,
  victory = false,
  resources = {},
  gold = 0,
} = {}) {
  const floorNonNegative = (value) => Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  const fragments =
    floorNonNegative(kills / 5) +
    Math.max(0, floorNonNegative(level) - 1) +
    (victory ? 25 : 0) +
    floorNonNegative(resources.fragments);
  const cores =
    floorNonNegative(time / 120) + (victory ? 2 : 0) + floorNonNegative(resources.cores);
  const essence = (victory ? 1 : 0) + floorNonNegative(resources.essence);
  return { fragments, cores, essence, gold: floorNonNegative(gold ?? resources.gold) };
}

/**
 * Adds run rewards without mutating the input state.
 * @param {Object} state
 * @param {{fragments:number, cores:number, essence:number}} rewards
 * @returns {Object} New meta state.
 */
export function applyRunRewards(state, rewards) {
  return {
    ...state,
    fragments: state.fragments + Math.max(0, rewards.fragments ?? 0),
    cores: state.cores + Math.max(0, rewards.cores ?? 0),
    essence: state.essence + Math.max(0, rewards.essence ?? 0),
    gold: (state.gold ?? 0) + Math.max(0, rewards.gold ?? 0),
  };
}

/**
 * Attempts to purchase an unlock. Returns a new state or an error.
 * @param {Object} state
 * @param {string} itemId
 * @returns {{ok:boolean, state:Object, reason?:string}}
 */
export function purchaseUnlock(state, itemId) {
  const def = META_CATALOG.find((item) => item.id === itemId);
  if (!def) return { ok: false, state, reason: `Unknown unlock: ${itemId}` };
  if (state.unlocks.includes(itemId)) {
    return { ok: false, state, reason: 'Already unlocked' };
  }
  for (const [currency, amount] of Object.entries(def.cost)) {
    if ((state[currency] ?? 0) < amount) {
      return { ok: false, state, reason: `Not enough ${currency}` };
    }
  }
  const next = { ...state, unlocks: [...state.unlocks, itemId] };
  for (const [currency, amount] of Object.entries(def.cost)) {
    next[currency] = state[currency] - amount;
  }
  if (def.unlock.characters) {
    next.unlockedCharacters = Array.from(
      new Set([...state.unlockedCharacters, ...def.unlock.characters]),
    );
  }
  if (def.unlock.biomes) {
    next.unlockedBiomes = Array.from(new Set([...state.unlockedBiomes, ...def.unlock.biomes]));
  }
  if (def.unlock.difficulties) {
    next.unlockedDifficulties = Array.from(
      new Set([...state.unlockedDifficulties, ...def.unlock.difficulties]),
    );
  }
  if (def.unlock.weapons) {
    next.unlockedWeapons = Array.from(
      new Set([...(state.unlockedWeapons ?? []), ...def.unlock.weapons]),
    );
  }
  if (def.unlock.fusions) {
    next.unlockedFusions = Array.from(
      new Set([...(state.unlockedFusions ?? []), ...def.unlock.fusions]),
    );
  }
  return { ok: true, state: next };
}

/**
 * Sanitizes persisted state so malformed storage never breaks a run.
 * @param {*} raw
 * @returns {Object}
 */
export function normalizeMetaState(raw) {
  const base = createMetaState();
  if (!raw || typeof raw !== 'object') return base;
  const numberOrZero = (value) => (Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);
  const stringArray = (value, fallback) =>
    Array.isArray(value)
      ? Array.from(new Set([...fallback, ...value.filter((v) => typeof v === 'string')]))
      : fallback;
  return {
    fragments: numberOrZero(raw.fragments),
    cores: numberOrZero(raw.cores),
    essence: numberOrZero(raw.essence),
    unlockedCharacters: stringArray(raw.unlockedCharacters, base.unlockedCharacters),
    unlockedBiomes: stringArray(raw.unlockedBiomes, base.unlockedBiomes),
    unlockedDifficulties: stringArray(raw.unlockedDifficulties, base.unlockedDifficulties),
    unlockedWeapons: stringArray(raw.unlockedWeapons, base.unlockedWeapons),
    unlockedFusions: stringArray(raw.unlockedFusions, base.unlockedFusions),
    gold: numberOrZero(raw.gold),
    runs: numberOrZero(raw.runs),
    wins: numberOrZero(raw.wins),
    unlocks: Array.isArray(raw.unlocks) ? raw.unlocks.filter((v) => typeof v === 'string') : [],
  };
}
