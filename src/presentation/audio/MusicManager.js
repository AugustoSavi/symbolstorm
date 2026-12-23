/**
 * @fileoverview Procedural dynamic background music manager.
 *
 * Synthesizes background music using Web Audio API oscillators. Music identity
 * is chosen per biome (level circle). Tension rises with run time, phase changes
 * and enemy presence. Audio is optional and never breaks gameplay; it never
 * throws during autoplay restrictions.
 *
 * Harmony: every level uses a consonant chord (major triad by default) with
 * octave-doubled layers and a smooth arpeggiated pattern, so the music sounds
 * coherent and pleasant to listen to. As tension rises, layers are added and
 * the arpeggio cycles faster with brighter filters and more volume.
 */

/**
 * Static biome music templates. Used when no random port is injected.
 * Each biome shares a consonant major triad [0, 4, 7] so every level
 * sounds harmonically coherent. `baseLayers` and `baseBpm` vary per biome.
 * @type {Object.<string, Object>}
 */
export const BIOME_MUSIC_TEMPLATES = {
  'circle-1-limbo': {
    rootFreq: 110,
    chord: [0, 4, 7],
    baseLayers: 2,
    baseBpm: 30,
  },
  'circle-2-lust': {
    rootFreq: 130,
    chord: [0, 4, 7],
    baseLayers: 3,
    baseBpm: 36,
  },
  'circle-3-gluttony': {
    rootFreq: 147,
    chord: [0, 4, 7],
    baseLayers: 3,
    baseBpm: 40,
  },
  'circle-4-greed': {
    rootFreq: 165,
    chord: [0, 4, 7],
    baseLayers: 4,
    baseBpm: 48,
  },
  'circle-5-anger': {
    rootFreq: 185,
    chord: [0, 4, 7],
    baseLayers: 4,
    baseBpm: 55,
  },
  'circle-6-heresy': {
    rootFreq: 208,
    chord: [0, 4, 7],
    baseLayers: 5,
    baseBpm: 62,
  },
  'circle-7-violence': {
    rootFreq: 233,
    chord: [0, 4, 7],
    baseLayers: 5,
    baseBpm: 70,
  },
  'circle-8-fraud': {
    rootFreq: 262,
    chord: [0, 4, 7],
    baseLayers: 6,
    baseBpm: 80,
  },
  'circle-9-treachery': {
    rootFreq: 294,
    chord: [0, 4, 7],
    baseLayers: 6,
    baseBpm: 96,
  },
};

/**
 * Allowed value ranges for randomized generation, per biome id.
 * Only baseLayers and baseBpm vary per biome; the chord is fixed (major triad)
 * so every level sounds harmonically coherent.
 * @type {Object.<string, {minLayers: number, maxLayers: number, minBpm: number, maxBpm: number}>}
 */
export const BIOME_MUSIC_RANGES = {
  'circle-1-limbo': { minLayers: 1, maxLayers: 2, minBpm: 24, maxBpm: 36 },
  'circle-2-lust': { minLayers: 1, maxLayers: 3, minBpm: 29, maxBpm: 43 },
  'circle-3-gluttony': { minLayers: 1, maxLayers: 3, minBpm: 32, maxBpm: 48 },
  'circle-4-greed': { minLayers: 2, maxLayers: 4, minBpm: 38, maxBpm: 58 },
  'circle-5-anger': { minLayers: 2, maxLayers: 4, minBpm: 44, maxBpm: 66 },
  'circle-6-heresy': { minLayers: 2, maxLayers: 5, minBpm: 50, maxBpm: 74 },
  'circle-7-violence': { minLayers: 3, maxLayers: 5, minBpm: 56, maxBpm: 84 },
  'circle-8-fraud': { minLayers: 3, maxLayers: 6, minBpm: 64, maxBpm: 96 },
  'circle-9-treachery': { minLayers: 3, maxLayers: 6, minBpm: 76, maxBpm: 115 },
};

/** Copies the static templates so callers cannot mutate them. */
function cloneTemplateConfigs() {
  const copy = {};
  for (const [id, template] of Object.entries(BIOME_MUSIC_TEMPLATES)) {
    copy[id] = {
      rootFreq: template.rootFreq,
      chord: [...template.chord],
      baseLayers: template.baseLayers,
      baseBpm: template.baseBpm,
    };
  }
  return copy;
}

/**
 * Generates randomized biome configs for every biome.
 * The chord is fixed (major triad) for harmonious output; baseLayers and
 * baseBpm are randomized within per-biome ranges.
 * @param {Object} random - Random port with next() (float in [0,1)) and int(min,max).
 * @returns {Object.<string, Object>} biome id -> { chord, baseLayers, baseBpm }
 */
export function generateBiomeConfigs(random) {
  const configs = {};
  for (const [id, template] of Object.entries(BIOME_MUSIC_TEMPLATES)) {
    const range = BIOME_MUSIC_RANGES[id];
    const baseLayers = random.int(range.minLayers, range.maxLayers);
    const baseBpm = random.int(range.minBpm, range.maxBpm);
    configs[id] = {
      rootFreq: template.rootFreq,
      chord: [...template.chord],
      baseLayers,
      baseBpm,
    };
  }
  return configs;
}

export class MusicManager {
  /**
   * @param {Object} params
   * @param {Function} params.createAudioContext - Factory returning an AudioContext.
   * @param {boolean} [params.enabled=true] - Whether music is globally enabled.
   * @param {number} [params.volume=0.25] - Master volume (0-1).
   * @param {string} [params.biomeId='circle-9-treachery'] - Biome identifier for music selection.
   * @param {Object} [params.random] - Random port (next(), int(min,max)) used to
   *   randomize baseLayers and baseBpm. When omitted, static templates are used.
   */
  constructor({
    createAudioContext,
    enabled = true,
    volume = 0.25,
    biomeId = 'circle-9-treachery',
    random = null,
  } = {}) {
    this.createAudioContext = createAudioContext;
    this.enabled = Boolean(enabled);
    this.volume = Math.min(1, Math.max(0, Number(volume)));
    this.biomeId = biomeId;

    // Lazily created AudioContext and nodes.
    this.context = null;
    this.oscillators = []; // array of { oscillator, gain, filter, scaleDeg, octaveOffset }
    this.tension = 0; // 0..1 computed from snapshot
    this.nextSchedule = 0; // next audio time to schedule a note
    this.beatInterval = 1; // seconds per beat, derived from tempo

    // Random port used to generate biome configs (null keeps static templates).
    this.random = random ?? null;

    // Biome-based music configuration.
    this.biomeConfigs = this._loadBiomeConfigs();

    // Current config derived from biomeId.
    this.config = this.biomeConfigs[this.biomeId] || this.biomeConfigs['circle-9-treachery'];

    // Max oscillators cap (richness ceiling)
    this.maxLayers = Math.min(8, this.config.baseLayers);

    // Arpeggio cycle: chord tones in order
    this.chord = this.config.chord;

    // Master output gain node used for the 3-second fade-in at start.
    this.masterGain = null;
  }

  /**
   * Load biome-specific music configuration.
   *
   * When a random port was injected, baseLayers and baseBpm are randomized
   * per biome. Without a random port, the static templates are used.
   * @returns {Object.<string, Object>}
   * @private
   */
  _loadBiomeConfigs() {
    if (this.random) return generateBiomeConfigs(this.random);
    return cloneTemplateConfigs();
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
      if (this.context.state === 'suspended') {
        this.context.resume().catch(() => {});
      }
      // Master gain used for the global volume and the initial fade-in.
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.context.destination);
      this._initOscillators();
    } catch {
      this.context = null;
    }
  }

  /**
   * Creates the initial set of oscillators using harmonic chord voicing.
   * Layers are assigned chord tones (0, 4, 7 for major triad) and octave
   * offsets to create a rich, consonant sound.
   * @private
   */
  _initOscillators() {
    const { chord, baseLayers } = this.config;
    this.oscillators = [];
    this.beatInterval = 60 / this.config.baseBpm; // seconds per beat

    // Assign layers: first the chord tones (in order), then octave doubles.
    const layerAssignments = [];
    for (const scaleDeg of chord) {
      layerAssignments.push({ scaleDeg, octaveOffset: 0 });
    }
    // Add octave-doubled layers (up an octave) to enrich the sound
    for (let i = 0; i < baseLayers - chord.length; i++) {
      layerAssignments.push({ scaleDeg: chord[i % chord.length], octaveOffset: 1 });
    }

    for (const { scaleDeg, octaveOffset } of layerAssignments) {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      filter.Q.value = 4;

      osc.type = 'sine';
      const frequency = this.config.rootFreq * 2 ** ((scaleDeg + 12 * octaveOffset) / 12);
      osc.frequency.value = frequency;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start();

      this.oscillators.push({ osc, gain, filter, scaleDeg, octaveOffset });
    }
    // 3‑second fade‑in when the music starts
    const now = this.context.currentTime;
    this.masterGain.gain.setValueAtTime(0, now);
    this.masterGain.gain.linearRampToValueAtTime(this.volume, now + 3);
    // Initial chord: play all chord tones in order (arpeggio)
    this._scheduleNextBeat(0);
  }

  /**
   * Compute tension from 0 (calm) to 1 (max tension) based on the snapshot.
   * @param {Object} snapshot - Game snapshot (time, phase, enemies, etc.)
   * @returns {number}
   * @private
   */
  _computeTension(snapshot) {
    // Time-based tension: smoothstep over run duration
    const totalDuration = (snapshot.runConfig && snapshot.runConfig.runDurationSeconds) || 1200;
    const timeRatio = Math.min(1, (snapshot.time ?? 0) / totalDuration);
    const timeTension = timeRatio * timeRatio * (3 - 2 * timeRatio); // smoothstep

    // Phase-based tension (if available)
    const phases = (snapshot.runConfig && snapshot.runConfig.phases) || [];
    const phaseIndex = phases.findIndex((p) => p.id === snapshot.phase?.id);
    let phaseTension = 0;
    if (phaseIndex >= 0 && phases.length > 1) {
      phaseTension = phaseIndex / (phases.length - 1);
    }

    // Enemy-based tension: ratio of alive enemies to max possible
    const aliveEnemies = (snapshot.enemies || []).filter((e) => e.isAlive !== false).length;
    const maxEnemies = (snapshot.runConfig && snapshot.runConfig.maxEnemies) || 30;
    const enemyRatio = Math.min(1, aliveEnemies / maxEnemies);

    // Combine: time 50%, phase 30%, enemies 20%
    return Math.min(1, timeTension * 0.5 + phaseTension * 0.3 + enemyRatio * 0.2);
  }

  /**
   * Update music parameters based on a game snapshot.
   * @param {Object} snapshot - Game snapshot from game.snapshot().
   */
  update(snapshot) {
    if (!this.enabled) return;
    this._ensureContext();
    const tension = this._computeTension(snapshot);
    this.tension = tension;

    // Ensure we have enough layers for the base configuration,
    // but cap at maxLayers for performance.
    while (
      this.oscillators.length < this.config.baseLayers &&
      this.oscillators.length < this.maxLayers
    ) {
      this._addLayer();
    }

    // Schedule next beat if interval elapsed
    const now = this.context?.currentTime ?? 0;
    if (now >= this.nextSchedule) {
      this._scheduleNextBeat(now);
    }
  }

  /**
   * Add one more layer following the harmonic voicing pattern.
   * @private
   */
  _addLayer() {
    if (!this.context) return;
    if (this.oscillators.length >= this.maxLayers) return;
    const { chord } = this.config;
    // Add octave-doubled versions of chord tones
    const scaleDeg = chord[this.oscillators.length % chord.length];
    const octaveOffset = Math.floor(this.oscillators.length / chord.length) > 0 ? 1 : 0;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    filter.Q.value = 4;
    osc.type = 'sine';
    const frequency = this.config.rootFreq * 2 ** ((scaleDeg + 12 * octaveOffset) / 12);
    osc.frequency.value = frequency;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    this.oscillators.push({ osc, gain, filter, scaleDeg, octaveOffset });
  }

  /**
   * Schedule the next beat: advance each oscillator through the chord tones
   * to create a gentle arpeggiated pattern. Called each beat interval.
   * @param {number} now - Current audio context time (seconds).
   * @private
   */
  _scheduleNextBeat(now) {
    this.nextSchedule = now + this.beatInterval;

    // Each beat, cycle through chord tones (arpeggio pattern)
    const rootFreq = this.config.rootFreq;
    const chord = this.chord.length > 0 ? this.chord : [0, 4, 7];
    // Arpeggio cycle: root -> fifth -> third -> root (one chord tone per beat)
    const stepsPerCycle = chord.length;
    const beatNumber = Math.floor(now / this.beatInterval);
    const stepIndex = beatNumber % stepsPerCycle;

    // Update each oscillator to the current step's chord tone
    // with smooth frequency transition (portamento)
    for (let i = 0; i < this.oscillators.length; i++) {
      const o = this.oscillators[i];
      const targetScaleDeg = chord[stepIndex];
      const targetFreq = rootFreq * 2 ** (targetScaleDeg / 12);
      // Smooth transition: move 15% toward target each beat
      const currentFreq = o.osc.frequency.value;
      const newFreq = currentFreq + (targetFreq - currentFreq) * 0.15;
      o.osc.frequency.value = newFreq;

      // Filter responds to tension: brighter when more tense
      const targetFilterFreq = 500 + 400 * this.tension;
      const filterDiff = targetFilterFreq - o.filter.frequency.value;
      o.filter.frequency.value += filterDiff * 0.2;

      // Volume breathes with tension
      const targetGain = 0.2 * (0.6 + 0.4 * this.tension);
      o.gain.gain.value = targetGain * this.volume;
    }
  }

  /**
   * Pause music without destroying context - for game pause.
   */
  pause() {
    if (this.context && this.context.state === 'running') {
      this.context.suspend().catch(() => {});
    }
  }

  /**
   * Resume music after pause.
   */
  resume() {
    if (this.context && this.context.state === 'suspended') {
      this.context.resume().catch(() => {});
    }
  }

  /**
   * Set the master volume (0-1) for the music master gain.
   * Applies immediately to any playing music.
   * @param {number} volume - New volume between 0 and 1.
   */
  setVolume(volume) {
    if (!this.masterGain) return;
    const v = Math.min(1, Math.max(0, Number(volume)));
    this.volume = v;
    this.masterGain.gain.value = v;
  }

  /**
   * Stop all oscillators and release resources. Call when the run ends or returns
   * to the main menu.
   */
  stop() {
    if (this.context) {
      for (const o of this.oscillators) {
        if (typeof o.osc.stop === 'function') o.osc.stop();
      }
      this.context.close();
      this.context = null;
    }
    this.oscillators = [];
    this.tension = 0;
    this.nextSchedule = 0;
  }
}
