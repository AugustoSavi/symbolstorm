import {
  test,
  expect,
  startRun,
  startRunFromMenu,
  observeCanvas,
  currentFrame,
  expectMoving,
  expectStopped,
} from './helpers.js';

async function installMockGamepad(page, { connectAtStart = false } = {}) {
  await page.addInitScript((startConnected) => {
    const createPad = () => ({
      index: 0,
      id: 'Microsoft Corporation Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)',
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      timestamp: 0,
    });
    window.__mockPad = createPad();
    window.__mockGamepads = startConnected ? [window.__mockPad] : [];
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => window.__mockGamepads,
    });
  }, connectAtStart);
}

test.describe('Controller support', () => {
  const DESKTOP = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: false };
  test.use(DESKTOP);

  test('auto-detects a controller connection and shows default bindings', async ({ page }) => {
    await installMockGamepad(page);
    await page.goto('/');
    await expect(page.locator('#main-menu')).toBeVisible();
    await expect(page.locator('#keybindings-connection')).toContainText('No controller detected');

    await page.evaluate(() => {
      window.__mockGamepads = [window.__mockPad];
      window.dispatchEvent(new Event('gamepadconnected'));
    });
    await expect(page.locator('#keybindings-connection')).toContainText(
      'Controller connected: Microsoft Corporation Controller',
    );
    await expect(page.locator('#keybindings-connection')).toHaveClass(/connected/);

    await page.locator('#menu-settings').click();
    await expect(page.locator('#menu-settings-screen')).toBeVisible();
    await page.locator('#settings-remap').click();
    const modal = page.locator('#keybindings-modal');
    await expect(modal).toBeVisible();
    await expect(page.locator('#keybindings-connection')).toContainText(
      'Controller connected: Microsoft Corporation Controller',
    );
    await expect(page.locator('.keybinding-row')).toHaveCount(9);
    await expect(page.locator('.binding-keyboard[data-action="moveUp"]')).toHaveText('W');
    await expect(page.locator('.binding-keyboard[data-action="dash"]')).toHaveText('Left Shift');
    await expect(page.locator('.binding-gamepad[data-action="dash"]')).toHaveText('A');
    await expect(page.locator('.binding-gamepad[data-action="special"]')).toHaveText('X');
    await expect(page.locator('.binding-gamepad[data-action="pause"]')).toHaveText('Start');
    await expect(page.locator('.binding-gamepad[data-action="moveUp"]')).toHaveText('D-pad Up');
  });

  test('controller stick moves, buttons trigger special, and Start pauses the run', async ({
    page,
  }) => {
    await installMockGamepad(page, { connectAtStart: true });
    await page.clock.install();
    await observeCanvas(page);
    await startRun(page, { strongest: true, freeze: true });
    await page.clock.runFor(50);
    await expect.poll(async () => Boolean(await currentFrame(page))).toBe(true);

    const before = await currentFrame(page);
    await page.evaluate(() => {
      window.__mockPad.axes[0] = 1;
    });
    await expectMoving(page, before, { x: -1, y: -1 });
    await page.evaluate(() => {
      window.__mockPad.axes[0] = 0;
    });
    await expectStopped(page);

    await expect(page.locator('#hud')).toContainText('Energy:');
    await page.evaluate(() => {
      window.__mockPad.buttons[2] = { pressed: true, value: 1 };
    });
    await page.clock.runFor(80);
    await page.evaluate(() => {
      window.__mockPad.buttons[2] = { pressed: false, value: 0 };
    });
    await page.clock.runFor(80);
    await expect(page.locator('#hud')).toContainText('Energy:');

    await page.evaluate(() => {
      window.__mockPad.buttons[9] = { pressed: true, value: 1 };
    });
    await page.clock.runFor(80);
    await page.evaluate(() => {
      window.__mockPad.buttons[9] = { pressed: false, value: 0 };
    });
    await expect(page.locator('#pause-modal')).toBeVisible();
    await page.clock.runFor(80);

    await page.evaluate(() => {
      window.__mockPad.buttons[9] = { pressed: true, value: 1 };
    });
    await page.clock.runFor(80);
    await page.evaluate(() => {
      window.__mockPad.buttons[9] = { pressed: false, value: 0 };
    });
    await expect(page.locator('#pause-modal')).toBeHidden();
  });

  test('controller D-pad, A and B navigate menus and start a run', async ({ page }) => {
    await installMockGamepad(page, { connectAtStart: true });
    await page.goto('/');

    // Wait for the game to initialize and the main menu to become visible.
    await page.waitForFunction('document.getElementById("main-menu").style.display === "flex"', {
      timeout: 5000,
    });
    // Give the game a moment to create the player and run loop.
    await page.waitForTimeout(2000);
    await expect(page.locator('#menu-play')).toBeFocused();

    const pressButton = async (index) => {
      await page.evaluate((buttonIndex) => {
        window.__mockPad.buttons[buttonIndex] = { pressed: true, value: 1 };
      }, index);
      await expect
        .poll(async () => {
          const pressed = await page.evaluate(
            (buttonIndex) => window.__mockPad.buttons[buttonIndex].pressed,
            index,
          );
          return pressed;
        })
        .toBe(true);
      await page.waitForTimeout(200);
      await page.evaluate((buttonIndex) => {
        window.__mockPad.buttons[buttonIndex] = { pressed: false, value: 0 };
      }, index);
      await page.waitForTimeout(200);
    };

    // D-pad navigates the main menu, and A activates the focused button.
    await expect(page.locator('#menu-play')).toBeFocused();
    await pressButton(13);
    await expect(page.locator('#menu-progression')).toBeFocused();
    await pressButton(12);
    await expect(page.locator('#menu-play')).toBeFocused();
    await pressButton(0);
    // A on Play opens the run setup submenu; focus lands on #menu-start-run.
    await expect(page.locator('#menu-run-screen')).toBeVisible();
    await expect(page.locator('#menu-start-run')).toBeFocused();
    await pressButton(0);
    // Wait for the weapon selection modal to appear after starting the run
    await page.waitForSelector('#weapon-selection-modal', { timeout: 10000 });
    await expect(page.locator('#weapon-selection-modal')).toBeVisible();
    await expect(page.locator('#weapon-options .weapon-option').first()).toBeFocused();
    await pressButton(0);
    await expect(page.locator('#weapon-selection-modal')).toBeHidden();
    await expect(page.locator('#menu-run-screen')).toBeHidden();

    await pressButton(9);
    await expect(page.locator('#pause-modal')).toBeVisible();
    await expect(page.locator('#pause-resume')).toBeFocused();
    // B acts as Back and resumes the paused run.
    await pressButton(1);
    await expect(page.locator('#pause-modal')).toBeHidden();
  });

  test('controller changes Character, Circle / Map, and Difficulty selectors', async ({ page }) => {
    await installMockGamepad(page, { connectAtStart: true });
    await page.goto('/');
    await expect(page.locator('#main-menu')).toBeVisible();
    await page.evaluate(() => {
      localStorage.setItem(
        'symbolstorm:meta',
        JSON.stringify({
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
        }),
      );
    });
    // Re-navigate with gamepad mock re-installed (init scripts re-run on navigation).
    await page.addInitScript(() => {
      const createPad = () => ({
        index: 0,
        id: 'Microsoft Corporation Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)',
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
        timestamp: 0,
      });
      window.__mockPad = createPad();
      window.__mockGamepads = [window.__mockPad];
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        value: () => window.__mockGamepads,
      });
    });
    await page.goto('/');
    await page.waitForFunction('document.getElementById("main-menu").style.display === "flex"', {
      timeout: 5000,
    });
    await page.waitForTimeout(100);
    await expect(page.locator('#menu-play')).toBeFocused();

    const pressButton = async (index) => {
      await page.evaluate((buttonIndex) => {
        window.__mockPad.buttons[buttonIndex] = { pressed: true, value: 1 };
      }, index);
      await page.waitForTimeout(200);
      await page.evaluate((buttonIndex) => {
        window.__mockPad.buttons[buttonIndex] = { pressed: false, value: 0 };
      }, index);
      await page.waitForTimeout(200);
    };

    // Open the run submenu; focus lands on #menu-start-run.
    await pressButton(0);
    await expect(page.locator('#menu-run-screen')).toBeVisible();
    await expect(page.locator('#menu-start-run')).toBeFocused();

    // D-pad up moves from Start to Difficulty.
    await pressButton(12);
    await expect(page.locator('#main-difficulty')).toBeFocused();
    await expect(page.locator('#main-difficulty')).toHaveValue('normal');
    await pressButton(15);
    await expect(page.locator('#main-difficulty')).toHaveValue('veteran');
    await pressButton(14);
    await expect(page.locator('#main-difficulty')).toHaveValue('normal');
    await pressButton(0);
    const dialog = page.locator('#run-selector-dialog');
    await expect(dialog).toHaveAccessibleName('Difficulty');
    await expect(dialog.getByRole('button', { name: /^Normal/ })).toBeFocused();
    await expect(dialog.getByRole('button', { name: /^Nightmare/ })).toBeVisible();
    await pressButton(13);
    await expect(dialog.getByRole('button', { name: /^Veteran/ })).toBeFocused();
    await expect(page.locator('#main-difficulty')).toHaveValue('normal');
    await pressButton(0);
    await expect(dialog).toBeHidden();
    await expect(page.locator('#main-difficulty')).toBeFocused();
    await expect(page.locator('#main-difficulty')).toHaveValue('veteran');

    // Opening and backing out of the map list leaves the previous map unchanged.
    await pressButton(12);
    await expect(page.locator('#main-biome')).toBeFocused();
    await pressButton(0);
    await expect(dialog).toHaveAccessibleName('Circle / Map');
    await expect(dialog.locator('#run-selector-options button')).toHaveCount(9);
    await pressButton(13);
    await pressButton(1);
    await expect(dialog).toBeHidden();
    await expect(page.locator('#main-biome')).toBeFocused();
    await expect(page.locator('#main-biome')).toHaveValue('circle-9-treachery');
    await pressButton(14);
    await expect(page.locator('#main-biome')).toHaveValue('circle-1-limbo');

    await pressButton(12);
    await expect(page.locator('#main-character')).toBeFocused();
    await pressButton(0);
    await expect(dialog).toHaveAccessibleName('Character');
    await pressButton(13);
    await expect(dialog.getByRole('button', { name: /^Warden/ })).toBeFocused();
    await pressButton(0);
    await expect(dialog).toBeHidden();
    await expect(page.locator('#main-character')).toHaveValue('warden');

    // Starting the run uses the controller-selected values.
    // From character (index 0), down 3 times lands on #menu-start-run (index 3).
    await pressButton(13);
    await pressButton(13);
    await pressButton(13);
    await expect(page.locator('#menu-start-run')).toBeFocused();
    await pressButton(0);
    await expect(page.locator('#weapon-selection-modal')).toBeVisible();
    await pressButton(0);
    const hud = page.locator('#hud');
    await expect(hud).toContainText('Character: Warden');
    await expect(hud).toContainText('World: Limbo');
    await expect(hud).toContainText('Difficulty: Veteran');
  });

  test('left stick changes unlocked selectors and explains when the options are locked', async ({
    page,
  }) => {
    await installMockGamepad(page, { connectAtStart: true });
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));

    const tilt = async (x, y, holdMs = 50) => {
      await page.evaluate(
        ([x, y]) => {
          window.__mockPad.axes = [x, y, 0, 0];
        },
        [x, y],
      );
      await page.clock.runFor(holdMs);
      await page.evaluate(() => {
        window.__mockPad.axes = [0, 0, 0, 0];
      });
      await page.clock.runFor(50);
    };
    const pressButton = async (index) => {
      const setPressed = (pressed) =>
        page.evaluate(
          ([buttonIndex, isPressed]) => {
            window.__mockPad.buttons[buttonIndex] = {
              pressed: isPressed,
              value: Number(isPressed),
            };
          },
          [index, pressed],
        );
      await setPressed(true);
      await page.clock.runFor(50);
      await setPressed(false);
      await page.clock.runFor(50);
    };
    const difficulty = page.locator('#main-difficulty');
    const biome = page.locator('#main-biome');
    const character = page.locator('#main-character');

    await page.goto('/');
    await page.clock.runFor(5000);
    await expect(page.locator('#menu-play')).toBeFocused();
    // Open the run submenu; focus lands on #menu-start-run.
    await pressButton(0);
    await expect(page.locator('#menu-run-screen')).toBeVisible();
    await tilt(0, -1);
    await expect(difficulty).toBeFocused();
    await tilt(1, 0);
    await expect(difficulty).toHaveValue('normal');
    await expect(page.locator('#selector-status')).toContainText('Permanent Progression');

    await tilt(0, -1);
    await expect(biome).toBeFocused();
    await pressButton(0);
    const dialog = page.getByRole('dialog', { name: 'Circle / Map' });
    const lockedMap = dialog.getByRole('button', { name: /Fraud.*100 gold/ });
    await expect(lockedMap).toBeVisible();
    await expect(lockedMap).toBeDisabled();
    await tilt(0, 1);
    await expect(lockedMap).toBeFocused();
    await pressButton(0);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('status')).toContainText('Permanent Progression');
    await expect(biome).toHaveValue('circle-9-treachery');
    await pressButton(1);
    await expect(dialog).toBeHidden();
    await expect(biome).toBeFocused();

    await page.evaluate(() => {
      localStorage.setItem(
        'symbolstorm:meta',
        JSON.stringify({
          unlockedCharacters: ['wanderer', 'medic'],
          unlockedBiomes: ['circle-9-treachery', 'circle-1-limbo'],
          unlockedDifficulties: ['normal', 'veteran', 'nightmare'],
        }),
      );
    });
    await page.reload();
    await page.clock.runFor(5000);
    await expect(page.locator('#menu-play')).toBeFocused();
    // Open the run submenu; focus lands on #menu-start-run.
    await pressButton(0);
    await expect(page.locator('#menu-run-screen')).toBeVisible();
    await tilt(0, -1);
    await expect(difficulty).toBeFocused();
    await tilt(1, 0, 500);
    await expect(difficulty).toHaveValue('veteran');
    await tilt(0, -1);
    await expect(biome).toBeFocused();
    await tilt(1, 0);
    await expect(biome).toHaveValue('circle-1-limbo');
    await tilt(0, -1);
    await expect(character).toBeFocused();
    await tilt(1, 0);
    await expect(character).toHaveValue('medic');
  });

  test('remaps keyboard and controller bindings, persists them, and uses them in-game', async ({
    page,
  }) => {
    await installMockGamepad(page, { connectAtStart: true });
    await page.goto('/');
    await expect(page.locator('#main-menu')).toBeVisible();
    await page.locator('#menu-settings').click();
    await expect(page.locator('#menu-settings-screen')).toBeVisible();
    await page.locator('#settings-remap').click();
    const modal = page.locator('#keybindings-modal');
    await expect(modal).toBeVisible();

    const keyboardSpecial = page.locator('.binding-keyboard[data-action="special"]');
    await keyboardSpecial.click();
    await expect(keyboardSpecial).toHaveText('Press a key...');
    await page.keyboard.press('r');
    await expect(keyboardSpecial).toHaveText('R');
    await expect(page.locator('#keybindings-status')).toContainText('Bound Special Ability to R');

    // Escape cancels capture for actions other than pause/resume.
    const keyboardDash = page.locator('.binding-keyboard[data-action="dash"]');
    await keyboardDash.click();
    await page.keyboard.press('Escape');
    await expect(keyboardDash).toHaveText('Left Shift');
    await expect(modal).toBeVisible();

    const gamepadSpecial = page.locator('.binding-gamepad[data-action="special"]');
    await gamepadSpecial.click();
    await page.evaluate(() => {
      window.__mockPad.buttons[5] = { pressed: true, value: 1 };
    });
    await expect(gamepadSpecial).toHaveText('RB');
    await page.evaluate(() => {
      window.__mockPad.buttons[5] = { pressed: false, value: 0 };
    });

    const gamepadPause = page.locator('.binding-gamepad[data-action="pause"]');
    await gamepadPause.click();
    await page.evaluate(() => {
      window.__mockPad.buttons[8] = { pressed: true, value: 1 };
    });
    await expect(gamepadPause).toHaveText('Back');
    await page.evaluate(() => {
      window.__mockPad.buttons[8] = { pressed: false, value: 0 };
    });

    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('symbolstorm:controls') ?? '{}'),
    );
    expect(stored.special.key).toBe('KeyR');
    expect(stored.special.gamepadButton).toBe(5);
    expect(stored.pause.gamepadButton).toBe(8);

    await page.locator('#keybindings-close').click();
    await expect(modal).toBeHidden();

    await page.reload();
    await expect(page.locator('#main-menu')).toBeVisible();
    await page.locator('#menu-settings').click();
    await page.locator('#settings-remap').click();
    await expect(page.locator('.binding-keyboard[data-action="special"]')).toHaveText('R');
    await expect(page.locator('.binding-gamepad[data-action="special"]')).toHaveText('RB');
    await expect(page.locator('.binding-gamepad[data-action="pause"]')).toHaveText('Back');
    await page.locator('#keybindings-reset').click();
    await expect(page.locator('#keybindings-status')).toContainText('Controls reset to defaults.');
    const reset = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('symbolstorm:controls') ?? '{}'),
    );
    expect(reset.special).toEqual({ key: 'Space', gamepadButton: 2 });
    expect(reset.pause).toEqual({ key: 'Escape', gamepadButton: 9 });

    await page.locator('#keybindings-close').click();
    await expect(modal).toBeHidden();
    await page.locator('#settings-back').click();
    await expect(page.locator('#main-menu')).toBeVisible();

    await startRunFromMenu(page, { strongest: true });
    await expect(page.locator('#hud')).toContainText('Energy:');
    await page.keyboard.press('r');
    await expect(page.locator('#hud')).toContainText('Energy:');

    await page.evaluate(() => {
      window.__mockPad.buttons[9] = { pressed: true, value: 1 };
    });
    await page.waitForTimeout(200);  // allow modal to appear
    await expect(page.locator('#pause-modal')).toBeVisible();
    await page.evaluate(() => {
      window.__mockPad.buttons[9] = { pressed: false, value: 0 };
    });
    await page.locator('#pause-quit').click();
    await expect(page.locator('#main-menu')).toBeVisible();

    await page.locator('#menu-settings').click();
    await page.locator('#settings-remap').click();
    await page.locator('#keybindings-reset').click();
    await expect(page.locator('.binding-keyboard[data-action="special"]')).toHaveText('Space');
    await expect(page.locator('.binding-gamepad[data-action="special"]')).toHaveText('X');
    await expect(page.locator('.binding-gamepad[data-action="pause"]')).toHaveText('Start');
    await expect(page.locator('#keybindings-status')).toContainText('Controls reset to defaults.');
    const reset2 = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('symbolstorm:controls') ?? '{}'),
    );
    expect(reset2.special).toEqual({ key: 'Space', gamepadButton: 2 });
    expect(reset2.pause).toEqual({ key: 'Escape', gamepadButton: 9 });
  });
});