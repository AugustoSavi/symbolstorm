import { describe, it, expect } from 'vitest';
import { MusicManager, generateBiomeConfigs } from '../../src/presentation/audio/MusicManager.js';
import { RandomProviderImpl } from '../../src/infrastructure/random/RandomProvider.js';

describe('MusicManager harmony and configuration', () => {
  it('generates consistent configs with RandomProvider', () => {
    const random = new RandomProviderImpl('test-harmony');
    const configs = generateBiomeConfigs(random);
    expect(configs).toBeDefined();
    expect(Object.keys(configs)).toHaveLength(9);
    // Verify all have chord, baseLayers, baseBpm, rootFreq
    for (const [id, cfg] of Object.entries(configs)) {
      expect(cfg).toHaveProperty('chord');
      expect(cfg).toHaveProperty('baseLayers');
      expect(cfg).toHaveProperty('baseBpm');
      expect(cfg).toHaveProperty('rootFreq');
    }
  });

  it('static templates have proper chord structure', () => {
    for (const [id, cfg] of Object.entries(
      require('../../src/presentation/audio/MusicManager.js').BIOME_MUSIC_TEMPLATES,
    )) {
      expect(cfg.chord).toEqual([0, 4, 7]); // major triad
    }
  });

  it('configs from static templates preserve chord and rootFreq', () => {
    const music = new MusicManager({
      createAudioContext: () => null,
      enabled: false,
      biomeId: 'circle-1-limbo',
    });
    expect(music.config.chord).toEqual([0, 4, 7]);
    expect(music.config.rootFreq).toBeDefined();
    expect(music.config.baseLayers).toBe(2);
    expect(music.config.baseBpm).toBe(30);
  });

  it('configs from random generation preserve chord and have rootFreq', () => {
    const random = new RandomProviderImpl('random-seed');
    const configs = generateBiomeConfigs(random);
    for (const [id, cfg] of Object.entries(configs)) {
      expect(cfg.chord).toEqual([0, 4, 7]);
      expect(cfg.rootFreq).toBeGreaterThan(0);
    }
  });

  it('can create MusicManager instance and read config', () => {
    const music = new MusicManager({
      createAudioContext: () => null,
      enabled: false,
      biomeId: 'circle-9-treachery',
    });
    expect(music.enabled).toBe(false);
    expect(music.config.chord).toEqual([0, 4, 7]);
    expect(music.config.baseLayers).toBe(6);
    expect(music.config.baseBpm).toBe(96);
    expect(music.maxLayers).toBe(6);
  });

  it('pause/resume do not throw', () => {
    const music = new MusicManager({ createAudioContext: () => null, enabled: false });
    expect(() => music.pause()).not.toThrow();
    expect(() => music.resume()).not.toThrow();
  });
});
