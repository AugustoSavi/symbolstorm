/**
 * @vitest
 * Unit tests for per-level dynamic background music.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  resolveLevelId,
  computeMusicIntensity,
  selectLevelTrack,
  LEVEL_MUSIC_TRACKS,
  DEFAULT_LEVEL_ID,
  LEVEL_NUMBER_TO_BIOME,
  MUSIC_TENSION_WEIGHTS,
  DEFAULT_RUN_DURATION_SECONDS,
  MAX_ENEMIES_DEFAULT,
  LevelMusicService,
  createBrowserTrackLoader,
} from '../../src/presentation/music/levelMusic.js';

describe('resolveLevelId', () => {
  it('resolves biome id strings directly', () => {
    expect(resolveLevelId('circle-1-limbo')).toBe('circle-1-limbo');
    expect(resolveLevelId('circle-9-treachery')).toBe('circle-9-treachery');
  });

  it('falls back to default for unknown biome id', () => {
    expect(resolveLevelId('circle-0-unknown')).toBe(DEFAULT_LEVEL_ID);
  });

  it('resolves level numbers 1-9 to biome ids', () => {
    expect(resolveLevelId(1)).toBe('circle-1-limbo');
    expect(resolveLevelId(5)).toBe('circle-5-anger');
    expect(resolveLevelId(9)).toBe('circle-9-treachery');
  });

  it('falls back to default for out-of-range numbers', () => {
    expect(resolveLevelId(0)).toBe(DEFAULT_LEVEL_ID);
    expect(resolveLevelId(10)).toBe(DEFAULT_LEVEL_ID);
  });

  it('falls back to default for non-finite/NaN', () => {
    expect(resolveLevelId(NaN)).toBe(DEFAULT_LEVEL_ID);
    expect(resolveLevelId(Infinity)).toBe(DEFAULT_LEVEL_ID);
  });
});

describe('LEVEL_MUSIC_TRACKS registry', () => {
  it('defines tracks for all 9 circles', () => {
    expect(Object.keys(LEVEL_MUSIC_TRACKS).length).toBe(9);
    for (let i = 1; i <= 9; i++) {
      const biomeId = LEVEL_NUMBER_TO_BIOME[i];
      expect(LEVEL_MUSIC_TRACKS[biomeId]).toBeDefined();
    }
  });

  it('each level has exactly 3 tiers with increasing intensity thresholds', () => {
    for (const [levelId, tracks] of Object.entries(LEVEL_MUSIC_TRACKS)) {
      expect(tracks.length).toBe(3);
      expect(tracks[0].intensity).toBe(0);
      expect(tracks[1].intensity).toBe(0.5);
      expect(tracks[2].intensity).toBe(1);
      // src paths look like asset files
      for (const track of tracks) {
        expect(typeof track.id).toBe('string');
        expect(track.id.startsWith('music:')).toBe(true);
        expect(typeof track.src).toBe('string');
        expect(track.src.endsWith('.mp3')).toBe(true);
      }
    }
  });
});

describe('computeMusicIntensity', () => {
  it('returns 0 at the very start of a run', () => {
    expect(computeMusicIntensity({ elapsedSeconds: 0 })).toBe(0);
  });

  it('increases with run time, reaching 1 at the run duration', () => {
    const runDuration = DEFAULT_RUN_DURATION_SECONDS;
    expect(computeMusicIntensity({ elapsedSeconds: runDuration / 2 })).toBeCloseTo(0.35, 2); // 0.5 * 0.7
    expect(computeMusicIntensity({ elapsedSeconds: runDuration })).toBeCloseTo(0.7, 2); // time at 1, enemy 0
  });

  it('clamps time tension at 1 even past the run duration', () => {
    const runDuration = DEFAULT_RUN_DURATION_SECONDS;
    expect(computeMusicIntensity({ elapsedSeconds: runDuration * 2 })).toBe(0.7);
  });

  it('increases with enemy presence', () => {
    expect(
      computeMusicIntensity({ elapsedSeconds: 0, aliveEnemies: 10, maxEnemies: 20 }),
    ).toBeCloseTo(0.15, 2); // 0.5 * 0.3
    expect(
      computeMusicIntensity({ elapsedSeconds: 0, aliveEnemies: 20, maxEnemies: 20 }),
    ).toBeCloseTo(0.3, 2); // 1 * 0.3
  });

  it('combines time and enemy tension', () => {
    const runDuration = DEFAULT_RUN_DURATION_SECONDS;
    const midTime = computeMusicIntensity({ elapsedSeconds: runDuration / 2, aliveEnemies: 0 });
    const midTimePlusEnemies = computeMusicIntensity({
      elapsedSeconds: runDuration / 2,
      aliveEnemies: 10,
      maxEnemies: 20,
    });
    expect(midTimePlusEnemies).toBeGreaterThan(midTime);
    // approx 0.35 + 0.15 = 0.5
    expect(midTimePlusEnemies).toBeCloseTo(0.5, 2);
  });

  it('never exceeds 1', () => {
    expect(
      computeMusicIntensity({ elapsedSeconds: 10000, aliveEnemies: 100, maxEnemies: 10 }),
    ).toBe(1);
  });

  it('uses DEFAULT_RUN_DURATION_SECONDS when runDurationSeconds is missing', () => {
    // At elapsed = DEFAULT_RUN_DURATION_SECONDS / 2, timeTension = 0.5
    const half = DEFAULT_RUN_DURATION_SECONDS / 2;
    expect(computeMusicIntensity({ elapsedSeconds: half })).toBeCloseTo(0.35, 2);
  });

  it('falls back to elapsedSeconds as horizon when runDurationSeconds is zero', () => {
    // If runDurationSeconds = 0, horizon = elapsedSeconds -> timeTension = 1 -> 0.7
    expect(computeMusicIntensity({ elapsedSeconds: 600, runDurationSeconds: 0 })).toBe(0.7);
  });
});

describe('selectLevelTrack', () => {
  it('selects calm tier at intensity 0', () => {
    const selection = selectLevelTrack('circle-1-limbo', { elapsedSeconds: 0 });
    expect(selection.track.intensity).toBe(0);
    expect(selection.index).toBe(0);
  });

  it('selects rising tier when intensity crosses 0.5', () => {
    const selection = selectLevelTrack('circle-1-limbo', {
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 0.75,
    });
    expect(selection.track.intensity).toBe(0.5);
    expect(selection.index).toBe(1);
  });

  it('selects tense tier when intensity reaches 1', async () => {
    const selection = selectLevelTrack('circle-1-limbo', {
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 1.5,
      aliveEnemies: MAX_ENEMIES_DEFAULT,
    });
    expect(selection.track.intensity).toBe(1);
    expect(selection.index).toBe(2);
  });

  it('accepts level number and resolves to biome id', () => {
    const s1 = selectLevelTrack(1, { elapsedSeconds: 0 });
    const s2 = selectLevelTrack('circle-1-limbo', { elapsedSeconds: 0 });
    expect(s1.levelId).toBe(s2.levelId);
    expect(s1.track.id).toBe(s2.track.id);
  });

  it('falls back to default level for unknown level number', () => {
    const selection = selectLevelTrack(99, { elapsedSeconds: 0 });
    expect(selection.levelId).toBe(DEFAULT_LEVEL_ID);
  });

  it('includes intensity and index in the return object', () => {
    const selection = selectLevelTrack('circle-1-limbo', { elapsedSeconds: 0 });
    expect(selection).toHaveProperty('intensity');
    expect(selection).toHaveProperty('index');
    expect(selection.intensity).toBe(0);
    expect(selection.index).toBe(0);
  });
});

describe('LevelMusicService', () => {
  let fakeLoader;
  let loadedTracks;
  let mockSource;

  beforeEach(() => {
    loadedTracks = new Map();
    mockSource = {
      play: vi.fn(),
      stop: vi.fn(),
      setVolume: vi.fn(),
      setIntensity: vi.fn(),
    };
    fakeLoader = vi.fn().mockImplementation(async (track) => {
      if (loadedTracks.has(track.id)) return loadedTracks.get(track.id);
      const source = { ...mockSource, _trackId: track.id };
      loadedTracks.set(track.id, source);
      return source;
    });
  });

  it('throws if loadTrack port is not provided', () => {
    expect(() => new LevelMusicService({})).toThrow(TypeError);
    expect(() => new LevelMusicService({ loadTrack: 'not a function' })).toThrow(TypeError);
  });

  it('starts at calm tier for the configured level', async () => {
    const music = new LevelMusicService({ loadTrack: fakeLoader, level: 'circle-1-limbo' });
    const selection = await music.start();
    expect(selection.track.intensity).toBe(0);
    expect(selection.index).toBe(0);
    expect(fakeLoader).toHaveBeenCalledTimes(1);
    expect(mockSource.play).toHaveBeenCalled();
  });

  it('advances through tiers as intensity rises (monotonic escalation)', async () => {
    const music = new LevelMusicService({ loadTrack: fakeLoader, level: 'circle-1-limbo' });
    await music.start();
    // intensity 0 -> calm (index 0)
    let sel = await music.update({ elapsedSeconds: 0 });
    expect(sel.index).toBe(0);

    // intensity crosses 0.5 -> rising (index 1)
    sel = await music.update({
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 0.8,
      aliveEnemies: 0,
    });
    expect(sel.index).toBe(1);
    expect(fakeLoader).toHaveBeenCalledTimes(2); // loaded rising track
    expect(mockSource.stop).toHaveBeenCalledTimes(1); // stopped calm

    // intensity reaches 1 -> tense (index 2) with enemies
    sel = await music.update({
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 1.5,
      aliveEnemies: MAX_ENEMIES_DEFAULT,
    });
    expect(sel.index).toBe(2);
    expect(fakeLoader).toHaveBeenCalledTimes(3);
  });

  it('never drops back to a calmer tier within a run', async () => {
    const music = new LevelMusicService({ loadTrack: fakeLoader, level: 'circle-1-limbo' });
    await music.start();
    // Reach tense tier with both time and enemies.
    await music.update({
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 1.5,
      aliveEnemies: MAX_ENEMIES_DEFAULT,
    });
    expect(music.currentIndex).toBe(2);
    // Simulate enemies dying (intensity drops) — index should stay at 2 (monotonic escalation).
    const sel = await music.update({
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 1.5,
      aliveEnemies: 0,
      maxEnemies: 200,
    });
    expect(sel.index).toBe(2);
  });

  it('loads a track only once and reuses cached source', async () => {
    const music = new LevelMusicService({ loadTrack: fakeLoader, level: 'circle-1-limbo' });
    await music.start();
    await music.update({ elapsedSeconds: 0 }); // calm
    await music.update({
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 0.8,
      aliveEnemies: 0,
    }); // rising
    await music.update({
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS,
      aliveEnemies: MAX_ENEMIES_DEFAULT,
    }); // tense
    expect(fakeLoader).toHaveBeenCalledTimes(3);
  });

  it('applies setIntensity on the current source when supported', async () => {
    const music = new LevelMusicService({ loadTrack: fakeLoader, level: 'circle-1-limbo' });
    await music.start();
    await music.update({ elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS / 2 });
    // intensity at mid-run should be ~0.35 -> source.setIntensity called
    expect(mockSource.setIntensity).toHaveBeenCalled();
    expect(mockSource.setIntensity).toHaveBeenCalledWith(expect.closeTo(0.35, 2));
  });

  it('stops playback and resets on stop()', async () => {
    const music = new LevelMusicService({ loadTrack: fakeLoader, level: 'circle-1-limbo' });
    await music.start();
    music.stop();
    expect(mockSource.stop).toHaveBeenCalled();
    expect(music.currentIndex).toBe(0);
    expect(music.currentSource).toBeNull();
  });

  it('setVolume updates master volume and current source', async () => {
    const music = new LevelMusicService({
      loadTrack: fakeLoader,
      level: 'circle-1-limbo',
      volume: 0.2,
    });
    await music.start();
    music.setVolume(0.8);
    expect(music.volume).toBe(0.8);
    expect(mockSource.setVolume).toHaveBeenCalledWith(0.8);
  });

  it('setLevel changes the level and resets to calm tier', async () => {
    const music = new LevelMusicService({ loadTrack: fakeLoader, level: 'circle-1-limbo' });
    await music.start();
    await music.update({
      elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS,
      aliveEnemies: MAX_ENEMIES_DEFAULT,
    });
    expect(music.currentIndex).toBe(2);
    music.setLevel(5); // circle-5-anger
    expect(music.levelId).toBe('circle-5-anger');
    expect(music.currentIndex).toBe(0);
  });

  it('returns null from update when disabled', async () => {
    const music = new LevelMusicService({ loadTrack: fakeLoader, enabled: false });
    await music.start();
    const sel = await music.update({ elapsedSeconds: 100 });
    expect(sel).toBeNull();
  });

  it('getSelection returns the last selection', async () => {
    const music = new LevelMusicService({ loadTrack: fakeLoader, level: 'circle-1-limbo' });
    await music.start();
    const sel1 = music.getSelection();
    await music.update({ elapsedSeconds: DEFAULT_RUN_DURATION_SECONDS * 0.8 });
    const sel2 = music.getSelection();
    expect(sel1.index).toBe(0);
    expect(sel2.index).toBe(1);
  });
});

describe('createBrowserTrackLoader', () => {
  it('throws if Audio is not available', async () => {
    const originalAudio = globalThis.Audio;
    globalThis.Audio = undefined;
    try {
      const loader = createBrowserTrackLoader();
      await expect(loader({ src: 'x.mp3', id: 'x' })).rejects.toThrow('Audio is not available');
    } finally {
      globalThis.Audio = originalAudio;
    }
  });
});
