import { RandomProviderImpl } from './infrastructure/random/RandomProvider.js';
import { GameEngine, FIXED_TIMESTEP_SECONDS } from './application/game/Game.js';
import { Renderer } from './application/renderer.js';
import { xpForLevel, MAX_PASSIVES } from './domain/progression/Progression.js';
import { ARCHETYPE_BASE_STATS } from './domain/character/Character.js';
import { CHARACTER_CATALOG } from './domain/character/CharacterCatalog.js';
import { BIOMES } from './domain/world/World.js';
import { META_CATALOG } from './domain/progression/MetaProgression.js';
import { WEAPON_BASE_DEFS } from './domain/weapon/Weapon.js';
import { TouchGesture } from './presentation/input/touchGesture.js';
import { MetaStorage } from './infrastructure/persistence/MetaStorage.js';
import { MetaProgressionService } from './application/progression/MetaProgressionService.js';
import { SettingsStorage } from './infrastructure/persistence/SettingsStorage.js';
import { AudioAdapter } from './infrastructure/audio/AudioAdapter.js';
import difficulties from '../config/difficulties.json';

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
const audio = new AudioAdapter({
  createContext: () => {
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    return AudioContextClass ? new AudioContextClass() : null;
  },
  enabled: settings.soundEnabled,
  volume: settings.volume,
});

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
const hudHpFill = document.getElementById('hud-hp-fill');
const hudXpFill = document.getElementById('hud-xp-fill');
const hudEnergyFill = document.getElementById('hud-energy-fill');
const pauseButton = document.getElementById('pause-button');

function handleResize() {
  renderer.setup(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', handleResize);

// ---------------------------------------------------------------------------
// Main menu and modal elements
// ---------------------------------------------------------------------------

const mainMenu = document.getElementById('main-menu');
const mainStartBtn = document.getElementById('main-start');
const mainStatsBtn = document.getElementById('main-stats');
const mainControlsBtn = document.getElementById('main-controls');
const mainSettingsBtn = document.getElementById('main-settings');
const mainMetaBtn = document.getElementById('main-meta');
const mainCharacterSelect = document.getElementById('main-character');
const mainBiomeSelect = document.getElementById('main-biome');
const mainDifficultySelect = document.getElementById('main-difficulty');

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
    CHARACTER_CATALOG.map((character) => ({
      value: character.id,
      label: `${character.name} (${character.symbol})${unlockedCharacters.has(character.id) ? '' : ' — locked'}`,
      description: character.description,
      disabled: !unlockedCharacters.has(character.id),
    })),
  );
  const unlockedBiomes = new Set(meta.unlockedBiomes);
  setSelectOptions(
    mainBiomeSelect,
    BIOMES.map((biome) => {
      const unlocked = unlockedBiomes.has(biome.id);
      const unlock = META_CATALOG.find(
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
    Object.entries(difficulties).map(([id, def]) => ({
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
  pauseButton.style.display = activeRun ? 'block' : 'none';
  if (touchActions) {
    const showTouch = activeRun && isTouchDevice;
    touchActions.style.display = showTouch ? 'flex' : 'none';
  }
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
    metaModal,
    goOverModal,
  ]) {
    if (modal) modal.style.display = 'none';
  }
  document.getElementById('level-up-modal')?.remove();
  document.getElementById('enemy-stats-modal')?.remove();
}

function showMainMenu() {
  stopLoop();
  resetInput();
  closeAllTransientModals();
  mainMenu.style.display = 'flex';
  refreshMenuOptions();
  updateRunUiVisibility();
}

function hideMainMenu() {
  mainMenu.style.display = 'none';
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
  showWeaponSelectionModal(game.generateStartingWeaponOptions());
}

function showEnemyStats() {
  if (mainMenu.style.display !== 'flex') return;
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
          ${Object.entries(ARCHETYPE_BASE_STATS)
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
    mainStatsBtn.focus();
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
  if (mainMenu.style.display === 'flex') mainControlsBtn.focus();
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
}

function formatCost(cost) {
  return Object.entries(cost)
    .map(([currency, amount]) => `${amount} ${currency}`)
    .join(', ');
}

function getBiomeName(id) {
  return BIOMES.find((biome) => biome.id === id)?.name ?? 'Treachery (Cocytus)';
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
  for (const item of META_CATALOG) {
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
  if (mainMenu.style.display === 'flex') mainMetaBtn.focus();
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
      selectFn(opt);
      audio.play('select');
      updateRunUiVisibility();
      restartLoop();
    });

    optionsContainer.appendChild(btn);
  }

  cancelBtn.onclick = () => {
    weaponModal.style.display = 'none';
    if (cancelSelects) {
      selectFn(options[0]);
      audio.play('select');
      updateRunUiVisibility();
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
    title.textContent = `Choose a passive ability (${game.passives.length}/${MAX_PASSIVES})`;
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
  if (game.running) game.pause();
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
  pauseModal.style.display = 'none';
  fusionModal.style.display = 'none';
  game.resume();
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
    const resultDef = WEAPON_BASE_DEFS.find((def) => def.id === fusion.result);
    symbol.textContent = resultDef?.symbol ?? '&';
    const info = document.createElement('div');
    info.className = 'weapon-option-info';
    const name = document.createElement('div');
    name.className = 'weapon-option-name';
    name.textContent = `${fusion.components
      .map((id) => WEAPON_BASE_DEFS.find((def) => def.id === id)?.name ?? id)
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

function setBarWidth(element, ratio) {
  if (!element) return;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  element.style.width = `${Math.round(clamped * 100)}%`;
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
  const text = `Symbolstorm — Level ${game.progression.level.toString().padStart(2, '0')}  |  HP: ${snapshot.player?.hp || 0}  |  XP: ${game.progression.xp}/${xpForLevel(game.progression.level + 1)}  |  Kills: ${snapshot.kills}  |  Time: ${formatTime(snapshot.time)}  |  Phase: ${snapshot.phase?.name ?? 'Survival'}  |  Character: ${snapshot.character?.name ?? 'Wanderer'}  |  World: ${snapshot.biome?.name ?? 'Treachery (Cocytus)'}  |  Difficulty: ${snapshot.difficulty?.name ?? 'Normal'}  |  Weight: ${snapshot.player?.weight ?? 0}  |  Energy: ${Math.round(snapshot.energy ?? 0)}/${snapshot.maxEnergy ?? 0}  |  Weapon: ${snapshot.player?.weaponName || 'none'}  |  FPS: ${fps}  |  Dmg: ${derived?.damage ?? 0}  |  CD: ${currentCooldown.toFixed(2)}s  |  Speed: ${derived?.speed ?? 0}  |  Weapons: ${weaponSummary}  |  Passives: ${passiveSummary}  |  Upgrades: ${upgrades.length > 0 ? upgrades.join(', ') : 'none'}  |  Resources: Gold ${resources.gold ?? 0}, Fragments ${resources.fragments ?? 0}, Cores ${resources.cores ?? 0}, Essence ${resources.essence ?? 0}`;

  if (hudText) hudText.textContent = text;
  else hud.textContent = text;

  const hp = snapshot.player?.hp ?? 0;
  const maxHp = snapshot.player?.maxHp ?? 0;
  setBarWidth(hudHpFill, maxHp > 0 ? hp / maxHp : 0);
  setBarWidth(hudXpFill, game.progression.xp / Math.max(1, xpForLevel(game.progression.level + 1)));
  setBarWidth(hudEnergyFill, snapshot.maxEnergy > 0 ? snapshot.energy / snapshot.maxEnergy : 0);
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
  updateRunUiVisibility();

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

function resetInput() {
  heldKeys.clear();
  touchGesture.cancel();
  game.input = { x: 0, y: 0 };
}

window.addEventListener('blur', resetInput);

function updateInputFromKeys() {
  let x = 0;
  let y = 0;
  if (heldKeys.has('w')) y -= 1;
  if (heldKeys.has('s')) y += 1;
  if (heldKeys.has('a')) x -= 1;
  if (heldKeys.has('d')) x += 1;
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
    weaponModal.style.display === 'flex' ||
    goOverModal.style.display === 'flex' ||
    pauseModal.style.display === 'flex' ||
    controlsModal.style.display === 'flex' ||
    settingsModal.style.display === 'flex' ||
    fusionModal.style.display === 'flex' ||
    passiveModal.style.display === 'flex' ||
    metaModal.style.display === 'flex' ||
    Boolean(document.getElementById('level-up-modal')) ||
    Boolean(document.getElementById('enemy-stats-modal'))
  );
}

document.addEventListener('keydown', (e) => {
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

  // Native button keyboard activation handles menus; do not move behind a modal.
  if (isGameInputBlocked()) return;
  if (!game.player || !game.player.isAlive()) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    openPauseModal();
    resetInput();
    return;
  }
  if (!game.running) return;

  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') {
    e.preventDefault();
    if (!e.repeat && game.dash()) audio.play('dash');
    return;
  }
  if (e.code === 'Space' || e.key === ' ') {
    e.preventDefault();
    if (!e.repeat && game.useSpecialAbility()) audio.play('special');
    return;
  }
  if (e.key === 'e' || e.key === 'E') {
    e.preventDefault();
    if (!e.repeat && game.interact()) audio.play('pickup');
    return;
  }
  if (e.key === 'f' || e.key === 'F') {
    e.preventDefault();
    if (!e.repeat) {
      if (game.running) openPauseModal();
      openFusionModal();
    }
    return;
  }

  const key = e.key.toLowerCase();
  if (key === 'w' || key === 'a' || key === 's' || key === 'd') {
    heldKeys.add(key);
    updateInputFromKeys();
  }
});

document.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'w' || key === 'a' || key === 's' || key === 'd') {
    heldKeys.delete(key);
    updateInputFromKeys();
  }
});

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

mainStartBtn.addEventListener('click', startNewGame);
mainStatsBtn.addEventListener('click', showEnemyStats);
mainControlsBtn.addEventListener('click', openControlsModal);
mainSettingsBtn.addEventListener('click', openSettingsModal);
mainMetaBtn.addEventListener('click', openMetaModal);
controlsCloseBtn.addEventListener('click', closeControlsModal);
settingsCloseBtn.addEventListener('click', closeSettingsModal);
metaCloseBtn.addEventListener('click', closeMetaModal);
fusionCloseBtn.addEventListener('click', closeFusionModal);
pauseButton.addEventListener('click', openPauseModal);
pauseResumeBtn.addEventListener('click', resumeGame);
pauseFusionBtn.addEventListener('click', openFusionModal);
pauseControlsBtn.addEventListener('click', openControlsModal);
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

// Clicking the dimmed backdrop closes informational overlays.
for (const [modal, close] of [
  [controlsModal, closeControlsModal],
  [settingsModal, closeSettingsModal],
  [metaModal, closeMetaModal],
  [fusionModal, closeFusionModal],
]) {
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
}

// Initialize: show main menu and sync settings UI.
syncSettingsControls();
showMainMenu();
