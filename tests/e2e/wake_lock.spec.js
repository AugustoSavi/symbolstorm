import { test, expect } from './helpers.js';

/**
 * Verifies the Screen Wake Lock integration end-to-end:
 * requested while a run is active, released while paused, re-requested on resume.
 */
test('wake lock is requested while a run is active and released when paused', async ({ page }) => {
  await page.addInitScript(() => {
    window.__wakeLockCalls = [];
    const sentinel = {
      release() {
        window.__wakeLockCalls.push('release');
      },
    };
    const stub = {
      request: async () => {
        window.__wakeLockCalls.push('request:screen');
        return sentinel;
      },
    };
    window.__wakeLockStub = stub;
    Object.defineProperty(navigator, 'wakeLock', {
      value: stub,
      configurable: true,
    });
  });

  await page.goto('/');
  await expect(page.locator('#main-menu')).toBeVisible();
  expect(await page.evaluate(() => navigator.wakeLock === window.__wakeLockStub)).toBe(true);

  // On the main menu there is no active run: the wake lock is never requested.
  await page.waitForTimeout(300);
  // Start a run from the menu and pick the first offered weapon.
  await page.locator('#menu-play').click();
  expect(await page.evaluate(() => window.__wakeLockCalls)).toEqual([]);

  await page.locator('#menu-start-run').click();
  const modal = page.locator('#weapon-selection-modal');
  await expect(modal).toBeVisible();
  await modal.locator('.weapon-option').first().click();
  await expect(modal).toBeHidden();

  // Wait until the HUD is visible, confirming the run has started.
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#pause-button')).toBeVisible();

  // While the run is active, the screen wake lock is requested.
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.__wakeLockCalls)).toContain('request:screen');

  // Pausing with Escape releases the wake lock.
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-modal')).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__wakeLockCalls)).toContain('release');

  // Resuming the run requests the wake lock again.
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-modal')).toBeHidden();
  await page.waitForTimeout(500);
  const calls = await page.evaluate(() => window.__wakeLockCalls);
  expect(calls.filter((call) => call === 'request:screen').length).toBeGreaterThan(1);
});
