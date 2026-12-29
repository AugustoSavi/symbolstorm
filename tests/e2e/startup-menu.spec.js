import { expect, test } from './helpers.js';

test('serves the Symbolstorm page icon referenced by the browser tab', async ({ page }) => {
  await page.goto('/');
  const icon = page.locator('head link[rel="icon"][type="image/svg+xml"]');
  await expect(icon).toHaveAttribute('type', 'image/svg+xml');
  const iconUrl = await icon.evaluate((link) => link.href);
  const response = await page.request.get(iconUrl);
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('image/svg+xml');
  expect(await response.text()).toContain('<svg');

  // Google Search needs a raster favicon (48x48 PNG minimum, ICO at root).
  const rasterIcon = page.locator('head link[rel="icon"][type="image/png"][sizes="48x48"]');
  await expect(rasterIcon).toHaveAttribute('href', '/favicon-48x48.png');
  await expect(page.locator('head link[rel="icon"][href="/favicon.ico"]')).toHaveCount(1);
});

test('shows the main menu in one column only after the five-second intro', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await page.goto('/');

  const intro = page.locator('#loading-overlay');
  const menu = page.locator('#main-menu');
  const hud = page.locator('#hud');
  await expect(intro).toBeVisible();
  await expect(intro.locator('canvas')).toHaveCSS('animation-name', 'none');
  await expect(hud).toBeHidden();
  await expect(menu).toBeHidden();
  await page.clock.runFor(4999);
  await expect(intro).toBeVisible();
  await expect(hud).toBeHidden();
  await expect(menu).toBeHidden();

  await page.clock.runFor(1);
  await expect(intro).toBeHidden();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Play' })).toBeFocused();

  const buttons = menu.getByRole('button');
  await expect(buttons).toHaveCount(5);
  const boxes = await Promise.all((await buttons.all()).map((button) => button.boundingBox()));
  for (let i = 1; i < boxes.length; i++) {
    const previous = boxes[i - 1];
    const current = boxes[i];
    expect(current.x).toBeCloseTo(previous.x);
    expect(current.width).toBeCloseTo(previous.width);
    expect(current.y).toBeGreaterThan(previous.y + previous.height);
  }

  await expect(hud).toBeHidden();
  await menu.getByRole('button', { name: 'Play' }).click();
  await expect(hud).toBeHidden();
  await page.locator('#menu-start-run').click();
  await page.locator('#weapon-options .weapon-option').first().click();
  await page.clock.runFor(50);
  await expect(hud).toBeVisible();
});

test('rotates the glyphs without fading the intro background', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');

  const intro = page.locator('#loading-overlay');
  const canvas = intro.locator('canvas');
  await expect(intro).toHaveCSS('opacity', '1');
  await expect(canvas).toHaveCSS('animation-name', 'loadingRotate');
  const initialTransform = await canvas.evaluate((element) => getComputedStyle(element).transform);
  await expect(canvas).not.toHaveCSS('transform', initialTransform);
  await expect(page.locator('#hud')).toBeHidden();
});
