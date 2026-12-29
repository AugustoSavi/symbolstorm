import {
  test,
  expect,
  startRun,
  observeCanvas,
  currentFrame,
  expectMoving,
  expectStopped,
} from './helpers.js';

const screens = [
  {
    name: 'desktop',
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    hasTouch: false,
  },
  {
    name: 'tablet portrait',
    viewport: { width: 768, height: 1024 },
    deviceScaleFactor: 2,
    hasTouch: true,
  },
  {
    name: 'tablet landscape',
    viewport: { width: 1024, height: 768 },
    deviceScaleFactor: 2,
    hasTouch: true,
  },
  {
    name: 'mobile portrait',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    hasTouch: true,
  },
  {
    name: 'mobile landscape',
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 3,
    hasTouch: true,
  },
];

for (const screen of screens) {
  test.describe(screen.name, () => {
    test.use({
      viewport: screen.viewport,
      deviceScaleFactor: screen.deviceScaleFactor,
      hasTouch: screen.hasTouch,
    });

    test('stats modal is above menu, closes, and does not duplicate', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#main-menu')).toBeVisible();
      await page.locator('#menu-extras').click();
      const extras = page.locator('#menu-extras-screen');
      await expect(extras).toBeVisible();
      for (let i = 0; i < 2; i += 1) {
        await page.locator('#extras-stats').click();
        const modal = page.locator('#enemy-stats-modal');
        await expect(modal).toHaveCount(1);
        await expect(modal).toBeVisible();
        await expect(modal.locator('table')).toContainText('Archetype');
        await expect(modal.locator('table')).toContainText('HP');
        await expect(modal.locator('table')).toContainText('Speed');
        await expect(modal.locator('table')).toContainText('Damage');
        expect(
          await page.evaluate(() =>
            Boolean(document.elementFromPoint(5, 5)?.closest('#enemy-stats-modal')),
          ),
        ).toBe(true);
        // Close before reopening: a real pointer must not click through the overlay.
        await page.locator('#close-stats').click();
        await expect(page.locator('#enemy-stats-modal')).toHaveCount(0);
        await expect(extras).toBeVisible();
      }
      // The back button returns to the main menu.
      await page.locator('#extras-back').click();
      await expect(page.locator('#main-menu')).toBeVisible();
    });

    test('weapon selection starts a rendered game and reports selected weapon in HUD', async ({
      page,
    }) => {
      await observeCanvas(page);
      const weapon = await startRun(page);
      await expect(page.locator('#main-menu')).toBeHidden();
      const hud = page.locator('#hud');
      await expect(hud).toBeVisible();
      await expect(hud).toContainText(`Weapon: ${weapon}`);
      await expect(hud).toContainText('Level');
      await expect(hud).toContainText('HP:');
      await expect(hud).toContainText('XP:');
      await expect(hud).toContainText('FPS:');
      await expect(hud).toContainText('Dmg:');
      await expect(hud).toContainText('CD:');
      await expect(hud).toContainText('Speed:');
      await expect(hud).toContainText('Weapons:');
      await expect(hud).toContainText(`${weapon} (Dmg`);
      await expect(hud).toContainText('Upgrades:');
      await expect.poll(async () => Boolean(await currentFrame(page))).toBe(true);
      const frame = await currentFrame(page);
      expect(frame.player.color).toBe('#ffffff');
      expect(frame.player.x).toBeCloseTo(screen.viewport.width / 2, 0);
      expect(frame.player.y).toBeCloseTo(screen.viewport.height / 2, 0);
      // Check rasterized white pixels around the player, not screenshot byte size.
      const whitePixels = await page.evaluate(({ player }) => {
        const canvas = document.querySelector('#game-canvas');
        const ctx = canvas.getContext('2d');
        const x = Math.max(0, Math.floor((player.x - 4) * player.scaleX));
        const y = Math.max(0, Math.floor((player.y - 20) * player.scaleY));
        const w = Math.min(canvas.width - x, Math.ceil(24 * player.scaleX));
        const h = Math.min(canvas.height - y, Math.ceil(24 * player.scaleY));
        const pixels = ctx.getImageData(x, y, w, h).data;
        let count = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] > 200 && pixels[i + 1] > 200 && pixels[i + 2] > 200 && pixels[i + 3] > 0)
            count++;
        }
        return count;
      }, frame);
      expect(whitePixels).toBeGreaterThan(0);
      // The player's health bar renders a green fill above the centered glyph.
      const greenPixels = await page.evaluate(({ player }) => {
        const canvas = document.querySelector('#game-canvas');
        const ctx = canvas.getContext('2d');
        const x = Math.max(0, Math.floor((player.x - 12) * player.scaleX));
        const y = Math.max(0, Math.floor((player.y - 19) * player.scaleY));
        const w = Math.min(canvas.width - x, Math.ceil(24 * player.scaleX));
        const h = Math.min(canvas.height - y, Math.ceil(3 * player.scaleY));
        const pixels = ctx.getImageData(x, y, w, h).data;
        let count = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (
            pixels[i + 3] > 0 &&
            pixels[i] > 40 &&
            pixels[i] < 110 &&
            pixels[i + 1] > 140 &&
            pixels[i + 2] > 50 &&
            pixels[i + 2] < 110
          ) {
            count++;
          }
        }
        return count;
      }, frame);
      expect(greenPixels).toBeGreaterThan(0);
    });
  });
}

test.describe('level-up integration', () => {
  test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: false });

  test('an XP award opens an upgrade choice and play resumes after selecting it', async ({
    page,
  }) => {
    await page.clock.install();
    await observeCanvas(page);
    await startRun(page, { strongest: true, freeze: true });
    // A one-shot XP award through the real progression API avoids depending on
    // survival/balance. This does not test that combat naturally awards XP.
    await page.evaluate(async () => {
      // Reuse the URL in Vite's transformed entry, including its HMR cache-buster.
      const source = await (await fetch('/src/main.js')).text();
      const moduleUrl = source.match(
        /import\s*\{\s*GameEngine[^}]*\}\s*from\s*["']([^"']+)["']/,
      )?.[1];
      if (!moduleUrl) throw new Error('Cannot find GameEngine import in the Vite entry');
      const { GameEngine } = await import(moduleUrl);
      const update = GameEngine.prototype.update;
      GameEngine.prototype.update = function (dt) {
        GameEngine.prototype.update = update;
        this.progression.addXp(100);
        return update.call(this, dt);
      };
    });
    await page.clock.runFor(100);
    const modal = page.locator('#level-up-modal');
    await expect(modal).toBeVisible();
    const options = modal.locator('.weapon-option');
    await expect(options).toHaveCount(3);
    await expect(options.first()).toContainText('Effect');
    await expect(options.first()).toContainText('Stacks');
    await options.first().click();
    await expect(modal).toHaveCount(0);
    await page.clock.runFor(50);
    await expect(page.locator('#hud')).toContainText('Level 02');
    const before = await currentFrame(page);
    await page.keyboard.down('d');
    try {
      await expectMoving(page, before, { x: -1, y: -1 });
    } finally {
      await page.keyboard.up('d');
    }
    await expectStopped(page);
  });
});

test.describe('keyboard movement', () => {
  test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: false });

  test('WASD moves the world relative to the centered player and keyup stops it', async ({
    page,
  }) => {
    await page.clock.install();
    await observeCanvas(page);
    await startRun(page, { strongest: true, freeze: true });
    await page.clock.runFor(50);
    await expect.poll(async () => Boolean(await currentFrame(page))).toBe(true);
    for (const { key, direction } of [
      { key: 'w', direction: { x: -1, y: 1 } },
      { key: 'a', direction: { x: 1, y: 1 } },
      { key: 's', direction: { x: 1, y: -1 } },
      { key: 'd', direction: { x: -1, y: -1 } },
    ]) {
      const before = await currentFrame(page);
      await page.keyboard.down(key);
      try {
        await expectMoving(page, before, direction);
      } finally {
        await page.keyboard.up(key);
      }
      await expectStopped(page);
    }
  });
});

for (const screen of screens.filter((entry) => entry.name.startsWith('mobile'))) {
  test.describe(`touch movement: ${screen.name}`, () => {
    test.use({
      viewport: screen.viewport,
      deviceScaleFactor: screen.deviceScaleFactor,
      hasTouch: true,
    });

    test('trusted touchstart/move/end moves and then stops the player', async ({
      page,
      context,
    }) => {
      await page.clock.install();
      await observeCanvas(page);
      await startRun(page, { strongest: true, freeze: true });
      await page.clock.runFor(50);
      await expect.poll(async () => Boolean(await currentFrame(page))).toBe(true);
      const box = await page.locator('#game-canvas').boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, { x, y })).toBe(
        'game-canvas',
      );
      const cdp = await context.newCDPSession(page);
      const before = await currentFrame(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      try {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + 80, y }],
        });
        await expectMoving(page, before, { x: -1, y: 0 });
      } finally {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.detach();
      }
      expect(await page.evaluate(() => window.__trustedTouchEvents)).toEqual([
        'touchstart',
        'touchmove',
        'touchend',
      ]);
      await expectStopped(page);
    });
  });
}
