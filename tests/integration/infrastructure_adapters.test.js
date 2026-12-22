/**
 * @vitest
 * Infrastructure + application tests: persistent meta/settings adapters,
 * audio feedback adapter, and the MetaProgressionService use cases.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  MetaStorage,
  LEGACY_META_STORAGE_KEY,
  META_STORAGE_KEY,
} from '../../src/infrastructure/persistence/MetaStorage.js';
import {
  SettingsStorage,
  DEFAULT_SETTINGS,
  LEGACY_SETTINGS_KEY,
  SETTINGS_KEY,
} from '../../src/infrastructure/persistence/SettingsStorage.js';
import { AudioAdapter, DEFAULT_TONES } from '../../src/infrastructure/audio/AudioAdapter.js';
import { MetaProgressionService } from '../../src/application/progression/MetaProgressionService.js';
import { createMetaState } from '../../src/domain/progression/MetaProgression.js';

function makeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    raw: data,
  };
}

function makeAudioContext() {
  const oscillator = {
    type: '',
    frequency: { value: 0 },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const gain = { gain: { value: 0 }, connect: vi.fn() };
  return {
    state: 'suspended',
    currentTime: 10,
    destination: {},
    resume: vi.fn(),
    createOscillator: vi.fn(() => oscillator),
    createGain: vi.fn(() => gain),
    oscillator,
    gain,
  };
}

describe('MetaStorage', () => {
  it('returns defaults when empty or when storage is unavailable', () => {
    expect(new MetaStorage({ storage: makeStorage() }).load()).toEqual(createMetaState());
    expect(new MetaStorage({ storage: null }).load()).toEqual(createMetaState());
  });

  it('persists and reloads normalized state', () => {
    const storage = makeStorage();
    const adapter = new MetaStorage({ storage });
    const state = {
      ...createMetaState(),
      fragments: 12,
      unlockedCharacters: ['wanderer', 'warden'],
    };
    expect(adapter.save(state)).toBe(true);
    const loaded = adapter.load();
    expect(loaded.fragments).toBe(12);
    expect(loaded.unlockedCharacters).toEqual(['wanderer', 'warden']);
  });

  it('falls back to defaults on malformed JSON and reports save failures', () => {
    const broken = makeStorage({ [META_STORAGE_KEY]: '{not json' });
    expect(new MetaStorage({ storage: broken }).load()).toEqual(createMetaState());
    const failing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(new MetaStorage({ storage: failing }).save(createMetaState())).toBe(false);
  });

  it('migrates saved progression from the legacy storage key', () => {
    const legacyState = { ...createMetaState(), fragments: 42, gold: 300 };
    const storage = makeStorage({ [LEGACY_META_STORAGE_KEY]: JSON.stringify(legacyState) });
    const adapter = new MetaStorage({ storage });
    const loaded = adapter.load();
    expect(loaded.fragments).toBe(42);
    expect(loaded.gold).toBe(300);
    expect(storage.getItem(META_STORAGE_KEY)).toContain('"fragments":42');
    expect(storage.getItem(META_STORAGE_KEY)).toContain('"gold":300');
  });
});

describe('SettingsStorage', () => {
  it('loads defaults and persists normalized sound settings', () => {
    const storage = makeStorage();
    const adapter = new SettingsStorage({ storage });
    expect(adapter.load()).toEqual(DEFAULT_SETTINGS);
    expect(adapter.save({ soundEnabled: false, volume: 5 })).toBe(true);
    expect(adapter.load()).toEqual({ soundEnabled: false, volume: 1 });
    adapter.save({ soundEnabled: true, volume: -2 });
    expect(adapter.load()).toEqual({ soundEnabled: true, volume: 0 });
  });

  it('handles missing, malformed, and failing storage gracefully', () => {
    const broken = makeStorage({ [SETTINGS_KEY]: 'nope' });
    expect(new SettingsStorage({ storage: broken }).load()).toEqual(DEFAULT_SETTINGS);
    expect(new SettingsStorage({ storage: null }).load()).toEqual(DEFAULT_SETTINGS);
    const failing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(new SettingsStorage({ storage: failing }).save(DEFAULT_SETTINGS)).toBe(false);
  });

  it('migrates saved settings from the legacy storage key', () => {
    const storage = makeStorage({
      [LEGACY_SETTINGS_KEY]: JSON.stringify({ soundEnabled: false, volume: 0.6 }),
    });
    const adapter = new SettingsStorage({ storage });
    expect(adapter.load()).toEqual({ soundEnabled: false, volume: 0.6 });
    expect(storage.getItem(SETTINGS_KEY)).toBe(
      JSON.stringify({ soundEnabled: false, volume: 0.6 }),
    );
  });
});

describe('AudioAdapter', () => {
  it('plays named tones through an injected audio context and resumes it', () => {
    const context = makeAudioContext();
    const createContext = vi.fn(() => context);
    const audio = new AudioAdapter({ createContext, enabled: true, volume: 0.4 });
    expect(audio.play('pickup')).toBe(true);
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(context.resume).toHaveBeenCalled();
    expect(context.oscillator.type).toBe(DEFAULT_TONES.pickup.type);
    expect(context.oscillator.frequency.value).toBe(DEFAULT_TONES.pickup.frequency);
    expect(context.gain.gain.value).toBe(0.4);
    expect(context.oscillator.start).toHaveBeenCalled();
    expect(context.oscillator.stop).toHaveBeenCalledWith(10 + DEFAULT_TONES.pickup.duration);
  });

  it('reuses the context, respects enabled/volume config, and ignores unknown sounds', () => {
    const context = makeAudioContext();
    const createContext = vi.fn(() => context);
    const audio = new AudioAdapter({ createContext, enabled: true, volume: 0.25 });
    audio.play('dash');
    audio.play('special');
    expect(createContext).toHaveBeenCalledTimes(1);
    audio.configure({ enabled: false });
    expect(audio.play('dash')).toBe(false);
    audio.configure({ enabled: true, volume: 2 });
    expect(audio.volume).toBe(1);
    expect(audio.play('unknown-sound')).toBe(false);
  });

  it('never throws when audio is unavailable', () => {
    const audio = new AudioAdapter({
      createContext: () => {
        throw new Error('no audio');
      },
    });
    expect(audio.play('select')).toBe(false);
    expect(new AudioAdapter({ createContext: null }).play('select')).toBe(false);
  });
});

describe('MetaProgressionService', () => {
  it('records finished runs, updates wins, persists rewards', () => {
    const storage = makeStorage();
    const service = new MetaProgressionService({ storage: new MetaStorage({ storage }) });
    const result = service.recordRun({
      kills: 10,
      level: 3,
      time: 240,
      victory: true,
      resources: { fragments: 2, cores: 1, essence: 1 },
      gold: 5,
    });
    expect(result.rewards).toEqual({ fragments: 31, cores: 5, essence: 2, gold: 5 });
    expect(service.state.runs).toBe(1);
    expect(service.state.wins).toBe(1);
    expect(service.state.fragments).toBe(31);
    expect(service.state.gold).toBe(5);

    // Reloading from the same storage restores the persisted progression.
    const reloaded = new MetaProgressionService({ storage: new MetaStorage({ storage }) });
    expect(reloaded.state.fragments).toBe(31);
    expect(reloaded.state.runs).toBe(1);
    expect(reloaded.state.wins).toBe(1);
  });

  it('purchases unlocks and persists them only when affordable', () => {
    const storage = makeStorage();
    const service = new MetaProgressionService({ storage: new MetaStorage({ storage }) });
    expect(service.purchase('character-warden').ok).toBe(false);
    expect(service.state.fragments).toBe(0);

    storage.setItem(META_STORAGE_KEY, JSON.stringify({ ...service.state, fragments: 25 }));
    service.reload();
    const bought = service.purchase('character-warden');
    expect(bought.ok).toBe(true);
    expect(service.state.fragments).toBe(5);
    expect(service.state.unlockedCharacters).toContain('warden');

    const persisted = new MetaProgressionService({ storage: new MetaStorage({ storage }) });
    expect(persisted.state.unlockedCharacters).toContain('warden');
    expect(persisted.state.fragments).toBe(5);
  });

  it('unlocks a Unicode character through persistence and restores it for later runs', () => {
    const storage = makeStorage();
    storage.setItem(
      META_STORAGE_KEY,
      JSON.stringify({ ...createMetaState(), fragments: 60, cores: 1 }),
    );
    const service = new MetaProgressionService({ storage: new MetaStorage({ storage }) });
    const bought = service.purchase('character-oracle');
    expect(bought.ok).toBe(true);
    expect(service.state.unlockedCharacters).toContain('oracle');
    expect(service.state.fragments).toBe(10);
    expect(service.state.cores).toBe(0);

    const reloaded = new MetaProgressionService({ storage: new MetaStorage({ storage }) });
    expect(reloaded.state.unlockedCharacters).toContain('oracle');
    expect(reloaded.state.fragments).toBe(10);
  });

  it('buys circle maps with banked run gold and persists the unlock', () => {
    const storage = makeStorage();
    const service = new MetaProgressionService({ storage: new MetaStorage({ storage }) });
    service.recordRun({
      kills: 0,
      level: 1,
      time: 60,
      victory: false,
      resources: { fragments: 0, cores: 0, essence: 0 },
      gold: 150,
    });
    expect(service.state.gold).toBe(150);
    expect(service.state.unlockedBiomes).toEqual(['circle-9-treachery']);

    const bought = service.purchase('map-circle-8-fraud');
    expect(bought.ok).toBe(true);
    expect(service.state.gold).toBe(50);
    expect(service.state.unlockedBiomes).toEqual(['circle-9-treachery', 'circle-8-fraud']);

    const reloaded = new MetaProgressionService({ storage: new MetaStorage({ storage }) });
    expect(reloaded.state.gold).toBe(50);
    expect(reloaded.state.unlockedBiomes).toContain('circle-8-fraud');
  });

  it('validates the storage contract', () => {
    expect(() => new MetaProgressionService({ storage: null })).toThrow(TypeError);
  });
});
