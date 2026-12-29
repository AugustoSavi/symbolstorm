import { test, expect } from './helpers.js';

const DESKTOP = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: false };

async function seedMeta(page, state) {
  await page.goto('/');
  await expect(page.locator('#main-menu')).toBeVisible();
  await page.evaluate((meta) => {
    localStorage.setItem('symbolstorm:meta', JSON.stringify(meta));
  }, state);
  await page.reload();
  await expect(page.locator('#main-menu')).toBeVisible();
}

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

test.describe('ASCII and Unicode glyphs', () => {
  test.use(DESKTOP);

  test('selects a Unicode character and renders Unicode player and enemy glyphs', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.__unicodeGlyphDraws = {};
      const originalFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
        if (
          this.canvas &&
          this.canvas.id === 'game-canvas' &&
          typeof text === 'string' &&
          text !== '·' &&
          Array.from(text).some((character) => character.codePointAt(0) > 0x7f)
        ) {
          window.__unicodeGlyphDraws[text] = {
            text,
            x,
            y,
            font: this.font,
            textAlign: this.textAlign,
            color: this.fillStyle,
          };
        }
        return originalFillText.call(this, text, x, y, ...rest);
      };
    });

    await page.goto('/');
    await expect(page.locator('#main-menu')).toBeVisible();
    await expect(page.locator('#main-character option[value="oracle"]')).toBeDisabled();
    await expect(page.locator('#main-character option[value="oracle"]')).toContainText(
      'Oracle (Ω)',
    );

    await seedMeta(page, { unlockedCharacters: ['wanderer', 'oracle'] });
    await expect(page.locator('#main-character option[value="oracle"]')).toBeEnabled();
    await page.locator('#main-character').selectOption('oracle');
    await page.locator('#menu-play').click();
    await page.locator('#menu-start-run').click();
    const modal = page.locator('#weapon-selection-modal');
    await expect(modal).toBeVisible();
    await page.locator('#weapon-options .weapon-option').first().click();
    await expect(modal).toBeHidden();
    await expect(page.locator('#hud')).toContainText('Character: Oracle');

    await expect
      .poll(() => page.evaluate(() => Object.keys(window.__unicodeGlyphDraws)))
      .toContain('Ω');

    await runOnceWithGameHook(
      page,
      `
      const type = this.spawner.pending.find((entry) =>
        Array.from(entry.symbol).some((character) => character.codePointAt(0) > 0x7f),
      );
      if (type) {
        window.__spawnedUnicodeSymbol = type.symbol;
        this.spawner.createSpawnedEnemy(this, type, {
          x: Math.floor(this.player.x) + 1,
          y: Math.floor(this.player.y),
        });
      }
      `,
    );
    const enemySymbol = await page.evaluate(() => window.__spawnedUnicodeSymbol);
    expect(enemySymbol).toBeTruthy();
    await expect
      .poll(() => page.evaluate(() => Object.keys(window.__unicodeGlyphDraws)))
      .toContain(enemySymbol);

    const draws = await page.evaluate(() => window.__unicodeGlyphDraws);
    const viewport = page.viewportSize();
    expect(draws['Ω'].font).toContain('DejaVu Sans Mono');
    expect(draws['Ω'].textAlign).toBe('center');
    expect(draws['Ω'].color).toBe('#ffffff');
    expect(Math.abs(draws['Ω'].x - viewport.width / 2)).toBeLessThan(16);
    expect(Math.abs(draws['Ω'].y - viewport.height / 2)).toBeLessThan(2);

    expect(draws[enemySymbol].font).toContain('DejaVu Sans Mono');
    expect(draws[enemySymbol].textAlign).toBe('center');
    expect(Math.abs(draws[enemySymbol].x - viewport.width / 2)).toBeLessThan(48);
    expect(Math.abs(draws[enemySymbol].y - viewport.height / 2)).toBeLessThan(48);
  });
});
