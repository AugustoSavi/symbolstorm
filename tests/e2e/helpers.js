import { test as base, expect } from '@playwright/test';

// Collect both uncaught exceptions and errors caught/logged by the game loop.
export const test = base.extend({
  browserErrors: [
    async ({ page }, use) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
      });
      await use(errors);
      expect(errors, 'The browser must not report JavaScript or console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function startRun(page, options) {
  await page.goto('/');
  return startRunFromMenu(page, options);
}

export async function startRunFromMenu(page, { strongest = false, freeze = false } = {}) {
  await expect(page.locator('#main-menu')).toBeVisible();
  await page.locator('#menu-play').click();
  await page.locator('#menu-start-run').click();
  const modal = page.locator('#weapon-selection-modal');
  await expect(modal).toBeVisible();
  const options = modal.locator('.weapon-option');
  await expect(options).toHaveCount(3);
  for (const option of await options.all()) {
    await expect(option.locator('.weapon-option-symbol')).not.toBeEmpty();
    await expect(option.locator('.weapon-option-name')).not.toBeEmpty();
    await expect(option.locator('.weapon-option-desc')).not.toBeEmpty();
    await expect(option).toContainText('Dmg');
    await expect(option).toContainText('CD');
  }
  let selected = options.first();
  if (strongest) {
    let maxDamage = 0;
    for (const option of await options.all()) {
      const values = option.locator('.weapon-option-stat-value');
      const damage = Number(await values.first().innerText());
      const cooldown = Number.parseFloat(await values.nth(1).innerText());
      const damagePerSecond = damage / cooldown;
      if (damagePerSecond > maxDamage) {
        maxDamage = damagePerSecond;
        selected = option;
      }
    }
    expect(maxDamage, 'The seeded starting choices must include a damaging weapon').toBeGreaterThan(
      0,
    );
  }
  const weaponName = await selected.locator('.weapon-option-name').innerText();
  if (freeze) await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await selected.click();
  await expect(modal).toBeHidden();
  return weaponName;
}

// Observe actual renderer calls without exposing or modifying game state. Match a
// group of terrain glyphs between frames, so culling at the edges is harmless.
export async function observeCanvas(page) {
  await page.addInitScript(() => {
    const originalClear = CanvasRenderingContext2D.prototype.clearRect;
    const originalText = CanvasRenderingContext2D.prototype.fillText;
    let frame = 0;
    let terrain = [];
    window.__canvasFrame = null;
    window.__trustedTouchEvents = [];
    for (const type of ['touchstart', 'touchmove', 'touchend']) {
      document.addEventListener(
        type,
        (event) => {
          if (event.isTrusted && event.target.id === 'game-canvas')
            window.__trustedTouchEvents.push(type);
        },
        true,
      );
    }
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.id === 'game-canvas') {
        frame += 1;
        terrain = [];
      }
      return originalClear.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      if (this.canvas.id === 'game-canvas') {
        const ratio = window.devicePixelRatio;
        const centerX = this.canvas.width / ratio / 2;
        const centerY = this.canvas.height / ratio / 2;
        if (
          this.font === '12px monospace' &&
          Math.abs(x - centerX) < 100 &&
          Math.abs(y - centerY) < 100
        ) {
          terrain.push({ text, x, y });
        }
        if (text === '@' && this.font === '16px monospace' && terrain.length) {
          const transform = this.getTransform();
          window.__canvasFrame = {
            frame,
            terrain,
            player: { x, y, color: this.fillStyle, scaleX: transform.a, scaleY: transform.d },
          };
        }
      }
      return originalText.call(this, text, x, y, ...rest);
    };
  });
}

export async function currentFrame(page) {
  return page.evaluate(() => window.__canvasFrame);
}

// Match translations shared by many glyphs near the center. Restrict offsets
// below one grid step to avoid mistaking a neighboring tile for the same one.
function terrainTranslation(before, after) {
  const votes = new Map();
  for (const a of before.terrain) {
    for (const b of after.terrain) {
      if (a.text !== b.text) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.abs(dx) >= 6 || Math.abs(dy) >= 6) continue;
      const key = `${Math.round(dx * 20)},${Math.round(dy * 20)}`;
      votes.set(key, (votes.get(key) ?? 0) + 1);
    }
  }
  let best = null;
  for (const [key, count] of votes) {
    if (!best || count > best.count) {
      const [dx, dy] = key.split(',').map((value) => Number(value) / 20);
      best = { dx, dy, count };
    }
  }
  return best;
}

export async function expectMoving(page, before, direction) {
  await page.clock.runFor(80);
  const after = await currentFrame(page);
  expect(after.frame).toBeGreaterThan(before.frame);
  const translation = terrainTranslation(before, after);
  expect(translation?.count, 'matching terrain glyphs').toBeGreaterThanOrEqual(10);
  if (direction.x === 0) expect(Math.abs(translation.dx), 'terrain x drift').toBeLessThan(0.15);
  else expect(translation.dx * direction.x, 'terrain x displacement').toBeGreaterThan(0.3);
  if (direction.y === 0) expect(Math.abs(translation.dy), 'terrain y drift').toBeLessThan(0.15);
  else expect(translation.dy * direction.y, 'terrain y displacement').toBeGreaterThan(0.3);
}

export async function expectStopped(page) {
  await page.clock.runFor(50);
  const settled = await currentFrame(page);
  await page.clock.runFor(50);
  const later = await currentFrame(page);
  expect(later.frame).toBeGreaterThan(settled.frame);
  const translation = terrainTranslation(settled, later);
  expect(translation?.count).toBeGreaterThanOrEqual(10);
  expect(translation.dx).toBe(0);
  expect(translation.dy).toBe(0);
}
