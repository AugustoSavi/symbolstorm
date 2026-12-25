import { test, expect, startRun } from './helpers.js';

const screens = [
  { name: 'desktop', viewport: { width: 1280, height: 720 }, hasTouch: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, hasTouch: true },
];

for (const screen of screens) {
  test.describe(`level-up readability on ${screen.name}`, () => {
    test.use({ viewport: screen.viewport, hasTouch: screen.hasTouch });

    test('shows readable choices and resumes after selecting one', async ({ page }) => {
      await page.clock.install();
      await startRun(page, { strongest: true, freeze: true });
      // Award XP via the real progression API; combat awards are covered by integration tests.
      await page.evaluate(async () => {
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
      // Give the modal enough time to fully render (XP award → show level-up modal).
      // CI runners can be slower than local dev machines.
      await page.clock.runFor(300);
      const modal = page.locator('#level-up-modal');
      await expect(modal).toBeVisible();
      // Wait for the options container to be present before querying options.
      await page.waitForSelector('#level-up-options');
      const options = modal.locator('button.weapon-option');
      await expect(options).toHaveCount(3);

      for (const option of await options.all()) {
        await expect(option).toBeVisible();
        await expect(option).toContainText('Effect:');
        await expect(option).toContainText('Stacks:');
        const style = await option.evaluate((element) => {
          const css = getComputedStyle(element);
          const rgba = (value) => value.match(/[\d.]+/g).map(Number);
          const luminance = (color) => {
            const channels = rgba(color)
              .slice(0, 3)
              .map((channel) => {
                const c = channel / 255;
                return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
              });
            return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
          };
          const fg = luminance(css.color);
          const bg = luminance(css.backgroundColor);
          return {
            contrast: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05),
            opacity: Number(css.opacity),
            backgroundAlpha: rgba(css.backgroundColor)[3] ?? 1,
            overflows: element.scrollWidth > element.clientWidth,
            color: css.color,
          };
        });
        expect(style.contrast).toBeGreaterThanOrEqual(4.5);
        // Allow whitespace / DPR rendering variations in CI. Use regex match instead
        // of exact string equality; on some runner environments text may render
        // with slightly different computed-color formatting.
        expect(style.color).toMatch(/^rgb\(255,\s*255,\s*255\)/i);
        expect(style.opacity).toBe(1);
        expect(style.backgroundAlpha).toBe(1);
        expect(style.overflows).toBe(false);
      }

      if (screen.hasTouch) await options.nth(1).tap();
      else await options.nth(1).click();
      await expect(modal).toHaveCount(0);
      await page.clock.runFor(50);
      await expect(page.locator('#hud')).toContainText('Level 02');
    });
  });
}
