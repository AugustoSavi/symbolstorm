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
      location.reload();
    });
  });

  test('main menu buttons render in English by default', async ({ page }) => {
    const menu = page.locator('#main-menu');
    await expect(menu).toBeVisible();
    await expect(page.locator('#main-start')).toContainText('Start New Game');
    await expect(page.locator('#main-settings')).toContainText('Settings');
    await expect(page.locator('#main-meta')).toContainText('Permanent Progression');
    await expect(page.locator('#main-remap')).toContainText('Remap Controls');
    await expect(page.locator('#main-controls')).toContainText('Controls & Buttons');
    await expect(page.locator('#main-stats')).toContainText('View Enemy Stats');
  });

  test('language toggle opens options panel', async ({ page }) => {
    await page.locator('#language-toggle').click();
    const panel = page.locator('#language-options');
    await expect(panel).toBeVisible();
    await expect(page.locator('#language-en')).toContainText('English');
    await expect(page.locator('#language-pt')).toContainText('Português');
  });

  test('switching to Portuguese updates all visible menu text', async ({ page }) => {
    await page.locator('#language-toggle').click();
    await page.locator('#language-pt').click();

    // Menu text should be Portuguese
    await expect(page.locator('#main-start')).toContainText('Iniciar Nova Partida');
    await expect(page.locator('#main-settings')).toContainText('Configurações');
    await expect(page.locator('#main-meta')).toContainText('Progressão Permanente');
    await expect(page.locator('#main-remap')).toContainText('Remapear Controles');
    await expect(page.locator('#main-controls')).toContainText('Controles & Botões');
    await expect(page.locator('#main-stats')).toContainText('Ver Estatísticas de Inimigos');

    // Persistence: reload and verify language is kept
    await page.reload();
    await expect(page.locator('#main-start')).toContainText('Iniciar Nova Partida');
  });

  test('switching back to English restores English text', async ({ page }) => {
    // First switch to Portuguese
    await page.locator('#language-toggle').click();
    await page.locator('#language-pt').click();
    await expect(page.locator('#main-start')).toContainText('Iniciar Nova Partida');

    // Switch back to English
    await page.locator('#language-toggle').click();
    await page.locator('#language-en').click();
    await expect(page.locator('#main-start')).toContainText('Start New Game');
    await expect(page.locator('#main-settings')).toContainText('Settings');
  });
});
