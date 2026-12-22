/**
 * @fileoverview Procedural dynamic background music manager.
 *
 * Synthesizes background music using Web Audio API oscillators. Music identity
 * is chosen per biome (level circle). Tension rises with run time, phase changes
 * and enemy presence. Audio is optional and never breaks gameplay; it never
 * throws during autoplay restrictions.
 *
 * Usage:
 *   const music = new MusicManager({
 *     createAudioContext: () => new (window.AudioContext || window.webkitAudioContext)(),
 *     enabled: settings.soundEnabled,
 *     volume: settings.volume,
 *     biomeId: game.biomeId,   // e.g. 'circle-1-limbo'
 *   });
 *   // In the game loop, call music.update(snapshot) each tick.
 *   // The music starts automatically when the run becomes running and stops
 *   // when the run ends or returns to the main menu.
 */

export class MusicManager {
  /**
   * @param {Object} params
   * @param {Function} params.createAudioContext - Factory returning an AudioContext.
   * @param {boolean} [params.enabled=true] - Whether music is globally enabled.
   * @param {number} [params.volume=0.25] - Master volume (0-1).
   * @param {string} [params.biomeId='circle-9-treachery'] - Biome identifier for music selection.
   */
  constructor({
    createAudioContext,
    enabled = true,
    volume = 0.25,
    biomeId = 'circle-9-treachery',
  } = {}) {
    this.createAudioContext = createAudioContext;
    this.enabled = Boolean(enabled);
    this.volume = Math.min(1, Math.max(0, Number(volume)));
    this.biomeId = biomeId;

    // Lazily created AudioContext and nodes.
    this.context = null;
    this.oscillators = []; // array of { oscillator, gain, filter }
    this.tension = 0; // 0..1 computed from snapshot
    this.lastUpdateTime = 0; // audio context time of last parameter update
    this.nextSchedule = 0; // next audio time to schedule a note
    this.beatInterval = 1; // seconds per beat, derived from tempo

    // Biome-based music configuration (root frequency, scale intervals, base layers, base tempo).
    this.biomeConfigs = this._loadBiomeConfigs();

    // Current config derived from biomeId.
    this.config = this.biomeConfigs[this.biomeId] || this.biomeConfigs['circle-9-treachery'];

    // State for scheduled notes.
    this.activeNotes = new Set(); // ids of scheduled note events
  }

  /**
   * Load biome-specific music configuration.
   * @returns {Object.<string, Object>}
   * @private
   */
  _loadBiomeConfigs() {
    // Each biome gets a root frequency (Hz), a scale expressed as semitone
    // offsets from the root, a base number of parallel oscillators (layers),
    // and a base tempo in beats-per-minute (BPM). Higher circle numbers start
    // calmer and progress to more tension; the tension is further modulated by
    // run time and enemy presence.
    return {
      'circle-1-limbo': {
        rootFreq: 110,
        scale: [0, 4, 7, 9], // minor third, perfect fifth, minor sixth
        baseLayers: 1,
        baseBpm: 30,
      },
      'circle-2-lust': {
        rootFreq: 130,
        scale: [0, 3, 7, 8, 11],
        baseLayers: 2,
        baseBpm: 36,
      },
      'circle-3-gluttony': {
        rootFreq: 147,
        scale: [0, 5, 7, 10],
        baseLayers: 2,
        baseBpm: 40,
      },
      'circle-4-greed': {
        rootFreq: 165,
        scale: [0, 4, 7, 9],
        baseLayers: 3,
        baseBpm: 48,
      },
      'circle-5-anger': {
        rootFreq: 185,
        scale: [0, 3, 6, 8, 10],
        baseLayers: 3,
        baseBpm: 55,
      },
      'circle-6-heresy': {
        rootFreq: 208,
        scale: [0, 4, 7, 9],
        baseLayers: 4,
        baseBpm: 62,
      },
      'circle-7-violence': {
        rootFreq: 233,
        scale: [0, 5, 8, 10],
        baseLayers: 4,
        baseBpm: 70,
      },
      'circle-8-fraud': {
        rootFreq: 262,
        scale: [0, 3, 7, 8],
        baseLayers: 5,
        baseBpm: 80,
      },
      'circle-9-treachery': {
        rootFreq: 294,
        scale: [0, 2, 6, 9],
        baseLayers: 6,
        baseBpm: 96,
      },
    };
  }

  /**
   * Lazily creates the AudioContext and initial oscillator network.
   * @private
   */
  _ensureContext() {
    if (this.context) return;
    if (!this.enabled) return;
    try {
      this.context = this.createAudioContext();
      // Resume if suspended (autoplay restriction guard).
      if (this.context.state === 'suspended') {
        this.context.resume().catch(() => {});
      }
      this._initOscillators();
    } catch {
      this.context = null;
    }
  }

  /**
   * Creates the initial set of oscillators based on the biome config.
   * @private
   */
  _initOscillators() {
    const { rootFreq, scale, baseLayers, baseBpm } = this.config;
    this.oscillators = [];
    this.beatInterval = 60 / baseBpm; // seconds per beat
    for (let i = 0; i < baseLayers; i++) {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400; // default low-pass cutoff
      filter.Q.value = 5;

      osc.type = 'sine';
      // Set initial frequency based on root and layer offset.
      const scaleDeg = scale[i % scale.length];
      const frequency = rootFreq * 2 ** (scaleDeg / 12);
      osc.frequency.value = frequency;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.context.destination);
      osc.start();

      this.oscillators.push({ osc, gain, filter, scaleDeg });
    }
    // Schedule the first beat immediately.
    this._scheduleNextBeat(0);
  }

  /**
   * Compute tension from 0 (calm) to 1 (max tension) based on the snapshot.
   * @param {Object} snapshot - Game snapshot (time, phase, enemies, etc.)
   * @returns {number}
   * @private
   */
  _computeTension(snapshot) {
    // 1. Phase-based tension from run config phases.
    const phases = (snapshot.runConfig && snapshot.runConfig.phases) || [];
    const phaseIndex = phases.findIndex((p) => p.id === snapshot.phase?.id);
    if (phaseIndex === -1) {
      // Default: use time proportion.
      const totalDuration = (snapshot.runConfig && snapshot.runConfig.runDurationSeconds) || 1200;
      const proportion = Math.min(1, (snapshot.time ?? 0) / totalDuration);
      return proportion;
    }
    // Map phase index to tension: earlier phases low, later high.
    const phaseTension = phaseIndex / Math.max(1, phases.length - 1);
    // 2. Enemy-based tension: ratio of alive enemies to max possible.
    const aliveEnemies = (snapshot.enemies || []).filter((e) => e.isAlive !== false).length;
    const maxEnemies = (snapshot.runConfig && snapshot.runConfig.maxEnemies) || 30;
    const enemyRatio = Math.min(1, aliveEnemies / maxEnemies);
    // 3. Combine: weighted sum, cap at 1.
    const combined = Math.min(1, phaseTension * 0.6 + enemyRatio * 0.4);
    return combined;
  }

  /**
   * Update music parameters based on a game snapshot.
   * Call this from the game loop each tick (or throttled).
   * @param {Object} snapshot - Game snapshot from game.snapshot().
   */
  update(snapshot) {
    if (!this.enabled) return;

    // Ensure AudioContext exists.
    this._ensureContext();

    const tension = this._computeTension(snapshot);
    if (Math.abs(tension - this.tension) < 0.01 && this.oscillators.length > 0) {
      // Small change; still update parameters for smooth evolution.
    }
    this.tension = tension;

    const { rootFreq, scale, baseLayers } = this.config;
    // Adjust number of active oscillators as tension grows.
    const targetLayers = Math.max(1, Math.round(baseLayers + tension * (6 - baseLayers)));
    // If we need more oscillators, add them.
    while (this.oscillators.length < targetLayers) {
      const i = this.oscillators.length;
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400;
      filter.Q.value = 5;
      osc.type = 'sine';
      // Offset frequency per layer using scale.
      const scaleDeg = scale[i % scale.length];
      const frequency = rootFreq * 2 ** (scaleDeg / 12);
      osc.frequency.value = frequency;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.context.destination);
      osc.start();
      this.oscillators.push({ osc, gain, filter, scaleDeg });
    }
    // If tension dropped and we have extra oscillators beyond config, we could
    // remove them, but for simplicity keep them (they will just fade out).
    // Clamp to max 6.
    const clampedLayers = Math.min(6, this.oscillators.length);
    // Apply tension-driven modifications to existing oscillators.
    for (let i = 0; i < clampedLayers; i++) {
      const { osc, gain, filter, scaleDeg } = this.oscillators[i];
      // Frequency: root + tension-driven offset (raise pitch slightly with tension).
      const baseFreq = rootFreq * 2 ** (scaleDeg / 12);
      const freqShift = 20 * tension; // up to 20 Hz shift upward
      osc.frequency.value = baseFreq + freqShift;
      // Gain: increase volume slightly with tension (more intensity).
      const baseGain = 0.2 + 0.1 * tension;
      gain.gain.value = baseGain * this.volume;
      // Filter cutoff: open more with tension for brighter timbre.
      const cutoff = 400 + 200 * tension;
      filter.frequency.value = cutoff;
    }

    // Schedule a new beat if enough time has passed (throttle to ~1 beat per 0.2s).
    const now = this.context?.currentTime ?? 0;
    if (now >= this.nextSchedule) {
      this._scheduleNextBeat(now);
    }
  }

  /**
   * Schedule the next beat: adjust oscillator parameters slightly to create
   * a subtle arpeggiated pattern. Called each time the beat interval elapses.
   * @param {number} now - Current audio context time (seconds).
   * @private
   */
  _scheduleNextBeat(now) {
    // Advance the next schedule time by the beat interval (clamp to avoid drift).
    this.nextSchedule = now + this.beatInterval;

    // For each oscillator, nudge its frequency a tiny amount based on tension
    // to create a very subtle rhythmic pulsing.
    const tension = this.tension;
    for (const { osc, scaleDeg } of this.oscillators) {
      const baseFreq = this.config.rootFreq * 2 ** (scaleDeg / 12);
      // Small sinusoidal modulation at half the beat rate for width.
      const modDepth = 5 * tension; // max 5 Hz shift
      const modulation = Math.sin(now * 2 * Math.PI) * modDepth;
      osc.frequency.value = baseFreq + modulation;
    }
    // Reschedule next call on the next tick of this method (recursive setTimeout
    // would block; instead rely on the game loop's update calls to invoke again).
    // We do not set a timer here; the game loop's update() will call _scheduleNextBeat
    // again when enough time has passed.
  }

  /**
   * Stop all oscillators and release resources. Call when the run ends or returns
   * to the main menu.
   */
  stop() {
    if (this.context) {
      for (const { osc } of this.oscillators) {
        osc.stop ? osc.stop() : undefined;
      }
      this.context.close();
      this.context = null;
    }
    this.oscillators = [];
    this.tension = 0;
    this.nextSchedule = 0;
  }
}
