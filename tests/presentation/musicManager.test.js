import { describe, it, expect } from 'vitest';
import {
  MusicManager,
  generateBiomeConfigs,
  BIOME_MUSIC_TEMPLATES,
  BIOME_MUSIC_RANGES,
} from '../../src/presentation/audio/MusicManager.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

describe('MusicManager biome config generation', () => {
  it('uses static templates when no random port is injected', () => {
    const music = new MusicManager({
      createAudioContext: () => null,
      enabled: false,
      biomeId: 'circle-9-treachery',
    });
    expect(music.config).toEqual(BIOME_MUSIC_TEMPLATES['circle-9-treachery']);
    expect(music.config.baseBpm).toBe(96);
  });

  it('generates randomized configs for all 9 biomes with a random port', () => {
    const random = new RandomProviderImpl('music-seed');
    const configs = generateBiomeConfigs(random);
    expect(Object.keys(configs)).toHaveLength(9);
    for (const id of Object.keys(BIOME_MUSIC_TEMPLATES)) {
      expect(configs[id]).toHaveProperty('rootFreq');
      expect(configs[id]).toHaveProperty('scale');
      expect(configs[id]).toHaveProperty('baseLayers');
      expect(configs[id]).toHaveProperty('baseBpm');
    }
  });

  it('respects the per-biome random ranges', () => {
    const random = new RandomProviderImpl('ranges-seed');
    const configs = generateBiomeConfigs(random);
    for (const id of Object.keys(BIOME_MUSIC_TEMPLATES)) {
      const range = BIOME_MUSIC_RANGES[id];
      const config = configs[id];
      expect(config.rootFreq).toBeGreaterThanOrEqual(range.minRootFreq);
      expect(config.rootFreq).toBeLessThanOrEqual(range.maxRootFreq);
      expect(config.baseLayers).toBeGreaterThanOrEqual(range.minLayers);
      expect(config.baseLayers).toBeLessThanOrEqual(range.maxLayers);
      expect(config.baseBpm).toBeGreaterThanOrEqual(range.minBpm);
      expect(config.baseBpm).toBeLessThanOrEqual(range.maxBpm);
    }
  });

  it('falls back to static configs when random is null', () => {
    const music = new MusicManager({
      createAudioContext: () => null,
      enabled: false,
      random: null,
      biomeId: 'circle-1-limbo',
    });
    expect(music.config.rootFreq).toBe(110);
    expect(music.config.baseLayers).toBe(1);
    expect(music.config.baseBpm).toBe(30);
  });
});

describe('MusicManager update with snapshot', () => {
  it('runs update without throwing with a mocked AudioContext', () => {
    const music = new MusicManager({
      createAudioContext: () => null,
      enabled: false,
      biomeId: 'circle-1-limbo',
    });
    const snapshot = {
      time: 0,
      runDurationSeconds: 1200,
      enemies: [],
      phase: { id: 'intro', name: 'Intro' },
      runConfig: {
        phases: [{ id: 'intro', name: 'Intro' }],
        runDurationSeconds: 1200,
        maxEnemies: 30,
      },
    };
    // Should not throw; AudioContext creation returns null.
    expect(() => music.update(snapshot)).not.toThrow();
  });

  it('stops without throwing', () => {
    const music = new MusicManager({ createAudioContext: () => null, enabled: false });
    expect(() => music.stop()).not.toThrow();
  });
});
