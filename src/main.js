import { RandomProviderImpl } from './infrastructure/random/RandomProvider.js';
import { GameEngine, FIXED_TIMESTEP_SECONDS } from './application/game/Game.js';
import { Renderer } from './application/renderer.js';
import {
  findWeaponDefinition,
  gameCatalogs,
  getNextLevelXp,
} from './application/game/GameQueries.js';
import { TouchGesture } from './presentation/input/touchGesture.js';
import { MusicManager } from './presentation/audio/MusicManager.js';
import { openRunSelectorDialog } from './presentation/input/runSelectorDialog.js';
import {
  DEFAULT_CONTROL_BINDINGS,
  CONTROL_ACTIONS,
  assignGamepadBinding,
  assignKeyBinding,
  formatGamepadButton,
  formatKeyboardCode,
  getActionForKeyCode,
  normalizeControlBindings,
} from './presentation/input/controlBindings.js';
import {
  findPressedGamepadButtons,
  formatControllerStatus,
  GamepadInput,
} from './presentation/input/gamepadInput.js';
import { MetaStorage } from './infrastructure/persistence/MetaStorage.js';
import { MetaProgressionService } from './application/progression/MetaProgressionService.js';
import { init as i18nInit, setLang as i18nSetLang, t as i18nT } from './presentation/i18n.js';
import { SettingsStorage } from './infrastructure/persistence/SettingsStorage.js';
import { ControlsStorage } from './infrastructure/persistence/ControlsStorage.js';
import { AudioAdapter } from './infrastructure/audio/AudioAdapter.js';
import { WakeLockManager } from './presentation/wakeLock.js';

// ---------------------------------------------------------------------------
// Bootstrapping
// ---------------------------------------------------------------------------

const randomProvider = new RandomProviderImpl('Symbolstorm_001');
const game = new GameEngine({ random: randomProvider });

const metaService = new MetaProgressionService({
  storage: new MetaStorage({ storage: globalThis.localStorage ?? null }),
});

const settingsStorage = new SettingsStorage({ storage: globalThis.localStorage ?? null });
let settings = settingsStorage.load();
const controlsStorage = new ControlsStorage({
  storage: globalThis.localStorage ?? null,
  normalize: normalizeControlBindings,
  createDefault: () => normalizeControlBindings(DEFAULT_CONTROL_BINDINGS),
});
let controlBindings = controlsStorage.load();
const audio = new AudioAdapter({
  createContext: () => {
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    return AudioContextClass ? new AudioContextClass() : null;
  },
  enabled: settings.soundEnabled,
  volume: settings.volume,
});
const wakeLockManager = new WakeLockManager();

game.startRun({
  seed: 'Symbolstorm_001',
  unlockedWeapons: metaService.state.unlockedWeapons,
  unlockedFusions: metaService.state.unlockedFusions,
});

// ---------------------------------------------------------------------------
// Rendering / DOM bootstrap
// ---------------------------------------------------------------------------

const canvas = document.getElementById('game-canvas');
const renderer = new Renderer(canvas);
renderer.setup(window.innerWidth, window.innerHeight);
const hud = document.getElementById('hud');
const hudText = document.getElementById('hud-text');
const hudHpBar = document.getElementById('hud-hp-bar');
const hudXpBar = document.getElementById('hud-xp-bar');
const hudEnergyBar = document.getElementById('hud-energy-bar');
const pauseButton = document.getElementById('pause-button');

function handleResize() {
  renderer.setup(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', handleResize);

// ---------------------------------------------------------------------------
// Main menu and modal elements
// ---------------------------------------------------------------------------

const mainMenu = document.getElementById('main-menu');
const mainPlayBtn = document.getElementById('menu-play');
const mainProgressionBtn = document.getElementById('menu-progression');
const mainExtrasBtn = document.getElementById('menu-extras');
const mainSettingsBtn = document.getElementById('menu-settings');
const mainLanguageBtn = document.getElementById('menu-language');
const mainCharacterSelect = document.getElementById('main-character');
const mainBiomeSelect = document.getElementById('main-biome');
const mainDifficultySelect = document.getElementById('main-difficulty');
const selectorStatus = document.getElementById('selector-status');
const runSelectorDialog = document.getElementById('run-selector-dialog');
// Submenu screens
const runScreen = document.getElementById('menu-run-screen');
const menuStartRunBtn = document.getElementById('menu-start-run');
const menuBackRunBtn = document.getElementById('menu-back-run');
const extrasScreen = document.getElementById('menu-extras-screen');
const extrasStatsBtn = document.getElementById('extras-stats');
const settingsControlsBtn = document.getElementById('settings-controls');
const settingsRemapBtn = document.getElementById('settings-remap');
const extrasBackBtn = document.getElementById('extras-back');
const settingsScreen = document.getElementById('menu-settings-screen');
const settingsBackBtn = document.getElementById('settings-back');
const languageScreen = document.getElementById('menu-language-screen');
const languageBackBtn = document.getElementById('language-back');

const progressionScreen = document.getElementById('menu-progression-screen');
const progressionBackBtn = document.getElementById('progression-back');
const progressionCirclesSelect = document.getElementById('progression-circles');
const progressionCharactersSelect = document.getElementById('progression-characters');
const progressionShopBtn = document.getElementById('progression-shop');
const weaponModal = document.getElementById('weapon-selection-modal');
const optionsContainer = document.getElementById('weapon-options');
const cancelBtn = document.getElementById('modal-cancel');

const goOverModal = document.getElementById('game-over-modal');
const goRestartBtn = document.getElementById('go-restart');
const goMainMenuBtn = document.getElementById('go-main-menu');
const goTitle = document.getElementById('go-title');
const goKills = document.getElementById('go-kills');
const goLevel = document.getElementById('go-level');
const goSummary = document.getElementById('go-summary');
const goRewards = document.getElementById('go-rewards');
const goContactLog = document.getElementById('go-contact-log');

const controlsModal = document.getElementById('controls-modal');
const controlsCloseBtn = document.getElementById('controls-close');
const settingsModal = document.getElementById('settings-modal');
const settingsCloseBtn = document.getElementById('settings-close');
const settingsSound = document.getElementById('settings-sound');
const settingsVolume = document.getElementById('settings-volume');
const settingsVolumeValue = document.getElementById('settings-volume-value');

const pauseModal = document.getElementById('pause-modal');
const pauseSummary = document.getElementById('pause-summary');
const pauseResumeBtn = document.getElementById('pause-resume');
const pauseFusionBtn = document.getElementById('pause-fusion');
const pauseControlsBtn = document.getElementById('pause-controls');
const pauseSettingsBtn = document.getElementById('pause-settings');
const pauseQuitBtn = document.getElementById('pause-quit');

const fusionModal = document.getElementById('fusion-modal');
const fusionOptions = document.getElementById('fusion-options');
const fusionCloseBtn = document.getElementById('fusion-close');
const passiveModal = document.getElementById('passive-selection-modal');
const passiveOptions = document.getElementById('passive-options');
const passiveCancelBtn = document.getElementById('passive-cancel');

const metaModal = document.getElementById('meta-modal');
const metaCurrencies = document.getElementById('meta-currencies');
const metaList = document.getElementById('meta-list');
const metaCloseBtn = document.getElementById('meta-close');

const controllerStatus = document.getElementById('controller-status');
const pauseRemapBtn = document.getElementById('pause-remap');
const keybindingsModal = document.getElementById('keybindings-modal');
const keybindingsConnection = document.getElementById('keybindings-connection');
const keybindingsStatus = document.getElementById('keybindings-status');
const keybindingsList = document.getElementById('keybindings-list');
const keybindingsResetBtn = document.getElementById('keybindings-reset');
const keybindingsCloseBtn = document.getElementById('keybindings-close');

const touchActions = document.getElementById('touch-actions');
const actionDashBtn = document.getElementById('action-dash');
const actionSpecialBtn = document.getElementById('action-special');
const actionInteractBtn = document.getElementById('action-interact');

const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

// Run-summary state for permanent progression.
let runRecorded = false;
let runRewards = null;
let runCounter = 0;

// ---------------------------------------------------------------------------
// Loop state
// ---------------------------------------------------------------------------

let animationFrameId = null;
let lastTimestamp = 0;
let accumulator = 0;

function stopLoop() {
  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
}

function restartLoop() {
  lastTimestamp = performance.now();
  accumulator = 0;
  stopLoop();
  animationFrameId = requestAnimationFrame(gameLoop);
}

// ---------------------------------------------------------------------------
// Run music (procedural, one generated config per level)
// ---------------------------------------------------------------------------

let musicManager = null;
let musicSeedCounter = 0;

/**
 * Creates a MusicManager for the current run's biome. The biome config is
 * generated randomly (seeded PRNG port) so each level gets its own music.
 * @returns {MusicManager}
 */
function createMusicManager() {
  const biomeId = game.biomeId ?? 'circle-9-treachery';
  const random = new RandomProviderImpl(`music-${biomeId}-${musicSeedCounter++}`);
  return new MusicManager({
    createAudioContext: () => {
      const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
      return AudioContextClass ? new AudioContextClass() : null;
    },
    enabled: settings.soundEnabled,
    volume: settings.volume,
    biomeId,
    random,
  });
}

/** Starts (or restarts) the run music for the current run. */
function startRunMusic() {
  stopRunMusic();
  musicManager = createMusicManager();
}

/** Stops the run music. */
function stopRunMusic() {
  if (musicManager) {
    musicManager.stop();
    musicManager = null;
  }
}

// ---------------------------------------------------------------------------
// Menu selectors and UI visibility
// ---------------------------------------------------------------------------

function setSelectOptions(select, entries) {
  if (!select) return;
  const previous = select.value;
  select.innerHTML = '';
  let firstEnabled = null;
  for (const entry of entries) {
    const option = document.createElement('option');
    option.value = entry.value;
    option.textContent = entry.label;
    option.disabled = Boolean(entry.disabled);
    if (entry.description) option.title = entry.description;
    select.appendChild(option);
    if (!entry.disabled && firstEnabled === null) firstEnabled = entry.value;
  }
  if (entries.some((entry) => entry.value === previous && !entry.disabled)) {
    select.value = previous;
  } else if (firstEnabled !== null) {
    select.value = firstEnabled;
  }
}

function refreshMenuOptions() {
  const meta = metaService.state;
  const unlockedCharacters = new Set(meta.unlockedCharacters);
  setSelectOptions(
    mainCharacterSelect,
    gameCatalogs.characters.map((character) => ({
      value: character.id,
      label: `${character.name} (${character.symbol})${unlockedCharacters.has(character.id) ? '' : ' — locked'}`,
      description: character.description,
      disabled: !unlockedCharacters.has(character.id),
    })),
  );
  const unlockedBiomes = new Set(meta.unlockedBiomes);
  setSelectOptions(
    mainBiomeSelect,
    gameCatalogs.biomes.map((biome) => {
      const unlocked = unlockedBiomes.has(biome.id);
      const unlock = gameCatalogs.unlocks.find(
        (item) => item.type === 'map' && item.unlock?.biomes?.includes(biome.id),
      );
      const costLabel = unlock ? ` — ${unlock.cost.gold} gold` : ' — locked';
      return {
        value: biome.id,
        label: `${biome.circle}. ${biome.name}${unlocked ? '' : costLabel}`,
        description: biome.description,
        disabled: !unlocked,
      };
    }),
  );
  const unlockedDifficulties = new Set(meta.unlockedDifficulties);
  setSelectOptions(
    mainDifficultySelect,
    Object.entries(gameCatalogs.difficulties).map(([id, def]) => ({
      value: id,
      label: `${def.name}${unlockedDifficulties.has(id) ? '' : ' — locked'}`,
      description: def.description,
      disabled: !unlockedDifficulties.has(id),
    })),
  );
}

function updateRunUiVisibility() {
  const activeRun = Boolean(
    game.running && game.player?.isAlive() && !game.gameOver && game.weapons.length > 0,
  );
  hud.hidden = mainMenu.style.display === 'flex' || game.weapons.length === 0;
  pauseButton.style.display = activeRun ? 'block' : 'none';
  if (touchActions) {
    const showTouch = activeRun && isTouchDevice;
    touchActions.style.display = showTouch ? 'flex' : 'none';
  }
}

/**
 * Keeps the screen awake while a run is active and releases it otherwise.
 * Falls back silently when the Screen Wake Lock API is unavailable.
 */
function syncWakeLock() {
  if (game.running) {
    wakeLockManager.request().catch(() => {});
  } else {
    wakeLockManager.release().catch(() => {});
  }
}

/**
 * Updates the visibility and cooldown state of the mobile touch action buttons.
 *
 * A button is enabled only when:
 * - The game is running (`game.running`)
 * - The player is alive (`game.player?.isAlive()`)
 * - For dash: enough time has passed since `dashReadyAt`
 * - For special: enough time has passed since `specialReadyAt` AND energy >= cost
 * - For interact: there exists an interactable target within radius
 *
 * When a button is disabled, its label shows the remaining cooldown as "Xs".
 */
function updateTouchButtons() {
  if (!game || !game.running) return;

  // Dash button
  const dashReady = game.dashReadyAt;
  const dashEnabled = game.time >= dashReady;
  const dashLabel = dashEnabled ? 'Dash' : `${Math.round(dashReady - game.time)}s`;
  document.getElementById('action-dash').disabled = !dashEnabled;
  document.getElementById('action-dash').textContent = dashLabel;

  // Special button
  const specialReady = game.specialReadyAt;
  const specialCooldown = Math.max(0, specialReady - game.time);
  const specialCost = game.runConfig.special.energyCost;
  const specialEnergy = game.energy;
  const specialEnergyEnough = specialEnergy >= specialCost;
  const specialEnabled = game.time >= specialReady && specialEnergyEnough;
  const specialLabel = specialEnabled
    ? 'Special'
    : specialCooldown > 0
      ? `${Math.round(specialCooldown)}s`
      : '';
  document.getElementById('action-special').disabled = !specialEnabled;
  document.getElementById('action-special').textContent = specialLabel;

  // Interact button
  const interactEnabled = game.running && game.player?.isAlive() && game.hasInteractableTarget();
  document.getElementById('action-interact').disabled = !interactEnabled;
  document.getElementById('action-interact').textContent = interactEnabled
    ? 'Interact'
    : 'Interact';
}

// ---------------------------------------------------------------------------
// Main Menu handling
// ---------------------------------------------------------------------------

function closeAllTransientModals() {
  for (const modal of [
    weaponModal,
    passiveModal,
    pauseModal,
    fusionModal,
    controlsModal,
    settingsModal,
    keybindingsModal,
    metaModal,
    goOverModal,
  ]) {
    if (modal) modal.style.display = 'none';
  }
  document.getElementById('level-up-modal')?.remove();
  document.getElementById('enemy-stats-modal')?.remove();
}

/**
 * Update all main-menu UI strings with translations from i18n.
 * Uses fallback (English) if a key is missing.
 */
function applyTranslations() {
  mainPlayBtn.textContent = i18nT('menu.play');
  mainProgressionBtn.textContent = i18nT('menu.progression');
  mainExtrasBtn.textContent = i18nT('menu.extras');
  mainSettingsBtn.textContent = i18nT('menu.settings');
  mainLanguageBtn.textContent = i18nT('menu.language');

  // Submenu back buttons
  if (menuBackRunBtn) menuBackRunBtn.textContent = i18nT('menu.back');
  if (progressionBackBtn) progressionBackBtn.textContent = i18nT('menu.back');
  if (extrasBackBtn) extrasBackBtn.textContent = i18nT('menu.back');
  if (settingsBackBtn) settingsBackBtn.textContent = i18nT('menu.back');
  if (languageBackBtn) languageBackBtn.textContent = i18nT('menu.back');
  if (settingsControlsBtn) settingsControlsBtn.textContent = i18nT('menu.controls');
  if (settingsRemapBtn) settingsRemapBtn.textContent = i18nT('menu.remap');

  // Main menu selectors and helper text
  const labelCharacter = document.getElementById('label-character');
  if (labelCharacter) labelCharacter.textContent = i18nT('menu.character');
  const labelBiome = document.getElementById('label-biome');
  if (labelBiome) labelBiome.textContent = i18nT('menu.biome');
  const labelDifficulty = document.getElementById('label-difficulty');
  if (labelDifficulty) labelDifficulty.textContent = i18nT('menu.difficulty');
}

/** Set the language, load translations for that language, and update all UI text */
async function setLanguage(lang) {
  await i18nSetLang(lang);
  applyTranslations();
}

/** Initialize i18n and apply translations after language is loaded */
(async () => {
  await i18nInit();
  i18nSetLang(localStorage.getItem('symbolstorm-lang') || 'en');
  applyTranslations();
})();

/** Hide all submenu screens. */
function hideAllSubmenus() {
  [runScreen, progressionScreen, extrasScreen, settingsScreen, languageScreen].forEach((screen) => {
    if (screen) screen.style.display = 'none';
  });
}

/** Close the currently visible submenu and return to the main menu. */
function closeCurrentSubmenu() {
  hideAllSubmenus();
  showMainMenu();
}

/** Open the run setup submenu. */
function openRunScreen() {
  hideMainMenu();
  runScreen.style.display = 'flex';
  refreshMenuOptions();
  menuStartRunBtn?.focus({ preventScroll: true });
}

/** Open the Permanent Progression submenu screen. */
function openProgressionScreen() {
  hideMainMenu();
  progressionScreen.style.display = 'flex';
  progressFillProgressionSelects();
  progressionCirclesSelect?.focus({ preventScroll: true });
}

/** Open the extras submenu screen. */
function openExtrasScreen() {
  hideMainMenu();
  extrasScreen.style.display = 'flex';
  extrasStatsBtn?.focus({ preventScroll: true });
}

/** Open the settings submenu screen. */
function openSettingsScreen() {
  hideMainMenu();
  settingsScreen.style.display = 'flex';
  syncSettingsScreenControls();
  settingsBackBtn?.focus({ preventScroll: true });
}

/** Sync the settings submenu controls with current settings state. */
function syncSettingsScreenControls() {
  if (!settingsScreen) return;
  const soundSelect = document.getElementById('menu-settings-sound');
  if (soundSelect) {
    if (soundSelect.options.length === 0) {
      soundSelect.innerHTML = '<option value="on">On</option><option value="off">Off</option>';
    }
    soundSelect.value = settings.soundEnabled ? 'on' : 'off';
  }
  const volumeRange = document.getElementById('menu-settings-volume');
  if (volumeRange) {
    volumeRange.value = String(Math.round(settings.volume * 100));
  }
}

/** Open the language submenu screen. */
function openLanguageScreen() {
  hideMainMenu();
  languageScreen.style.display = 'flex';
  languageBackBtn?.focus({ preventScroll: true });
}

/** Populate progression select lists from available catalog data. */
function progressFillProgressionSelects() {
  if (!progressionCirclesSelect || !progressionCharactersSelect) return;
  progressionCirclesSelect.innerHTML = '';
  progressionCharactersSelect.innerHTML = '';
  const biomes = Object.values(gameCatalogs?.biomes ?? {});
  biomes.forEach((b) => {
    const opt = document.createElement('option');
    opt.value = b.id;
    opt.textContent = b.name ?? b.id;
    progressionCirclesSelect.appendChild(opt);
  });
  const characters = Object.values(gameCatalogs?.characters ?? {});
  characters.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name ?? c.id;
    progressionCharactersSelect.appendChild(opt);
  });
}

function showMainMenu() {
  stopLoop();
  resetInput();
  closeAllTransientModals();
  hideAllSubmenus();
  mainMenu.style.display = 'flex';
  selectorStatus.textContent = '';
  refreshMenuOptions();
  updateRunUiVisibility();
  applyTranslations();
  syncWakeLock();
  mainPlayBtn?.focus({ preventScroll: true });
}

function hideMainMenu() {
  mainMenu.style.display = 'none';
}

const INTRO_DURATION_MS = 5000;

/** Draw the intro and reveal the menu independently of CSS motion settings. */
function startLoadingSequence() {
  const overlay = document.getElementById('loading-overlay');
  const canvas = document.getElementById('loading-canvas');

  setTimeout(() => {
    overlay?.remove();
    showMainMenu();
  }, INTRO_DURATION_MS);

  const ctx = canvas?.getContext('2d');
  if (ctx) drawLoadingGlyphs(ctx);
}

/**
 * Draw a ring of colored ASCII glyphs on the loading canvas.
 */
function drawLoadingGlyphs(ctx) {
  const glyphs = ['@', '#', '%', '&', '*', '+', '$', '~'];
  const colors = ['#4caf50', '#2196f3', '#9c27b0', '#ff9800', '#f44336', '#e8e8e8'];
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const cx = ctx.canvas.width / 2;
  const cy = ctx.canvas.height / 2;
  const radius = 60;
  glyphs.forEach((glyph, i) => {
    const angle = (i / glyphs.length) * Math.PI * 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    ctx.fillStyle = colors[i % colors.length];
    ctx.font = '32px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, x, y);
  });
}

function startNewGame() {
  const meta = metaService.state;
  runRecorded = false;
  runRewards = null;
  runCounter += 1;
  game.startRun({
    seed: `run-${runCounter}-${Math.floor(performance.now())}`,
    character: mainCharacterSelect.value || 'wanderer',
    biome: mainBiomeSelect.value || 'circle-9-treachery',
    difficulty: mainDifficultySelect.value || 'normal',
    unlockedWeapons: meta.unlockedWeapons,
    unlockedFusions: meta.unlockedFusions,
  });
  hideMainMenu();
  hideAllSubmenus();
  startRunMusic();
  showWeaponSelectionModal(game.generateStartingWeaponOptions());
}

function showEnemyStats() {
  const menuVisible = mainMenu.style.display === 'flex' || extrasScreen?.style.display === 'flex';
  if (!menuVisible) return;
  if (document.getElementById('enemy-stats-modal')) return;

  const modal = document.createElement('div');
  modal.id = 'enemy-stats-modal';
  modal.className = 'modal-overlay';
  modal.style.display = 'flex';
  modal.style.zIndex = '1100';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Enemy archetype stats');
  modal.innerHTML = `
    <div class="modal-content" style="max-width: 600px; max-height: 80vh; overflow-y: auto;">
      <h3>Enemy Archetype Stats</h3>
      <p>Stats shown are base values. Final in-game stats are modified by glyph weight.</p>
      <div style="overflow-x: auto;">
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 12px;">
        <thead>
          <tr style="border-bottom: 2px solid var(--accent-green);">
            <th style="padding: 8px; text-align: left;">Archetype</th>
            <th style="padding: 8px; text-align: left;">HP</th>
            <th style="padding: 8px; text-align: left;">Max HP</th>
            <th style="padding: 8px; text-align: left;">Speed</th>
            <th style="padding: 8px; text-align: left;">Damage</th>
          </tr>
        </thead>
        <tbody>
          ${Object.entries(gameCatalogs.enemyStats)
            .map(
              ([key, stats]) => `
            <tr style="border-bottom: 1px solid #333;">
              <td style="padding: 8px;">${key}</td>
              <td style="padding: 8px;">${stats.hp}</td>
              <td style="padding: 8px;">${stats.maxHp}</td>
              <td style="padding: 8px;">${stats.baseSpeed}</td>
              <td style="padding: 8px;">${stats.baseDamage}</td>
            </tr>
          `,
            )
            .join('')}
        </tbody>
      </table>
      </div>
      <p style="font-size: 11px; opacity: 0.7;"><em>Weight modifiers: Speed ÷ (1 + 0.08×Weight), Damage × (1 + 0.15×Weight)</em></p>
      <button id="close-stats" class="modal-close">Close</button>
    </div>
  `;

  document.body.appendChild(modal);

  const closeBtn = modal.querySelector('#close-stats');
  const close = () => {
    modal.remove();
    extrasStatsBtn?.focus();
  };
  closeBtn.addEventListener('click', close);
  closeBtn.focus();
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  });
}

// ---------------------------------------------------------------------------
// Controls, Settings and Permanent Progression screens
// ---------------------------------------------------------------------------

function openControlsModal() {
  controlsModal.style.display = 'flex';
  controlsCloseBtn.focus();
}

function closeControlsModal() {
  controlsModal.style.display = 'none';
  if (mainMenu.style.display === 'flex') settingsControlsBtn?.focus();
  else if (pauseModal.style.display === 'flex') pauseControlsBtn.focus();
}

function syncSettingsControls() {
  settingsSound.checked = settings.soundEnabled;
  settingsVolume.value = String(settings.volume);
  settingsVolumeValue.textContent = `${Math.round(settings.volume * 100)}%`;
}

function openSettingsModal() {
  syncSettingsControls();
  settingsModal.style.display = 'flex';
  settingsCloseBtn.focus();
}

function closeSettingsModal() {
  settingsModal.style.display = 'none';
  if (mainMenu.style.display === 'flex') mainSettingsBtn.focus();
  else if (pauseModal.style.display === 'flex') pauseSettingsBtn.focus();
}

function persistSettings() {
  settingsStorage.save(settings);
  audio.configure({ enabled: settings.soundEnabled, volume: settings.volume });
  if (musicManager) {
    musicManager.setVolume(settings.volume);
  }
}

// ---------------------------------------------------------------------------
// Controller detection and remappable keyboard/gamepad controls
// ---------------------------------------------------------------------------

function renderControllerStatus(gamepads) {
  const statusText = formatControllerStatus(gamepads);
  if (controllerStatus) {
    controllerStatus.textContent = statusText;
    controllerStatus.classList.toggle('connected', gamepads.length > 0);
  }
  if (keybindingsConnection) {
    keybindingsConnection.textContent = statusText;
    keybindingsConnection.classList.toggle('connected', gamepads.length > 0);
  }
}

function persistControlBindings() {
  controlsStorage.save(controlBindings);
}

function updateKeybindingsStatus(message) {
  if (!keybindingsStatus) return;
  keybindingsStatus.textContent =
    message ?? 'Click a keyboard key or controller button to remap it. Esc cancels capture.';
}

function endBindingCapture({ refresh = true } = {}) {
  if (keybindingCaptureTimer !== null) {
    clearInterval(keybindingCaptureTimer);
    keybindingCaptureTimer = null;
  }
  captureBinding = null;
  capturePreviousButtons = new Set();
  if (refresh) renderKeybindings();
}

function cancelBindingCapture() {
  const wasCapturing = captureBinding !== null;
  endBindingCapture();
  if (wasCapturing) {
    updateKeybindingsStatus();
  }
}

function renderKeybindings() {
  if (!keybindingsList) return;
  keybindingsList.innerHTML = '';
  for (const action of CONTROL_ACTIONS) {
    const binding = controlBindings[action.id];
    const row = document.createElement('div');
    row.className = 'keybinding-row';
    row.dataset.action = action.id;

    const info = document.createElement('div');
    info.className = 'keybinding-action';
    const name = document.createElement('span');
    name.className = 'keybinding-action-name';
    name.textContent = action.label;
    const desc = document.createElement('span');
    desc.className = 'keybinding-action-desc';
    desc.textContent = action.description;
    info.appendChild(name);
    info.appendChild(desc);
    row.appendChild(info);

    for (const kind of ['keyboard', 'gamepad']) {
      const wrap = document.createElement('div');
      const kindLabel = document.createElement('span');
      kindLabel.className = 'keybinding-kind-label';
      kindLabel.textContent = kind === 'keyboard' ? 'Keyboard' : 'Controller';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `keybinding-btn binding-${kind}`;
      btn.dataset.action = action.id;
      btn.dataset.kind = kind;
      const isCapturing = captureBinding?.actionId === action.id && captureBinding?.kind === kind;
      if (isCapturing) btn.classList.add('capturing');
      const currentLabel =
        kind === 'keyboard'
          ? formatKeyboardCode(binding.key)
          : formatGamepadButton(binding.gamepadButton);
      btn.textContent = isCapturing
        ? kind === 'keyboard'
          ? 'Press a key...'
          : 'Press a button...'
        : currentLabel;
      btn.setAttribute(
        'aria-label',
        `${action.label} ${kind === 'keyboard' ? 'keyboard key' : 'controller button'}: ${currentLabel}`,
      );
      btn.addEventListener('click', () => startBindingCapture(action.id, kind));

      wrap.appendChild(kindLabel);
      wrap.appendChild(btn);
      row.appendChild(wrap);
    }
    keybindingsList.appendChild(row);
  }
}

function applyKeyboardCapture(code) {
  if (!captureBinding) return;
  const { actionId } = captureBinding;
  controlBindings = assignKeyBinding(controlBindings, actionId, code);
  persistControlBindings();
  endBindingCapture();
  updateKeybindingsStatus(
    `Bound ${CONTROL_ACTIONS.find((action) => action.id === actionId)?.label ?? actionId} to ${formatKeyboardCode(code)}.`,
  );
  const btn = keybindingsList?.querySelector(`.binding-keyboard[data-action="${actionId}"]`);
  btn?.focus();
}

function applyGamepadCapture(buttonIndex) {
  if (!captureBinding) return;
  const { actionId } = captureBinding;
  controlBindings = assignGamepadBinding(controlBindings, actionId, buttonIndex);
  persistControlBindings();
  endBindingCapture();
  updateKeybindingsStatus(
    `Bound ${CONTROL_ACTIONS.find((action) => action.id === actionId)?.label ?? actionId} to ${formatGamepadButton(buttonIndex)}.`,
  );
  const btn = keybindingsList?.querySelector(`.binding-gamepad[data-action="${actionId}"]`);
  btn?.focus();
}

function startBindingCapture(actionId, kind) {
  endBindingCapture({ refresh: false });
  captureBinding = { actionId, kind };
  renderKeybindings();
  const actionLabel = CONTROL_ACTIONS.find((action) => action.id === actionId)?.label ?? actionId;
  updateKeybindingsStatus(
    kind === 'keyboard'
      ? `Press a keyboard key for ${actionLabel}.`
      : `Press a controller button for ${actionLabel}.`,
  );
  if (kind === 'gamepad') {
    const connected = gamepadInput.refreshStatus();
    capturePreviousButtons = findPressedGamepadButtons(connected);
    keybindingCaptureTimer = setInterval(() => {
      if (!captureBinding || captureBinding.kind !== 'gamepad') return;
      const gamepads = gamepadInput.refreshStatus();
      const pressed = findPressedGamepadButtons(gamepads);
      let nextButton = null;
      for (const index of pressed) {
        if (!capturePreviousButtons.has(index)) {
          nextButton = index;
          break;
        }
      }
      capturePreviousButtons = pressed;
      if (nextButton !== null) applyGamepadCapture(nextButton);
    }, 50);
  }
}

function openKeybindingsModal() {
  gamepadInput.refreshStatus();
  renderKeybindings();
  updateKeybindingsStatus();
  keybindingsModal.style.display = 'flex';
  keybindingsCloseBtn.focus();
}

function closeKeybindingsModal() {
  cancelBindingCapture();
  keybindingsModal.style.display = 'none';
  if (mainMenu.style.display === 'flex') settingsRemapBtn?.focus();
  else if (pauseModal.style.display === 'flex') pauseRemapBtn.focus();
}

const gamepadInput = new GamepadInput({
  onStatusChange: renderControllerStatus,
});

gamepadInput.start();

function formatCost(cost) {
  return Object.entries(cost)
    .map(([currency, amount]) => `${amount} ${currency}`)
    .join(', ');
}

function getBiomeName(id) {
  return gameCatalogs.biomes.find((biome) => biome.id === id)?.name ?? 'Treachery (Cocytus)';
}

function renderMetaModal() {
  const meta = metaService.state;
  metaCurrencies.innerHTML = `
    <span class="meta-currency">Gold: <strong>${meta.gold ?? 0}</strong></span>
    <span class="meta-currency">Glyph Fragments: <strong>${meta.fragments}</strong></span>
    <span class="meta-currency">Data Cores: <strong>${meta.cores}</strong></span>
    <span class="meta-currency">Corrupted Essence: <strong>${meta.essence}</strong></span>
    <span class="meta-currency">Runs: <strong>${meta.runs ?? 0}</strong> | Wins: <strong>${meta.wins ?? 0}</strong></span>
  `;
  metaList.innerHTML = '';
  for (const item of gameCatalogs.unlocks) {
    const unlocked = meta.unlocks.includes(item.id);
    const affordable = Object.entries(item.cost).every(
      ([currency, amount]) => (meta[currency] ?? 0) >= amount,
    );
    const row = document.createElement('div');
    row.className = 'meta-item';
    row.dataset.unlockId = item.id;

    const info = document.createElement('div');
    info.className = 'meta-item-info';
    const name = document.createElement('div');
    name.className = 'meta-item-name';
    name.textContent = `${item.name} [${item.type}]`;
    const cost = document.createElement('div');
    cost.className = 'meta-item-cost';
    cost.textContent = unlocked ? 'Unlocked' : `Cost: ${formatCost(item.cost)}`;
    info.appendChild(name);
    info.appendChild(cost);

    const buyBtn = document.createElement('button');
    buyBtn.type = 'button';
    buyBtn.className = 'meta-buy';
    buyBtn.disabled = unlocked || !affordable;
    buyBtn.textContent = unlocked ? 'Unlocked' : affordable ? 'Unlock' : 'Not enough';
    buyBtn.addEventListener('click', () => {
      const result = metaService.purchase(item.id);
      if (!result.ok) {
        buyBtn.textContent = result.reason ?? 'Unavailable';
        return;
      }
      audio.play('levelup');
      refreshMenuOptions();
      renderMetaModal();
    });

    row.appendChild(info);
    row.appendChild(buyBtn);
    metaList.appendChild(row);
  }
}

function openMetaModal() {
  renderMetaModal();
  metaModal.style.display = 'flex';
  metaCloseBtn.focus();
}

function closeMetaModal() {
  metaModal.style.display = 'none';
  refreshMenuOptions();
  if (mainMenu.style.display === 'flex') mainProgressionBtn?.focus();
}

// ---------------------------------------------------------------------------
// Weapon selection modal (Presentation layer)
// ---------------------------------------------------------------------------

function showWeaponSelectionModal(
  options,
  selectFn = game.selectStartingWeapon.bind(game),
  cancelSelects = true,
) {
  resetInput();
  weaponModal.style.display = 'flex';
  const title = weaponModal.querySelector('h2');
  if (title) {
    title.textContent = cancelSelects ? 'Choose your starting weapon' : 'Choose a bonus weapon';
  }
  optionsContainer.innerHTML = '';

  for (const opt of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'weapon-option';
    btn.setAttribute('aria-label', `Select ${opt.displayName}`);

    const symbol = document.createElement('span');
    symbol.className = 'weapon-option-symbol';
    symbol.textContent = opt.displaySymbol;

    const info = document.createElement('div');
    info.className = 'weapon-option-info';

    const name = document.createElement('div');
    name.className = 'weapon-option-name';
    name.textContent = opt.displayName;

    const desc = document.createElement('div');
    desc.className = 'weapon-option-desc';
    desc.textContent = opt.description;

    const stats = document.createElement('div');
    stats.className = 'weapon-option-stats';
    stats.innerHTML = `
      <div class="weapon-option-stat"><span class="weapon-option-stat-label">Dmg</span><span class="weapon-option-stat-value">${opt.baseDamage}</span></div>
      <div class="weapon-option-stat"><span class="weapon-option-stat-label">CD</span><span class="weapon-option-stat-value">${opt.cooldown}s</span></div>
    `;

    info.appendChild(name);
    info.appendChild(desc);
    info.appendChild(stats);

    btn.appendChild(symbol);
    btn.appendChild(info);

    btn.addEventListener('click', () => {
      weaponModal.style.display = 'none';
      const wasRunning = Boolean(game.running);
      selectFn(opt);
      audio.play('select');
      updateRunUiVisibility();
      if (!wasRunning && game.running) startRunMusic();
      restartLoop();
    });

    optionsContainer.appendChild(btn);
  }

  // Focus the first weapon option so gamepad A can confirm it.
  if (options.length > 0) {
    optionsContainer.querySelector('button')?.focus();
  }

  cancelBtn.onclick = () => {
    weaponModal.style.display = 'none';
    if (cancelSelects) {
      const wasRunning = Boolean(game.running);
      selectFn(options[0]);
      audio.play('select');
      updateRunUiVisibility();
      if (!wasRunning && game.running) startRunMusic();
    } else if (game.pendingBonusWeaponSelection) {
      game.pendingBonusWeaponSelection = false;
    }
    restartLoop();
  };
}

// ---------------------------------------------------------------------------
// Passive ability selection modal
// ---------------------------------------------------------------------------

function showPassiveSelectionModal(options) {
  if (!options.length) {
    game.skipPassiveSelection();
    return;
  }
  resetInput();
  passiveOptions.innerHTML = '';
  const title = passiveModal.querySelector('h2');
  if (title)
    title.textContent = `Choose a passive ability (${game.passives.length}/${gameCatalogs.maxPassives})`;
  for (const opt of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'weapon-option passive-option';
    btn.dataset.passiveId = opt.id;
    btn.setAttribute('aria-label', `Select passive ${opt.name}`);

    const symbol = document.createElement('span');
    symbol.className = 'weapon-option-symbol';
    symbol.textContent = opt.symbol;

    const info = document.createElement('div');
    info.className = 'weapon-option-info';
    const name = document.createElement('div');
    name.className = 'weapon-option-name';
    name.textContent = opt.name;
    const desc = document.createElement('div');
    desc.className = 'weapon-option-desc';
    desc.textContent = opt.description;
    info.appendChild(name);
    info.appendChild(desc);

    btn.appendChild(symbol);
    btn.appendChild(info);
    btn.addEventListener('click', () => {
      const result = game.selectPassive(opt.id);
      if (!result.ok) return;
      passiveModal.style.display = 'none';
      audio.play('levelup');
      restartLoop();
    });
    passiveOptions.appendChild(btn);
  }
  passiveCancelBtn.onclick = () => {
    passiveModal.style.display = 'none';
    game.skipPassiveSelection();
    restartLoop();
  };
  passiveModal.style.display = 'flex';
  passiveOptions.querySelector('button')?.focus();
}

// ---------------------------------------------------------------------------
// Pause / Fusion modals
// ---------------------------------------------------------------------------

function openPauseModal() {
  if (game.gameOver || !game.player?.isAlive() || game.weapons.length === 0) return;
  const wasRunning = game.running;
  if (wasRunning) game.pause();
  // Silence the background music immediately when the run is paused.
  if (wasRunning) stopRunMusic();
  resetInput();
  if (pauseSummary) {
    const character = game.characterName ?? 'Wanderer';
    const biome = getBiomeName(game.world?.biome);
    const difficulty = game.difficultyConfig?.name ?? 'Normal';
    pauseSummary.textContent = `Level ${game.progression.level} | Character: ${character} | World: ${biome} | Difficulty: ${difficulty} | Time: ${formatTime(game.time)}`;
  }
  pauseModal.style.display = 'flex';
  updateRunUiVisibility();
  pauseResumeBtn.focus();
}

function resumeGame() {
  game.resume();
  // Restart music if the run is running and the music was stopped during pause.
  if (game.running && !musicManager) {
    startRunMusic();
  }
  pauseModal.style.display = 'none';
  fusionModal.style.display = 'none';
  updateRunUiVisibility();
  if (animationFrameId === null) restartLoop();
}

function fuseWeapon(fusionKey) {
  const result = game.fuseAvailableWeapons(fusionKey);
  if (result.ok) {
    audio.play('levelup');
    renderFusionOptions();
  }
  return result;
}

function renderFusionOptions() {
  if (!fusionOptions) return;
  const fusions = game.getAvailableFusions();
  fusionOptions.innerHTML = '';
  if (fusions.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'fusion-empty';
    empty.textContent =
      'No fusions available. Own matching component weapons (e.g., Particle + Particle2) to fuse.';
    fusionOptions.appendChild(empty);
    return;
  }
  for (const fusion of fusions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'weapon-option fusion-option';
    btn.dataset.fusionKey = fusion.key;
    const symbol = document.createElement('span');
    symbol.className = 'weapon-option-symbol';
    const resultDef = findWeaponDefinition(fusion.result);
    symbol.textContent = resultDef?.symbol ?? '&';
    const info = document.createElement('div');
    info.className = 'weapon-option-info';
    const name = document.createElement('div');
    name.className = 'weapon-option-name';
    name.textContent = `${fusion.components
      .map((id) => findWeaponDefinition(id)?.name ?? id)
      .join(' + ')} → ${fusion.resultName}`;
    const desc = document.createElement('div');
    desc.className = 'weapon-option-desc';
    desc.textContent = `Fuse ${fusion.key}`;
    info.appendChild(name);
    info.appendChild(desc);
    btn.appendChild(symbol);
    btn.appendChild(info);
    btn.addEventListener('click', () => {
      const result = fuseWeapon(fusion.key);
      if (!result.ok) {
        const message = document.createElement('p');
        message.className = 'fusion-error';
        message.textContent = result.reason ?? 'Fusion unavailable';
        fusionOptions.appendChild(message);
      }
    });
    fusionOptions.appendChild(btn);
  }
}

function openFusionModal() {
  renderFusionOptions();
  fusionModal.style.display = 'flex';
  fusionCloseBtn.focus();
}

function closeFusionModal() {
  fusionModal.style.display = 'none';
  if (pauseModal.style.display === 'flex') pauseFusionBtn.focus();
}

function quitToMainMenu() {
  stopLoop();
  stopRunMusic();
  game.pause();
  showMainMenu();
}

// ---------------------------------------------------------------------------
// Level Up modal (Presentation layer)
// ---------------------------------------------------------------------------

function showLevelUpModal(offers) {
  if (!offers.length || document.getElementById('level-up-modal')) return;
  resetInput();
  const modal = document.createElement('div');
  modal.id = 'level-up-modal';
  modal.className = 'modal-overlay';
  modal.style.display = 'flex';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Level up');
  modal.innerHTML = `
    <div class="modal-content">
      <h2>LEVEL UP!</h2>
      <p>Choose an upgrade:</p>
      <div id="level-up-options" class="weapon-options"></div>
    </div>
  `;

  const container = modal.querySelector('#level-up-options');
  for (const offer of offers) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'weapon-option';
    const effect = offer.effect;
    const amount = effect.type === 'percent' ? `${Math.round(effect.value * 100)}%` : effect.value;
    const stacks = game.progression.upgrades.get(offer.id) ?? 0;
    const summary = `${offer.name} — ${offer.description ? `${offer.description} ` : ''}Effect: ${effect.stat} ${effect.value > 0 ? '+' : ''}${amount} | Stacks: ${stacks}/${offer.maxStacks}`;
    btn.textContent = summary;
    btn.addEventListener('click', () => {
      const result = game.selectLevelUpUpgrade(offer.id);
      if (!result.applied) {
        console.error('Cannot apply upgrade:', result.reason);
        return;
      }
      audio.play('levelup');
      modal.remove();
      const remaining = game.getLevelUpOffers();
      if (remaining.length) {
        showLevelUpModal(remaining);
      } else {
        restartLoop();
      }
    });
    container.appendChild(btn);
  }
  document.body.appendChild(modal);
  container.querySelector('button')?.focus();
}

// ---------------------------------------------------------------------------
// Game Over / Results modal (Presentation layer)
// ---------------------------------------------------------------------------

function recordRunIfNeeded() {
  if (runRecorded) return;
  runRecorded = true;
  const { rewards } = metaService.recordRun({
    kills: game.kills,
    level: game.progression.level,
    time: game.time,
    victory: Boolean(game.victory),
    resources: { ...game.resources },
    gold: game.resources.gold ?? 0,
  });
  runRewards = rewards;
  refreshMenuOptions();
  if (metaModal.style.display === 'flex') renderMetaModal();
}

function showGameOverModal() {
  stopLoop();
  stopRunMusic();
  resetInput();
  recordRunIfNeeded();
  const victory = Boolean(game.victory);
  const kills = game.kills;
  const level = game.progression.level || 1;
  if (goTitle) goTitle.textContent = victory ? 'Victory!' : 'Game Over';
  goKills.textContent = kills;
  goLevel.textContent = `Level ${level}`;
  if (goSummary) {
    const character = game.characterName ?? 'Wanderer';
    const biome = getBiomeName(game.world ? game.world.biome : undefined);
    const difficulty = game.difficultyConfig?.name ?? 'Normal';
    goSummary.textContent = `Character: ${character} | World: ${biome} | Difficulty: ${difficulty} | Time: ${formatTime(game.time)} | Phase: ${game.phase?.name ?? 'Survival'}`;
  }
  if (goRewards) {
    const rewards = runRewards ?? { fragments: 0, cores: 0, essence: 0, gold: 0 };
    goRewards.textContent = `Rewards: +${rewards.fragments} Glyph Fragments, +${rewards.cores} Data Cores, +${rewards.essence} Corrupted Essence, +${rewards.gold} Gold (saved to Permanent Progression)`;
  }
  if (goContactLog) {
    // Show the last 5 enemies that damaged the player:
    // total damage, hit count, and spawn time.
    const last5 = game.contactAttacks.slice(-5);
    const byEnemy = new Map();
    for (const attack of last5) {
      const entry = byEnemy.get(attack.enemyId) ?? {
        enemyId: attack.enemyId,
        totalDamage: 0,
        hits: 0,
      };
      entry.totalDamage += attack.damage;
      entry.hits += 1;
      byEnemy.set(attack.enemyId, entry);
    }
    goContactLog.innerHTML = Array.from(byEnemy.values())
      .map(
        (entry) =>
          `<div>${entry.enemyId}: ${entry.hits} hits, ${entry.totalDamage} dmg, appeared at t=${(game.enemySpawnTimes.get(entry.enemyId) ?? 0).toFixed(2)}s, ${(game.enemySpawnDistances.get(entry.enemyId) ?? 0).toFixed(1)} tiles away</div>`,
      )
      .join('');
  }
  goOverModal.style.display = 'flex';
  updateRunUiVisibility();
  syncWakeLock();
  audio.play(victory ? 'victory' : 'gameover');
  goRestartBtn.focus();
}

function restartGame() {
  goOverModal.style.display = 'none';
  runRecorded = false;
  runRewards = null;
  runCounter += 1;
  const meta = metaService.state;
  game.startRun({
    seed: `run-${runCounter}-${Math.floor(performance.now())}`,
    character: mainCharacterSelect.value || 'wanderer',
    biome: mainBiomeSelect.value || 'circle-9-treachery',
    difficulty: mainDifficultySelect.value || 'normal',
    unlockedWeapons: meta.unlockedWeapons,
    unlockedFusions: meta.unlockedFusions,
  });
  hideMainMenu();
  stopRunMusic();
  updateRunUiVisibility();
  showWeaponSelectionModal(game.generateStartingWeaponOptions());
}

function returnToMainMenuFromResults() {
  goOverModal.style.display = 'none';
  showMainMenu();
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const minutes = Math.floor(total / 60)
    .toString()
    .padStart(2, '0');
  const secs = (total % 60).toString().padStart(2, '0');
  return `${minutes}:${secs}`;
}

function makeAsciiBar(ratio, width = 10) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const filled = Math.round(clamped * width);
  const empty = width - filled;
  const filledChars = '#'.repeat(filled);
  const emptyChars = '-'.repeat(empty);
  return `[${filledChars}${emptyChars}]`;
}

function setAsciiBar(element, ratio) {
  if (!element) return;
  element.textContent = makeAsciiBar(ratio);
}

function updateHud(snapshot, fps) {
  const derived = snapshot.player?.derivedStats;
  const upgrades = Array.from(game.progression.upgrades.keys());
  const weapons = snapshot.weapons ?? [];
  const currentCooldown = weapons.length > 0 ? weapons[0].cooldown : 0;
  const weaponSummary =
    weapons.length > 0
      ? weapons
          .map(
            (weapon) =>
              `${weapon.name} (Dmg ${weapon.damage}, CD ${weapon.cooldown.toFixed(2)}s, ready ${weapon.remainingCooldown.toFixed(2)}s)`,
          )
          .join(', ')
      : 'none';
  const passives = snapshot.passives ?? [];
  const passiveSummary = passives.length > 0 ? passives.map((p) => p.name).join(', ') : 'none';
  const resources = snapshot.resources ?? {};
  const xpRatio = game.progression.xp / Math.max(1, getNextLevelXp(game.progression.level));
  const energyRatio = snapshot.maxEnergy ? snapshot.energy / snapshot.maxEnergy : 0;
  const text = `Symbolstorm — Level ${game.progression.level.toString().padStart(2, '0')}  |  HP: ${Math.round(snapshot.player?.hp || 0)}  |  XP: ${Math.round(game.progression.xp)}/${getNextLevelXp(game.progression.level)}  |  Kills: ${snapshot.kills}  |  Time: ${formatTime(snapshot.time)}  |  Phase: ${snapshot.phase?.name ?? 'Survival'}  |  Character: ${snapshot.character?.name ?? 'Wanderer'}  |  World: ${snapshot.biome?.name ?? 'Treachery (Cocytus)'}  |  Difficulty: ${snapshot.difficulty?.name ?? 'Normal'}  |  Weight: ${snapshot.player?.weight ?? 0}  |  Energy: ${Math.round(snapshot.energy ?? 0)}/${snapshot.maxEnergy ?? 0}  |  Weapon: ${snapshot.player?.weaponName || 'none'}  |  FPS: ${fps}  |  Dmg: ${derived?.damage ?? 0}  |  CD: ${currentCooldown.toFixed(2)}s  |  Speed: ${derived?.speed ?? 0}  |  Weapons: ${weaponSummary}  |  Passives: ${passiveSummary}  |  Upgrades: ${upgrades.length > 0 ? upgrades.join(', ') : 'none'}  |  Resources: Gold ${resources.gold ?? 0}, Fragments ${resources.fragments ?? 0}, Cores ${resources.cores ?? 0}, Essence ${resources.essence ?? 0}`;

  if (hudText) hudText.textContent = text;
  else hud.textContent = text;

  const hp = snapshot.player?.hp ?? 0;
  const maxHp = snapshot.player?.maxHp ?? 0;
  setAsciiBar(hudHpBar, maxHp > 0 ? hp / maxHp : 0);
  setAsciiBar(hudXpBar, xpRatio);
  setAsciiBar(hudEnergyBar, energyRatio);
}

// ---------------------------------------------------------------------------
// Main loop with fixed timestep
// ---------------------------------------------------------------------------

function gameLoop(timestamp) {
  animationFrameId = null;
  const fps = lastTimestamp > 0 ? Math.round(1000 / (timestamp - lastTimestamp)) : 0;
  const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.25);
  lastTimestamp = timestamp;
  accumulator = game.running ? accumulator + dt : 0;

  try {
    while (game.running && accumulator >= FIXED_TIMESTEP_SECONDS) {
      game.update(FIXED_TIMESTEP_SECONDS);
      accumulator -= FIXED_TIMESTEP_SECONDS;
    }
  } catch (error) {
    console.error('Game update error:', error);
    game.pause();
    openPauseModal();
    return;
  }

  // Render snapshot
  const snapshot = game.snapshot();
  try {
    renderer.render(snapshot, canvas.width / renderer.scale, canvas.height / renderer.scale);
  } catch (error) {
    console.error('Render error:', error);
  }

  updateHud(snapshot, fps);
  if (musicManager) {
    musicManager.update({
      elapsedSeconds: snapshot.time,
      runDurationSeconds: snapshot.runDurationSeconds,
      aliveEnemies: snapshot.enemies.length,
      maxEnemies: 200,
    });
  }
  updateRunUiVisibility();
  syncWakeLock();
  updateTouchButtons();

  // Game Over / Victory check (after rendering so we see the final frame)
  if (snapshot.gameOver) {
    showGameOverModal();
    return;
  }

  const offers = game.getLevelUpOffers();
  if (offers.length) {
    showLevelUpModal(offers);
    return;
  }

  if (game.pendingBonusWeaponSelection) {
    showWeaponSelectionModal(
      game.getBonusWeaponOptions(),
      game.selectBonusWeapon.bind(game),
      false,
    );
    return;
  }

  if (game.pendingPassiveSelection) {
    const passiveChoices = game.getPassiveOptions();
    if (passiveChoices.length > 0) {
      showPassiveSelectionModal(passiveChoices);
      return;
    }
    game.skipPassiveSelection();
  }

  animationFrameId = requestAnimationFrame(gameLoop);
}

// ---------------------------------------------------------------------------
// Input handling
// ---------------------------------------------------------------------------

const heldKeys = new Set();
const touchGesture = new TouchGesture();
let gamepadMovement = { x: 0, y: 0 };

// Controller detection and remappable keyboard/gamepad controls state.
let captureBinding = null;
let keybindingCaptureTimer = null;
let capturePreviousButtons = new Set();

function resetInput() {
  heldKeys.clear();
  touchGesture.cancel();
  gamepadMovement = { x: 0, y: 0 };
  game.input = { x: 0, y: 0 };
}

window.addEventListener('blur', resetInput);

function updateInputFromKeys() {
  if (touchGesture.activeIdentifier !== null) return;
  let x = gamepadMovement.x;
  let y = gamepadMovement.y;
  for (const code of heldKeys) {
    const action = getActionForKeyCode(controlBindings, code);
    if (action === 'moveLeft') x -= 1;
    if (action === 'moveRight') x += 1;
    if (action === 'moveUp') y -= 1;
    if (action === 'moveDown') y += 1;
  }
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  game.input = { x, y };
}

function isGameInputBlocked() {
  return (
    mainMenu.style.display === 'flex' ||
    runScreen?.style.display === 'flex' ||
    progressionScreen?.style.display === 'flex' ||
    extrasScreen?.style.display === 'flex' ||
    settingsScreen?.style.display === 'flex' ||
    languageScreen?.style.display === 'flex' ||
    weaponModal.style.display === 'flex' ||
    goOverModal.style.display === 'flex' ||
    pauseModal.style.display === 'flex' ||
    controlsModal.style.display === 'flex' ||
    settingsModal.style.display === 'flex' ||
    keybindingsModal.style.display === 'flex' ||
    fusionModal.style.display === 'flex' ||
    passiveModal.style.display === 'flex' ||
    metaModal.style.display === 'flex' ||
    Boolean(document.getElementById('level-up-modal')) ||
    Boolean(document.getElementById('enemy-stats-modal'))
  );
}

document.addEventListener('keydown', (e) => {
  // Binding capture intercepts all keyboard input until completed or cancelled.
  if (captureBinding) {
    if (captureBinding.kind === 'keyboard') {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      const code = getEventCode(e);
      if (code === 'Escape' && captureBinding.actionId !== 'pause') {
        cancelBindingCapture();
        return;
      }
      applyKeyboardCapture(code);
      return;
    }
    if (captureBinding.kind === 'gamepad') {
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        cancelBindingCapture();
      }
      return;
    }
  }

  // Game Over / Results modal takes priority.
  if (goOverModal.style.display === 'flex') {
    if (e.key === 'Enter') {
      e.preventDefault();
      restartGame();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      returnToMainMenuFromResults();
    }
    return;
  }

  // Escape closes the top-most modal or toggles pause.
  if (e.key === 'Escape') {
    if (keybindingsModal.style.display === 'flex') {
      e.preventDefault();
      closeKeybindingsModal();
      return;
    }
    if (controlsModal.style.display === 'flex') {
      e.preventDefault();
      closeControlsModal();
      return;
    }
    if (settingsModal.style.display === 'flex') {
      e.preventDefault();
      closeSettingsModal();
      return;
    }
    if (metaModal.style.display === 'flex') {
      e.preventDefault();
      closeMetaModal();
      return;
    }
    if (fusionModal.style.display === 'flex') {
      e.preventDefault();
      closeFusionModal();
      return;
    }
    if (pauseModal.style.display === 'flex') {
      e.preventDefault();
      resumeGame();
      return;
    }
  }

  const action = getActionForKeyCode(controlBindings, getEventCode(e));
  if (action === 'pause') {
    if (pauseModal.style.display === 'flex') {
      e.preventDefault();
      if (!e.repeat) resumeGame();
      return;
    }
    if (!isGameInputBlocked() && game.player?.isAlive() && game.weapons.length > 0) {
      e.preventDefault();
      if (!e.repeat) {
        openPauseModal();
        resetInput();
      }
      return;
    }
  }

  // Native button keyboard activation handles menus; do not move behind a modal.
  if (isGameInputBlocked()) return;
  if (!game.player || !game.player.isAlive()) return;
  if (!game.running) return;

  if (action === 'dash') {
    e.preventDefault();
    if (!e.repeat && game.dash()) audio.play('dash');
    return;
  }
  if (action === 'special') {
    e.preventDefault();
    if (!e.repeat && game.useSpecialAbility()) audio.play('special');
    return;
  }
  if (action === 'interact') {
    e.preventDefault();
    if (!e.repeat && game.interact()) audio.play('pickup');
    return;
  }
  if (action === 'fusion') {
    e.preventDefault();
    if (!e.repeat) {
      if (game.running) openPauseModal();
      openFusionModal();
    }
    return;
  }
  if (
    action === 'moveUp' ||
    action === 'moveDown' ||
    action === 'moveLeft' ||
    action === 'moveRight'
  ) {
    e.preventDefault();
    heldKeys.add(getEventCode(e));
    updateInputFromKeys();
  }
});

function getEventCode(e) {
  if (e.code) return e.code;
  if (e.key === ' ') return 'Space';
  if (typeof e.key === 'string' && e.key.length === 1) {
    return `Key${e.key.toUpperCase()}`;
  }
  return e.key;
}

document.addEventListener('keyup', (e) => {
  if (heldKeys.delete(getEventCode(e))) {
    updateInputFromKeys();
  }
});

function getVisibleGamepadOverlay() {
  if (runSelectorDialog.open) return runSelectorDialog;
  const candidates = [
    document.getElementById('level-up-modal'),
    document.getElementById('enemy-stats-modal'),
    goOverModal,
    fusionModal,
    keybindingsModal,
    controlsModal,
    settingsModal,
    metaModal,
    pauseModal,
    weaponModal,
    passiveModal,
    runScreen,
    progressionScreen,
    extrasScreen,
    settingsScreen,
    languageScreen,
    mainMenu,
  ];
  return candidates.find((element) => element && element.style.display === 'flex') ?? null;
}

function getOverlayFocusables(overlay) {
  return Array.from(
    overlay.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)'),
  );
}

function cycleSelectValue(select, direction) {
  const enabled = Array.from(select.options).filter((option) => !option.disabled);
  selectorStatus.textContent =
    enabled.length < 2
      ? 'No other option unlocked here. Unlock more in Permanent Progression.'
      : '';
  if (enabled.length < 2) return;
  const currentIndex = enabled.findIndex((option) => option.value === select.value);
  const startIndex = currentIndex < 0 ? (direction > 0 ? -1 : 0) : currentIndex;
  const nextOption = enabled[(startIndex + direction + enabled.length) % enabled.length];
  if (select.value !== nextOption.value) {
    select.value = nextOption.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

function adjustRangeValue(range, direction) {
  const min = Number.isFinite(Number(range.min)) ? Number(range.min) : 0;
  const max = Number.isFinite(Number(range.max)) ? Number(range.max) : 1;
  const step = Number(range.step) > 0 ? Number(range.step) : 0.05;
  const current = Number(range.value);
  const decimals = String(step).split('.')[1]?.length ?? 0;
  const next = Number(Math.min(max, Math.max(min, current + direction * step)).toFixed(decimals));
  if (next !== current) {
    range.value = String(next);
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return true;
}

const MENU_DPAD_DIRECTIONS = ['up', 'down', 'left', 'right'];

function handleGamepadUiNavigation(state) {
  if (captureBinding) return false;
  const { justPressedButtons, justPressedStickDirection } = state;
  if (justPressedButtons.length === 0 && !justPressedStickDirection) return false;
  const overlay = getVisibleGamepadOverlay();
  if (!overlay) return false;
  const focusables = getOverlayFocusables(overlay);
  if (focusables.length === 0) return false;

  const moveFocus = (direction) => {
    const currentIndex = focusables.indexOf(document.activeElement);
    if (currentIndex < 0) {
      focusables[direction > 0 ? 0 : focusables.length - 1].focus();
      return;
    }
    const nextIndex = (currentIndex + direction + focusables.length) % focusables.length;
    focusables[nextIndex].focus();
  };

  const navigate = (direction) => {
    const active = document.activeElement;
    const step = direction === 'right' || direction === 'down' ? 1 : -1;
    if (direction === 'up' || direction === 'down' || !focusables.includes(active)) {
      moveFocus(step);
    } else if (active.tagName === 'SELECT') {
      cycleSelectValue(active, step);
    } else if (active.matches('input[type="range"]')) {
      adjustRangeValue(active, step);
    } else {
      moveFocus(step);
    }
  };

  for (const button of justPressedButtons) {
    const direction = MENU_DPAD_DIRECTIONS[button - 12];
    if (direction) {
      navigate(direction);
      return true;
    }
    if (button === 0) {
      const active = document.activeElement;
      if (focusables.includes(active)) {
        if (active.tagName === 'SELECT') {
          openRunSelectorDialog(runSelectorDialog, active);
        } else {
          active.click();
        }
      } else {
        moveFocus(1);
      }
      return true;
    }
    if (button === 1) {
      if (runSelectorDialog.open) {
        runSelectorDialog.close();
        return true;
      }
      document.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          code: 'Escape',
          bubbles: true,
          cancelable: true,
        }),
      );
      return true;
    }
  }
  if (justPressedStickDirection) {
    navigate(justPressedStickDirection);
    return true;
  }
  return false;
}

function handleGamepadAction(action) {
  if (action === 'pause') {
    if (pauseModal.style.display === 'flex') {
      resumeGame();
      return;
    }
    if (
      !isGameInputBlocked() &&
      game.player?.isAlive() &&
      game.weapons.length > 0 &&
      !game.gameOver
    ) {
      openPauseModal();
    }
    return;
  }
  if (isGameInputBlocked()) return;
  if (!game.player || !game.player.isAlive() || !game.running) return;
  if (action === 'dash') {
    if (game.dash()) audio.play('dash');
  } else if (action === 'special') {
    if (game.useSpecialAbility()) audio.play('special');
  } else if (action === 'interact') {
    if (game.interact()) audio.play('pickup');
  } else if (action === 'fusion') {
    openPauseModal();
    openFusionModal();
  }
}

function processGamepadInput() {
  const state = gamepadInput.poll(controlBindings);
  const nextMovement = isGameInputBlocked() ? { x: 0, y: 0 } : state.movement;
  if (nextMovement.x !== gamepadMovement.x || nextMovement.y !== gamepadMovement.y) {
    gamepadMovement = nextMovement;
    updateInputFromKeys();
  }
  if (captureBinding) return;
  if (handleGamepadUiNavigation(state)) return;
  for (const action of state.justPressedActions) {
    handleGamepadAction(action);
  }
}

function gamepadLoop() {
  processGamepadInput();
  requestAnimationFrame(gamepadLoop);
}

// Touch drag movement; the first finger controls movement.
canvas.addEventListener(
  'touchstart',
  (e) => {
    if (!game.running || !game.player?.isAlive()) return;
    for (const touch of e.changedTouches) {
      if (touchGesture.start(touch.identifier, touch.clientX, touch.clientY)) break;
    }
    e.preventDefault();
  },
  { passive: false },
);

canvas.addEventListener(
  'touchmove',
  (e) => {
    if (!game.running) return;
    for (const touch of e.changedTouches) {
      if (touch.identifier === touchGesture.activeIdentifier) {
        game.input = touchGesture.move(touch.identifier, touch.clientX, touch.clientY);
        e.preventDefault();
        break;
      }
    }
  },
  { passive: false },
);

canvas.addEventListener('touchend', (e) => {
  for (const touch of e.changedTouches) {
    if (touch.identifier === touchGesture.activeIdentifier) {
      touchGesture.end(touch.identifier);
      updateInputFromKeys();
      break;
    }
  }
});
canvas.addEventListener('touchcancel', () => {
  touchGesture.cancel();
  updateInputFromKeys();
});

// Touch action buttons.
actionDashBtn?.addEventListener('click', () => {
  if (game.running && game.dash()) audio.play('dash');
});
actionSpecialBtn?.addEventListener('click', () => {
  if (game.running && game.useSpecialAbility()) audio.play('special');
});
actionInteractBtn?.addEventListener('click', () => {
  if (game.running && game.interact()) audio.play('pickup');
});

// ---------------------------------------------------------------------------
// UI wiring
// ---------------------------------------------------------------------------

mainPlayBtn.addEventListener('click', openRunScreen);
mainProgressionBtn.addEventListener('click', openProgressionScreen);
mainExtrasBtn.addEventListener('click', openExtrasScreen);
mainSettingsBtn.addEventListener('click', openSettingsScreen);
mainLanguageBtn.addEventListener('click', openLanguageScreen);
progressionShopBtn.addEventListener('click', openMetaModal);
controlsCloseBtn.addEventListener('click', closeControlsModal);

// Submenu back buttons
menuBackRunBtn?.addEventListener('click', closeCurrentSubmenu);
progressionBackBtn?.addEventListener('click', closeCurrentSubmenu);
extrasBackBtn?.addEventListener('click', closeCurrentSubmenu);
settingsBackBtn?.addEventListener('click', closeCurrentSubmenu);
languageBackBtn?.addEventListener('click', closeCurrentSubmenu);

// Language submenu select
const languageSelect = document.getElementById('language-select');
if (languageSelect) {
  languageSelect.innerHTML = `
    <option value="en" ${localStorage.getItem('symbolstorm-lang') === 'en' ? 'selected' : ''}>English</option>
    <option value="pt" ${localStorage.getItem('symbolstorm-lang') === 'pt' ? 'selected' : ''}>Português</option>
`;
  languageSelect.addEventListener('change', () => setLanguage(languageSelect.value));
}

// Submenu actions
menuStartRunBtn?.addEventListener('click', startNewGame);
extrasStatsBtn?.addEventListener('click', showEnemyStats);
settingsControlsBtn?.addEventListener('click', openControlsModal);
settingsRemapBtn?.addEventListener('click', openKeybindingsModal);
settingsCloseBtn.addEventListener('click', closeSettingsModal);
keybindingsCloseBtn.addEventListener('click', closeKeybindingsModal);
keybindingsResetBtn.addEventListener('click', () => {
  cancelBindingCapture();
  controlBindings = normalizeControlBindings(DEFAULT_CONTROL_BINDINGS);
  persistControlBindings();
  renderKeybindings();
  updateKeybindingsStatus('Controls reset to defaults.');
});
metaCloseBtn.addEventListener('click', closeMetaModal);
fusionCloseBtn.addEventListener('click', closeFusionModal);
pauseButton.addEventListener('click', openPauseModal);
pauseResumeBtn.addEventListener('click', resumeGame);
pauseFusionBtn.addEventListener('click', openFusionModal);
pauseControlsBtn.addEventListener('click', openControlsModal);
pauseRemapBtn.addEventListener('click', openKeybindingsModal);
pauseSettingsBtn.addEventListener('click', openSettingsModal);
pauseQuitBtn.addEventListener('click', quitToMainMenu);
goRestartBtn.addEventListener('click', restartGame);
goMainMenuBtn.addEventListener('click', returnToMainMenuFromResults);

settingsSound.addEventListener('change', () => {
  settings = { ...settings, soundEnabled: settingsSound.checked };
  persistSettings();
});
settingsVolume.addEventListener('input', () => {
  const volume = Number.parseFloat(settingsVolume.value);
  settings = { ...settings, volume: Number.isFinite(volume) ? volume : settings.volume };
  settingsVolumeValue.textContent = `${Math.round(settings.volume * 100)}%`;
  persistSettings();
});

// Settings submenu controls
const menuSettingsSound = document.getElementById('menu-settings-sound');
const menuSettingsVolume = document.getElementById('menu-settings-volume');
if (menuSettingsSound) {
  if (menuSettingsSound.options.length === 0) {
    menuSettingsSound.innerHTML = '<option value="on">On</option><option value="off">Off</option>';
  }
  menuSettingsSound.value = settings.soundEnabled ? 'on' : 'off';
  menuSettingsSound.addEventListener('change', (e) => {
    settings = { ...settings, soundEnabled: e.target.value === 'on' };
    persistSettings();
  });
}
if (menuSettingsVolume) {
  menuSettingsVolume.value = String(Math.round(settings.volume * 100));
  menuSettingsVolume.addEventListener('input', (e) => {
    const volume = Number.parseInt(e.target.value, 10) / 100;
    if (Number.isFinite(volume)) {
      settings = { ...settings, volume };
      persistSettings();
    }
  });
}

// Clicking the dimmed backdrop closes informational overlays.
for (const [modal, close] of [
  [controlsModal, closeControlsModal],
  [settingsModal, closeSettingsModal],
  [keybindingsModal, closeKeybindingsModal],
  [metaModal, closeMetaModal],
  [fusionModal, closeFusionModal],
]) {
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
}

// Initialize: start loading sequence and sync settings UI.
syncSettingsControls();
startLoadingSequence();
requestAnimationFrame(gamepadLoop);
