import { test, expect, startRun } from './helpers.js';

const DESKTOP = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: false };
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true };

/**
 * Seeds permanent-progression state in localStorage before reloading the app.
 * @param {import('@playwright/test').Page} page
 * @param {Object} state
 */
async function seedMeta(page, state) {
  await page.goto('/');
  await expect(page.locator('#main-menu')).toBeVisible();
  await page.evaluate((meta) => {
    localStorage.setItem('symbolstorm:meta', JSON.stringify(meta));
  }, state);
  await page.reload();
  await expect(page.locator('#main-menu')).toBeVisible();
}

/**
 * Patches GameEngine.prototype.update once to touch the live game instance and
 * then restores the original implementation. Uses the same Vite module URL
 * discovery as the existing level-up E2E tests.
 * @param {import('@playwright/test').Page} page
 * @param {string} hookBody Serialized body of a function using `this`.
 */
async function runOnceWithGameHook(page, hookBody) {
  await page.evaluate(async (body) => {
    const source = await (await fetch('/src/main.js')).text();
    const moduleUrl = source.match(
      /import\s*\{\s*GameEngine[^}]*\}\s*from\s*["']([^"']+)["']/,
    )?.[1];
    if (!moduleUrl) throw new Error('Cannot find GameEngine import in the Vite entry');
    const { GameEngine } = await import(moduleUrl);
    const update = GameEngine.prototype.update;
    const hook = new Function(body);
    GameEngine.prototype.update = function (dt) {
      GameEngine.prototype.update = update;
      hook.call(this);
      return update.call(this, dt);
    };
  }, hookBody);
}

test.describe('Main menu guidance, selectors, and settings', () => {
  test.use(DESKTOP);

  test('controls guide lists button functions, and settings persist across reloads', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('#main-menu')).toBeVisible();

    // Open the run submenu to access character, biome, and difficulty selectors.
    await page.locator('#menu-play').click();
    await expect(page.locator('#menu-run-screen')).toBeVisible();

    // Locked content is disabled and labelled by default.
    await expect(page.locator('#main-character option[value="wanderer"]')).toBeEnabled();
    await expect(page.locator('#main-character option[value="warden"]')).toBeDisabled();
    await expect(page.locator('#main-character option[value="warden"]')).toContainText('locked');
    await expect(page.locator('#main-character option[value="oracle"]')).toBeDisabled();
    await expect(page.locator('#main-character option[value="oracle"]')).toContainText(
      'Oracle (Ω)',
    );
    await expect(page.locator('#main-character option[value="mystic"]')).toContainText(
      'Mystic (✦)',
    );
    await expect(page.locator('#main-biome option[value="circle-9-treachery"]')).toBeEnabled();
    await expect(page.locator('#main-biome option[value="circle-8-fraud"]')).toBeDisabled();
    await expect(page.locator('#main-biome option[value="circle-8-fraud"]')).toContainText(
      '100 gold',
    );
    await expect(page.locator('#main-difficulty option[value="normal"]')).toBeEnabled();
    await expect(page.locator('#main-difficulty option[value="veteran"]')).toBeDisabled();

    await page.locator('#menu-back-run').click();
    await expect(page.locator('#main-menu')).toBeVisible();

    await page.locator('#menu-settings').click();
    const settingsScreen = page.locator('#menu-settings-screen');
    await expect(settingsScreen).toBeVisible();

    await page.locator('#settings-controls').click();
    const controls = page.locator('#controls-modal');
    await expect(controls).toBeVisible();
    await expect(controls).toContainText('Controls & Buttons');
    await expect(controls).toContainText('Keyboard & Touch Controls');
    await expect(controls).toContainText('Button Functions');
    for (const text of [
      'Move the player up / left / down / right.',
      'Dash in the movement direction.',
      'portals',
      'Pause / resume the run or close a dialog.',
      'Start New Game',
      'Permanent Progression',
      'Pause: Fuse Weapons',
      'Play Again',
      'Touch: Dash / Special / Interact',
    ]) {
      await expect(controls).toContainText(text);
    }
    await page.locator('#controls-close').click();
    await expect(controls).toBeHidden();
    await expect(settingsScreen).toBeVisible();

    const soundSelect = page.locator('#menu-settings-sound');
    await expect(soundSelect).toHaveValue('on');
    const volumeRange = page.locator('#menu-settings-volume');
    await expect(volumeRange).toHaveValue('25');
    await soundSelect.selectOption('off');
    await volumeRange.fill('50');
    await page.locator('#settings-back').click();
    await expect(page.locator('#main-menu')).toBeVisible();

    await page.reload();
    await expect(page.locator('#main-menu')).toBeVisible();
    await page.locator('#menu-settings').click();
    await expect(settingsScreen).toBeVisible();
    await expect(soundSelect).toHaveValue('off');
    await expect(volumeRange).toHaveValue('50');
  });

  test('permanent progression purchase unlocks content and persists', async ({ page }) => {
    await seedMeta(page, { fragments: 100, cores: 10, essence: 5 });

    await page.locator('#menu-progression').click();
    await page.locator('#progression-shop').click();
    const meta = page.locator('#meta-modal');
    await expect(meta).toBeVisible();
    await expect(page.locator('#meta-currencies')).toContainText('Gold: 0');
    await expect(page.locator('#meta-currencies')).toContainText('Glyph Fragments: 100');
    await expect(page.locator('#meta-currencies')).toContainText('Data Cores: 10');
    await expect(page.locator('#meta-currencies')).toContainText('Corrupted Essence: 5');

    const wardenRow = page.locator('.meta-item[data-unlock-id="character-warden"]');
    await expect(wardenRow).toContainText('Unlock Warden (#)');
    await expect(wardenRow.locator('.meta-buy')).toBeEnabled();
    await wardenRow.locator('.meta-buy').click();
    await expect(wardenRow.locator('.meta-buy')).toHaveText('Unlocked');
    await expect(wardenRow.locator('.meta-buy')).toBeDisabled();
    await expect(page.locator('#meta-currencies')).toContainText('Glyph Fragments: 80');

    await page.locator('#meta-close').click();
    await expect(meta).toBeHidden();
    await page.locator('#progression-back').click();
    await expect(page.locator('#main-menu')).toBeVisible();
    await page.locator('#menu-play').click();
    await expect(page.locator('#menu-run-screen')).toBeVisible();
    await expect(page.locator('#main-character option[value="warden"]')).toBeEnabled();
    await page.locator('#main-character').selectOption('warden');

    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('symbolstorm:meta') ?? '{}'),
    );
    expect(stored.fragments).toBe(80);
    expect(stored.unlockedCharacters).toContain('warden');
    expect(stored.unlocks).toContain('character-warden');

    await page.locator('#menu-start-run').click();
    await expect(page.locator('#weapon-selection-modal')).toBeVisible();
    await page.locator('#weapon-options .weapon-option').first().click();
    await expect(page.locator('#hud')).toContainText('Character: Warden');
    await expect(page.locator('#hud')).toContainText('HP:');
    await expect(page.locator('#hud')).toContainText('140');
  });

  test('unlocked character, circle map, and difficulty selections flow into a run', async ({
    page,
  }) => {
    await seedMeta(page, {
      fragments: 0,
      cores: 0,
      essence: 0,
      unlockedCharacters: ['wanderer', 'warden', 'caster', 'medic'],
      unlockedBiomes: [
        'circle-9-treachery',
        'circle-8-fraud',
        'circle-7-violence',
        'circle-6-heresy',
        'circle-5-anger',
        'circle-4-greed',
        'circle-3-gluttony',
        'circle-2-lust',
        'circle-1-limbo',
      ],
      unlockedDifficulties: ['normal', 'veteran', 'nightmare'],
    });

    await page.locator('#menu-play').click();
    await expect(page.locator('#menu-run-screen')).toBeVisible();
    await page.locator('#main-character').selectOption('caster');
    await page.locator('#main-biome').selectOption('circle-7-violence');
    await page.locator('#main-difficulty').selectOption('veteran');
    await page.locator('#menu-start-run').click();
    await expect(page.locator('#weapon-selection-modal')).toBeVisible();
    await page.locator('#weapon-options .weapon-option').first().click();

    const hud = page.locator('#hud');
    await expect(hud).toContainText('Character: Caster');
    await expect(hud).toContainText('World: Violence (Phlegethon)');
    await expect(hud).toContainText('Difficulty: Veteran');
    await expect(hud).toContainText('Phase: Survival');
  });

  test('buys a circle map with gold and starts a run on that map', async ({ page }) => {
    await seedMeta(page, { gold: 500 });

    await page.locator('#menu-progression').click();
    await page.locator('#progression-shop').click();
    const meta = page.locator('#meta-modal');
    await expect(meta).toBeVisible();
    await expect(page.locator('#meta-currencies')).toContainText('Gold: 500');
    const mapRow = page.locator('.meta-item[data-unlock-id="map-circle-8-fraud"]');
    await expect(mapRow).toContainText('Unlock Circle 8 — Fraud (Malebolge)');
    await expect(mapRow).toContainText('Cost: 100 gold');
    await expect(mapRow.locator('.meta-buy')).toBeEnabled();
    await mapRow.locator('.meta-buy').click();
    await expect(mapRow.locator('.meta-buy')).toHaveText('Unlocked');
    await expect(page.locator('#meta-currencies')).toContainText('Gold: 400');

    await page.locator('#meta-close').click();
    await expect(meta).toBeHidden();

    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('symbolstorm:meta') ?? '{}'),
    );
    expect(stored.gold).toBe(400);
    expect(stored.unlockedBiomes).toContain('circle-8-fraud');
    expect(stored.unlocks).toContain('map-circle-8-fraud');

    // Return to the main menu, open the run submenu, then pick the new map.
    await page.locator('#progression-back').click();
    await expect(page.locator('#main-menu')).toBeVisible();
    await page.locator('#menu-play').click();
    await expect(page.locator('#menu-run-screen')).toBeVisible();
    const mapOption = page.locator('#main-biome option[value="circle-8-fraud"]');
    await expect(mapOption).toBeEnabled();
    await page.locator('#main-biome').selectOption('circle-8-fraud');
    await page.locator('#menu-start-run').click();
    await expect(page.locator('#weapon-selection-modal')).toBeVisible();
    await page.locator('#weapon-options .weapon-option').first().click();
    await expect(page.locator('#hud')).toContainText('World: Fraud (Malebolge)');
  });
});

test.describe('Pause, fusion, and passive dialogs', () => {
  test.use(DESKTOP);

  test('Escape pauses the run and pause menu dialogs overlay and resume correctly', async ({
    page,
  }) => {
    await page.clock.install();
    await startRun(page, { strongest: true, freeze: true });

    await page.keyboard.press('Escape');
    const pause = page.locator('#pause-modal');
    await expect(pause).toBeVisible();
    await expect(page.locator('#pause-summary')).toContainText('Character:');
    await expect(page.locator('#pause-summary')).toContainText('World:');
    await expect(page.locator('#pause-summary')).toContainText('Difficulty: Normal');

    await page.locator('#pause-fusion').click();
    const fusion = page.locator('#fusion-modal');
    await expect(fusion).toBeVisible();
    await expect(page.locator('#fusion-options')).toContainText('No fusions available');
    await page.locator('#fusion-close').click();
    await expect(fusion).toBeHidden();
    await expect(pause).toBeVisible();

    await page.locator('#pause-controls').click();
    await expect(page.locator('#controls-modal')).toBeVisible();
    await page.locator('#controls-close').click();
    await expect(page.locator('#controls-modal')).toBeHidden();
    await expect(pause).toBeVisible();

    await page.locator('#pause-settings').click();
    await expect(page.locator('#settings-modal')).toBeVisible();
    await page.locator('#settings-close').click();
    await expect(page.locator('#settings-modal')).toBeHidden();
    await expect(pause).toBeVisible();

    await page.locator('#pause-resume').click();
    await expect(pause).toBeHidden();

    await page.keyboard.press('Escape');
    await expect(pause).toBeVisible();
    await page.locator('#pause-quit').click();
    await expect(pause).toBeHidden();
    await expect(page.locator('#main-menu')).toBeVisible();
    await expect(page.locator('#pause-button')).toBeHidden();
  });

  test('pause button opens the pause menu and fusion combines owned weapons', async ({ page }) => {
    await page.clock.install();
    await startRun(page, { strongest: true, freeze: true });
    // Ensure the run owns Blade and Blade2 through public game APIs.
    await runOnceWithGameHook(
      page,
      `
      for (const id of ['blade', 'blade2']) {
        if (this.weapons.some((weapon) => weapon.id.split('-')[0] === id)) continue;
        const def = this.getWeaponCatalog().find((entry) => entry.id === id);
        if (def) this.selectBonusWeapon(this.buildWeaponOptions([def])[0]);
      }
      `,
    );
    await page.clock.runFor(80);

    await page.locator('#pause-button').click();
    const pause = page.locator('#pause-modal');
    await expect(pause).toBeVisible();
    await page.locator('#pause-fusion').click();
    const fusion = page.locator('#fusion-modal');
    await expect(fusion).toBeVisible();
    const option = page.locator('.fusion-option[data-fusion-key="blade+blade2"]');
    await expect(option).toBeVisible();
    await expect(option).toContainText('Blade + Blade2 → Slash');
    await option.click();
    await expect(page.locator('#fusion-options')).toContainText('No fusions available');
    await page.locator('#fusion-close').click();
    await page.locator('#pause-resume').click();
    await expect(pause).toBeHidden();
    await page.clock.runFor(80);
    await expect(page.locator('#hud')).toContainText('Slash (Fused)');
  });

  test('third level opens passive ability selection and applies the chosen passive', async ({
    page,
  }) => {
    await page.clock.install();
    await startRun(page, { strongest: true, freeze: true });
    await runOnceWithGameHook(page, 'this.progression.level = 3;');
    await page.clock.runFor(80);

    const modal = page.locator('#passive-selection-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Choose a passive ability (0/6)');
    const options = modal.locator('.passive-option');
    await expect(options).toHaveCount(3);
    const chosenName = await options.first().locator('.weapon-option-name').innerText();
    await options.first().click();
    await expect(modal).toBeHidden();
    await page.clock.runFor(80);
    await expect(page.locator('#hud')).toContainText(`Passives: ${chosenName}`);
  });
});

test.describe('Touch action buttons', () => {
  test.use(MOBILE);

  test('shows touch action buttons and Special spends energy', async ({ page }) => {
    await page.clock.install();
    await startRun(page, { strongest: true, freeze: true });
    const actions = page.locator('#touch-actions');
    await expect(actions).toBeVisible();
    await expect(page.locator('#action-dash')).toBeVisible();
    await expect(page.locator('#action-special')).toBeVisible();
    await expect(page.locator('#action-interact')).toBeVisible();
    await page.clock.runFor(50);
    await expect(page.locator('#hud')).toContainText('Energy:');
    await expect(page.locator('#hud')).toContainText('50/100');

    await page.locator('#action-special').click();
    await page.clock.runFor(80);
    await expect(page.locator('#hud')).toContainText('30/100');

    // Dash is clickable when not on cooldown
    await page.locator('#action-dash').click();
    await page.clock.runFor(80);
    await expect(page.locator('#action-dash')).toBeVisible();
  });

  test.describe('Touch action buttons state management', () => {
    test.use(MOBILE);

    test('special spends energy and shows cooldown', async ({ page }) => {
      await page.clock.install();
      await startRun(page, { strongest: true, freeze: true });

      // Special enabled initially
      await expect(page.locator('#action-special')).toHaveText('Special');

      // Spend energy: special costs 20 energy
      await page.locator('#action-special').click();
      await page.clock.runFor(80);
      await expect(page.locator('#hud')).toContainText('Energy:');
      await expect(page.locator('#hud')).toContainText('30/100');

      // Special still on cooldown (8s), button disabled with remaining seconds
      await expect(page.locator('#action-special')).not.toBeEnabled();
    });

    test('dash has cooldown counter', async ({ page }) => {
      await page.clock.install();
      await startRun(page, { strongest: true, freeze: true });

      await expect(page.locator('#action-dash')).toHaveText('Dash');

      // Start dash cooldown first
      await page.locator('#action-dash').click();
      await page.clock.runFor(200);

      // Dash cooldown is 3s; waiting less than 3s keeps it disabled
      await expect(page.locator('#action-dash')).not.toBeEnabled();

      // After full cooldown, dash is enabled again
      await page.clock.runFor(3100);
      await expect(page.locator('#action-dash')).toBeEnabled();
    });
  });
});

test.describe('Results modal and restart flow', () => {
  test.use(DESKTOP);

  test('game over shows summary and rewards, and Play Again returns to weapon selection', async ({
    page,
  }) => {
    await page.clock.install();
    await startRun(page, { strongest: true, freeze: true });
    await runOnceWithGameHook(page, 'this.player.takeDamage(this.player.hp + 100);');
    await page.clock.runFor(100);

    const results = page.locator('#game-over-modal');
    await expect(results).toBeVisible();
    await expect(page.locator('#go-title')).toHaveText('Game Over');
    await expect(page.locator('#go-summary')).toContainText('Character: Wanderer');
    await expect(page.locator('#go-summary')).toContainText('World: Treachery (Cocytus)');
    await expect(page.locator('#go-summary')).toContainText('Difficulty: Normal');
    await expect(page.locator('#go-rewards')).toContainText('Glyph Fragments');

    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('symbolstorm:meta') ?? '{}'),
    );
    expect(stored.runs).toBe(1);

    await page.locator('#go-restart').click();
    await expect(results).toBeHidden();
    await expect(page.locator('#main-menu')).toBeHidden();
    const weaponModal = page.locator('#weapon-selection-modal');
    await expect(weaponModal).toBeVisible();
    await expect(weaponModal.locator('.weapon-option')).toHaveCount(3);
    await weaponModal.locator('.weapon-option').first().click();
    await expect(weaponModal).toBeHidden();
    await page.clock.runFor(80);
    await expect(page.locator('#hud')).toContainText('Level 01');
    await expect(page.locator('#hud')).toContainText('Kills: 0');
  });

  test('Main Menu button returns from game over results to the main menu', async ({ page }) => {
    await page.clock.install();
    await startRun(page, { strongest: true, freeze: true });
    await runOnceWithGameHook(page, 'this.player.takeDamage(this.player.hp + 100);');
    await page.clock.runFor(100);
    await expect(page.locator('#game-over-modal')).toBeVisible();
    await page.locator('#go-main-menu').click();
    await expect(page.locator('#game-over-modal')).toBeHidden();
    await expect(page.locator('#main-menu')).toBeVisible();
  });
});
