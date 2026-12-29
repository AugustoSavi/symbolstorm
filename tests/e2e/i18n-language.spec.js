import { test, expect } from './helpers.js';

test.describe('i18n language selector', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    // Wait for the loading overlay to disappear and main menu to appear
    await expect(page.locator('#main-menu')).toBeVisible({ timeout: 10000 });
  });

  test.afterEach(async ({ page }) => {
    await page.evaluate(() => {
      localStorage.removeItem('symbolstorm-lang');
    });
  });

  test('main menu buttons render in English by default', async ({ page }) => {
    const menu = page.locator('#main-menu');
    await expect(menu).toBeVisible();
    await expect(page.locator('#menu-play')).toContainText('Play');
    await expect(page.locator('#menu-progression')).toContainText('Permanent Progression');
    await expect(page.locator('#menu-extras')).toContainText('Extras');
    await expect(page.locator('#menu-settings')).toContainText('Settings');
    await expect(page.locator('#menu-language')).toContainText('Language');
  });

  test('switching to Portuguese updates all visible menu text', async ({ page }) => {
    await page.locator('#menu-language').click();
    const select = page.locator('#language-select');
    await expect(select).toBeVisible();
    await expect(select).toHaveValue('en');

    await select.selectOption('pt');

    await expect(page.locator('#menu-play')).toContainText('Jogar');
    await expect(page.locator('#menu-progression')).toContainText('Progressão Permanente');
    await expect(page.locator('#menu-extras')).toContainText('Extras');
    await expect(page.locator('#menu-settings')).toContainText('Configurações');
    await expect(page.locator('#menu-language')).toContainText('Idioma');
    // The back button is translated too.
    await expect(page.locator('#language-back')).toContainText('Voltar ao Menu');

    // Persistence: reload and verify the language is kept.
    await page.reload();
    await expect(page.locator('#main-menu')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#menu-play')).toContainText('Jogar');
  });

  test('switching back to English restores English text', async ({ page }) => {
    // First switch to Portuguese.
    await page.locator('#menu-language').click();
    await page.locator('#language-select').selectOption('pt');
    await expect(page.locator('#menu-play')).toContainText('Jogar');

    // Switch back to English.
    await page.locator('#language-select').selectOption('en');
    await expect(page.locator('#menu-play')).toContainText('Play');
    await expect(page.locator('#menu-settings')).toContainText('Settings');
    await expect(page.locator('#language-back')).toContainText('Back to Main Menu');
  });

  test('every submenu back button is translated with the menu language', async ({ page }) => {
    const openAndCheckBack = async (openButtonSelector, screenSelector, backSelector) => {
      await page.locator(openButtonSelector).click();
      await expect(page.locator(screenSelector)).toBeVisible();
      await expect(page.locator(backSelector)).toContainText('Back to Main Menu');
      await page.locator(backSelector).click();
      await expect(page.locator(screenSelector)).toBeHidden();
      await expect(page.locator('#main-menu')).toBeVisible();
    };

    await openAndCheckBack('#menu-play', '#menu-run-screen', '#menu-back-run');
    await openAndCheckBack('#menu-progression', '#menu-progression-screen', '#progression-back');
    await openAndCheckBack('#menu-extras', '#menu-extras-screen', '#extras-back');
    await openAndCheckBack('#menu-settings', '#menu-settings-screen', '#settings-back');
    await openAndCheckBack('#menu-language', '#menu-language-screen', '#language-back');
  });
});
