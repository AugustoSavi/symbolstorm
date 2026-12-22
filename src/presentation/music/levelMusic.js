/**
 * @fileoverview Per-level dynamic background music.
 *
 * Presentation layer: owns the per-level track registry (asset IDs + file
 * paths), track selection based on level number and current run time, and
 * playback whose intensity grows as time passes and enemies appear.
 *
 * Audio decoding/playback is injected through a loader port so this module
 * never hard-depends on browser APIs and stays testable without DOM:
 *
 *   loadTrack(track) => Promise<TrackSource>
 *
 * TrackSource contract:
 *   { play(): void, stop(): void, setVolume?(v): void, setIntensity?(v): void }
 *
 * Music identity is chosen per level (biome/circle). Tension is computed
 * from run time and enemy presence; once a higher intensity tier is reached,
 * the music never drops back to a calmer tier within a run (monotonic
 * escalation: tension only increases as time passes and enemies appear).
 *
 * Usage:
 *   const music = new LevelMusicService({
 *     loadTrack: createBrowserTrackLoader(),
 *     level: game.biomeId,   // e.g. 'circle-9-treachery'
 *     volume: settings.volume,
 *   });
 *   await music.start();                       // play the calm tier for the level
 *   // In the game loop, each frame:
 *   await music.update({
 *     elapsedSeconds: snapshot.time,
 *     runDurationSeconds: snapshot.runDurationSeconds,
 *     aliveEnemies: snapshot.enemies.length,
 *     maxEnemies: MAX_ENEMIES,
 *   });
 *   music.stop();                              // run ended / returned to menu
 */

// ---------------------------------------------------------------------------
// Per-level music registry (asset IDs + file paths)
// ---------------------------------------------------------------------------

/**
 * Level number (circle) -> biome id.
 * @type {Object.<number, string>}
 */
export const LEVEL_NUMBER_TO_BIOME = {
  1: 'circle-1-limbo',
  2: 'circle-2-lust',
  3: 'circle-3-gluttony',
  4: 'circle-4-greed',
  5: 'circle-5-anger',
  6: 'circle-6-heresy',
  7: 'circle-7-violence',
  8: 'circle-8-fraud',
  9: 'circle-9-treachery',
};

/** Default level used when no level is configured or an unknown level is given. */
export const DEFAULT_LEVEL_ID = 'circle-9-treachery';

/** Maximum number of simultaneous enemies used to scale enemy tension. */
export const MAX_ENEMIES_DEFAULT = 200;

/** Default run horizon (seconds) when the run config does not expose one. */
export const DEFAULT_RUN_DURATION_SECONDS = 1200;

/** Weights mixing time-based tension and enemy-based tension into music intensity. */
export const MUSIC_TENSION_WEIGHTS = { time: 0.7, enemies: 0.3 };

/**
 * Per-level track registry (asset IDs + file paths).
 *
 * Each level (biome id) lists tracks ordered by increasing intensity
 * threshold. `intensity` is the minimum music intensity (0..1) at which the
 * track tier should play. `id` is the asset ID passed to the loader; `src`
 * is the audio file path the loader resolves.
 * @type {Object.<string, Array<{ id: string, src: string, intensity: number }>>}
 */
export const LEVEL_MUSIC_TRACKS = {
  'circle-1-limbo': [
    { id: 'music:circle-1-limbo:calm', src: 'assets/music/circle-1-limbo-calm.mp3', intensity: 0 },
    {
      id: 'music:circle-1-limbo:rising',
      src: 'assets/music/circle-1-limbo-rising.mp3',
      intensity: 0.5,
    },
    {
      id: 'music:circle-1-limbo:tense',
      src: 'assets/music/circle-1-limbo-tense.mp3',
      intensity: 1,
    },
  ],
  'circle-2-lust': [
    { id: 'music:circle-2-lust:calm', src: 'assets/music/circle-2-lust-calm.mp3', intensity: 0 },
    {
      id: 'music:circle-2-lust:rising',
      src: 'assets/music/circle-2-lust-rising.mp3',
      intensity: 0.5,
    },
    { id: 'music:circle-2-lust:tense', src: 'assets/music/circle-2-lust-tense.mp3', intensity: 1 },
  ],
  'circle-3-gluttony': [
    {
      id: 'music:circle-3-gluttony:calm',
      src: 'assets/music/circle-3-gluttony-calm.mp3',
      intensity: 0,
    },
    {
      id: 'music:circle-3-gluttony:rising',
      src: 'assets/music/circle-3-gluttony-rising.mp3',
      intensity: 0.5,
    },
    {
      id: 'music:circle-3-gluttony:tense',
      src: 'assets/music/circle-3-gluttony-tense.mp3',
      intensity: 1,
    },
  ],
  'circle-4-greed': [
    { id: 'music:circle-4-greed:calm', src: 'assets/music/circle-4-greed-calm.mp3', intensity: 0 },
    {
      id: 'music:circle-4-greed:rising',
      src: 'assets/music/circle-4-greed-rising.mp3',
      intensity: 0.5,
    },
    {
      id: 'music:circle-4-greed:tense',
      src: 'assets/music/circle-4-greed-tense.mp3',
      intensity: 1,
    },
  ],
  'circle-5-anger': [
    { id: 'music:circle-5-anger:calm', src: 'assets/music/circle-5-anger-calm.mp3', intensity: 0 },
    {
      id: 'music:circle-5-anger:rising',
      src: 'assets/music/circle-5-anger-rising.mp3',
      intensity: 0.5,
    },
    {
      id: 'music:circle-5-anger:tense',
      src: 'assets/music/circle-5-anger-tense.mp3',
      intensity: 1,
    },
  ],
  'circle-6-heresy': [
    {
      id: 'music:circle-6-heresy:calm',
      src: 'assets/music/circle-6-heresy-calm.mp3',
      intensity: 0,
    },
    {
      id: 'music:circle-6-heresy:rising',
      src: 'assets/music/circle-6-heresy-rising.mp3',
      intensity: 0.5,
    },
    {
      id: 'music:circle-6-heresy:tense',
      src: 'assets/music/circle-6-heresy-tense.mp3',
      intensity: 1,
    },
  ],
  'circle-7-violence': [
    {
      id: 'music:circle-7-violence:calm',
      src: 'assets/music/circle-7-violence-calm.mp3',
      intensity: 0,
    },
    {
      id: 'music:circle-7-violence:rising',
      src: 'assets/music/circle-7-violence-rising.mp3',
      intensity: 0.5,
    },
    {
      id: 'music:circle-7-violence:tense',
      src: 'assets/music/circle-7-violence-tense.mp3',
      intensity: 1,
    },
  ],
  'circle-8-fraud': [
    { id: 'music:circle-8-fraud:calm', src: 'assets/music/circle-8-fraud-calm.mp3', intensity: 0 },
    {
      id: 'music:circle-8-fraud:rising',
      src: 'assets/music/circle-8-fraud-rising.mp3',
      intensity: 0.5,
    },
    {
      id: 'music:circle-8-fraud:tense',
      src: 'assets/music/circle-8-fraud-tense.mp3',
      intensity: 1,
    },
  ],
  'circle-9-treachery': [
    {
      id: 'music:circle-9-treachery:calm',
      src: 'assets/music/circle-9-treachery-calm.mp3',
      intensity: 0,
    },
    {
      id: 'music:circle-9-treachery:rising',
      src: 'assets/music/circle-9-treachery-rising.mp3',
      intensity: 0.5,
    },
    {
      id: 'music:circle-9-treachery:tense',
      src: 'assets/music/circle-9-treachery-tense.mp3',
      intensity: 1,
    },
  ],
};

/**
 * Resolves a level (number 1-9 or biome id string) to a registry biome id.
 * @param {number|string} level
 * @returns {string}
 */
export function resolveLevelId(level) {
  if (typeof level === 'string') {
    return LEVEL_MUSIC_TRACKS[level] ? level : DEFAULT_LEVEL_ID;
  }
  if (typeof level === 'number' && Number.isFinite(level)) {
    return LEVEL_NUMBER_TO_BIOME[level] ?? DEFAULT_LEVEL_ID;
  }
  return DEFAULT_LEVEL_ID;
}

// ---------------------------------------------------------------------------
// Intensity computation (calm 0 .. tense 1)
// ---------------------------------------------------------------------------

/**
 * Clamps a value into the [0, 1] interval.
 * @param {number} v
 * @returns {number}
 */
function clamp01(v) {
  return Math.min(1, Math.max(0, Number(v ?? 0)));
}

/**
 * Computes music intensity from run time and enemy presence.
 * Time tension grows as the run approaches its configured duration; enemy
 * tension grows with the ratio of alive enemies to the configured maximum.
 * @param {Object} state
 * @returns {number} intensity between 0 (calm) and 1 (tense)
 */
export function computeMusicIntensity({
  elapsedSeconds = 0,
  runDurationSeconds = DEFAULT_RUN_DURATION_SECONDS,
  aliveEnemies = 0,
  maxEnemies = MAX_ENEMIES_DEFAULT,
} = {}) {
  const horizon =
    Number.isFinite(runDurationSeconds) && runDurationSeconds > 0
      ? runDurationSeconds
      : elapsedSeconds > 0
        ? elapsedSeconds
        : DEFAULT_RUN_DURATION_SECONDS;
  const timeTension = clamp01(elapsedSeconds / horizon);
  const enemyTension = maxEnemies > 0 ? clamp01(aliveEnemies / maxEnemies) : 0;
  return clamp01(
    timeTension * MUSIC_TENSION_WEIGHTS.time + enemyTension * MUSIC_TENSION_WEIGHTS.enemies,
  );
}

/**
 * Selects the track tier for a level at a given intensity, without loading
 * or playing anything. Pure and deterministic.
 * @param {number|string} level
 * @param {Object} state
 * @returns {{levelId: string, track: {id:string, src:string, intensity:number}, intensity: number, index: number}}
 */
export function selectLevelTrack(level, state = {}) {
  const levelId = resolveLevelId(level);
  const intensity = computeMusicIntensity(state);
  const tracks = LEVEL_MUSIC_TRACKS[levelId] ?? LEVEL_MUSIC_TRACKS[DEFAULT_LEVEL_ID];
  let index = 0;
  while (index + 1 < tracks.length && tracks[index + 1].intensity <= intensity) {
    index += 1;
  }
  const track = tracks[index];
  return { levelId, track, intensity, index };
}

// ---------------------------------------------------------------------------
// Track source contract
// ---------------------------------------------------------------------------

/**
 * Track source contract
 * @typedef {Object} TrackSource
 * @property {Function} play - starts playback
 * @property {Function} stop - stops playback
 * @property {Function} [setVolume] - master volume (0..1)
 * @property {Function} [setIntensity] - live intensity applied to the playing track (0..1)
 */

// ---------------------------------------------------------------------------
// Music service: loads, plays, and escalates track intensity over time
// ---------------------------------------------------------------------------

/**
 * LevelMusicService: loads, plays, and escalates track intensity over time
 * @param {Object} params
 * @param {Function} params.loadTrack - (track) => Promise<TrackSource>
 * @param {number|string} [params.level=DEFAULT_LEVEL_ID]
 * @param {number} [params.volume=0.5] - master volume (0..1)
 * @param {boolean} [params.enabled=true]
 */
export class LevelMusicService {
  constructor({ loadTrack, level = DEFAULT_LEVEL_ID, volume = 0.5, enabled = true } = {}) {
    if (typeof loadTrack !== 'function') {
      throw new TypeError(
        'LevelMusicService requires a loadTrack port: (track) => Promise<TrackSource>',
      );
    }
    this.loadTrack = loadTrack;
    this.enabled = Boolean(enabled);
    this.volume = clamp01(volume);
    this.tracks = [];
    this.currentIndex = 0;
    this.currentSource = null;
    this.currentTrackId = null;
    this.loadedSources = new Map();
    this.lastSelection = null;
    this.pendingSwitchId = null;
    this.pendingSwitch = null;
    this.stopped = false;

    this.setLevel(level);
  }

  /**
   * Changes the level (number or biome id) and resets music to the calm tier.
   * @param {number|string} level
   */
  setLevel(level) {
    this.level = level;
    this.levelId = resolveLevelId(level);
    this.tracks =
      [...(LEVEL_MUSIC_TRACKS[this.levelId] ?? LEVEL_MUSIC_TRACKS[DEFAULT_LEVEL_ID])] ?? [];
    // New level always starts at the calm tier.
    this.currentIndex = 0;
    this.currentTrackId = null;
    this.lastSelection = null;
  }

  /**
   * Loads and starts playing the calm track tier for the configured level.
   * Call once after `setLevel` (or after creating the service with a level).
   * @returns {Promise<{levelId, track, intensity, index}>} the started selection
   */
  async start() {
    if (!this.enabled) return this.lastSelection ?? null;
    const selection = selectLevelTrack(this.level, {
      elapsedSeconds: 0,
      runDurationSeconds: DEFAULT_RUN_DURATION_SECONDS,
    });
    await this._switchTrack(selection.track.id, selection.track);
    this.lastSelection = selection;
    return selection;
  }

  /**
   * Recomputes music intensity from the current state and advances through
   * track tiers as tension rises. Call once per frame/tick while the run runs.
   * @param {Object} state - { elapsedSeconds, runDurationSeconds, aliveEnemies, maxEnemies }
   * @returns {Promise<{levelId, trackId, track, intensity, index} | null>}
   */
  async update(state = {}) {
    if (!this.enabled) return this.lastSelection ?? null;
    const intensity = computeMusicIntensity(state);

    // Monotonic escalation: only move forward through intensity tiers; the
    // music never drops back to a calmer tier within a single run.
    let index = this.currentIndex;
    while (index + 1 < this.tracks.length && this.tracks[index + 1].intensity <= intensity) {
      index += 1;
    }
    const track = this.tracks[index];
    if (index !== this.currentIndex) {
      await this._switchTrack(track.id, track);
    }
    this.currentIndex = index;
    this._applyIntensity(intensity);

    const selection = {
      levelId: this.levelId,
      trackId: track.id,
      track,
      intensity,
      index,
    };
    this.lastSelection = selection;
    return selection;
  }

  /**
   * Loads a track (if not already loaded), stops the previous source, and
   * starts playing the new one. Safe to call repeatedly; the last switch wins.
   * @param {string} trackId
   * @param {Object} track
   * @private
   */
  async _switchTrack(trackId, track) {
    if (this.pendingSwitchId === trackId && this.pendingSwitch) {
      await this.pendingSwitch;
      return;
    }
    let resolveSwitch;
    this.pendingSwitch = new Promise((resolve) => {
      resolveSwitch = resolve;
    });
    this.pendingSwitchId = trackId;

    let source;
    try {
      source = this.loadedSources.get(trackId);
      if (!source) {
        source = await this.loadTrack(track);
        this.loadedSources.set(trackId, source);
      }
    } catch {
      // Optional audio must never break gameplay; keep whatever is playing.
      this.pendingSwitchId = null;
      resolveSwitch?.();
      return;
    }

    // A newer switch request superseded this one.
    if (this.pendingSwitchId !== trackId || this.stopped) {
      this.currentSource?.stop?.();
      this.pendingSwitchId = null;
      resolveSwitch?.();
      return;
    }

    // Crossfade: stop the previous source, start the new one.
    this.currentSource?.stop?.();
    this.currentSource = source;
    this.currentTrackId = trackId;
    source.setVolume?.(this.volume);
    source.play?.();
    this.pendingSwitchId = null;
    resolveSwitch?.();
  }

  /**
   * Applies continuous intensity to the currently playing source when the
   * source supports it (e.g. raising playback rate / tempo as tension rises).
   * @param {number} intensity - 0 (calm) .. 1 (tense)
   * @private
   */
  _applyIntensity(intensity) {
    if (this.currentSource && typeof this.currentSource.setIntensity === 'function') {
      this.currentSource.setIntensity(clamp01(intensity));
    }
  }

  /**
   * Stops playback and releases the current source. Call when the run ends
   * or the game returns to the main menu.
   */
  stop() {
    this.stopped = true;
    this.currentSource?.stop?.();
    this.currentSource = null;
    this.currentTrackId = null;
    this.currentIndex = 0;
    this.pendingSwitchId = null;
  }

  /**
   * Updates the master volume and applies it to the current source.
   * @param {number} volume - 0..1
   */
  setVolume(volume) {
    this.volume = clamp01(volume);
    this.currentSource?.setVolume?.(this.volume);
  }

  /**
   * Read-only view of the current selection (used by presentation/debug).
   * @returns {{levelId, trackId, track, intensity, index} | null}
   */
  getSelection() {
    return this.lastSelection;
  }
}

// ---------------------------------------------------------------------------
// Browser adapter (optional): loadTrack implementation with HTMLAudioElement
// ---------------------------------------------------------------------------

/**
 * Builds a `loadTrack` port that decodes tracks with looping HTMLAudioElements.
 * Volume and intensity are applied live: intensity raises playback rate
 * (tempo) on top of the master volume.
 * @returns {Function} loadTrack(track) => Promise<TrackSource>
 */
export function createBrowserTrackLoader() {
  const AudioCtor =
    typeof globalThis.Audio === 'function'
      ? globalThis.Audio
      : typeof Audio === 'function'
        ? Audio
        : null;

  return async function loadTrack(track) {
    if (!AudioCtor) {
      throw new Error('Audio is not available in this environment');
    }
    const audio = new AudioCtor();
    audio.src = track.src;
    audio.loop = true;
    let masterVolume = 1;
    const apply = () => {
      audio.volume = Math.min(1, Math.max(0, masterVolume));
    };
    return {
      play() {
        audio.play().catch(() => {});
      },
      stop() {
        audio.pause();
        audio.currentTime = 0;
      },
      setVolume(v) {
        masterVolume = Math.min(1, Math.max(0, Number(v ?? 0)));
        apply();
      },
      setIntensity(intensity) {
        audio.playbackRate = 0.8 + 0.4 * Math.min(1, Math.max(0, intensity));
        apply();
      },
    };
  };
}
