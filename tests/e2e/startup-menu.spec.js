import { expect, test } from './helpers.js';

test('shows the main menu in one column only after the five-second intro', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await page.goto('/');

  const intro = page.locator('#loading-overlay');
  const menu = page.locator('#main-menu');
  await expect(intro).toBeVisible();
  await expect(menu).toBeHidden();
  await page.clock.runFor(4999);
  await expect(intro).toBeVisible();
  await expect(menu).toBeHidden();

  await page.clock.runFor(1);
  await expect(intro).toBeHidden();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Start New Game' })).toBeFocused();

  const buttons = menu.getByRole('button');
  await expect(buttons).toHaveCount(6);
  const boxes = await Promise.all((await buttons.all()).map((button) => button.boundingBox()));
  for (let i = 1; i < boxes.length; i++) {
    const previous = boxes[i - 1];
    const current = boxes[i];
    expect(current.x).toBeCloseTo(previous.x);
    expect(current.width).toBeCloseTo(previous.width);
    expect(current.y).toBeGreaterThan(previous.y + previous.height);
  }
});
