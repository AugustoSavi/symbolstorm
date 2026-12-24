const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  // Capture console errors
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      errors.push(msg.text());
    }
  });

  await page.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);

  // First screenshot before any keys
  await page.screenshot({ path: '/tmp/game_before.png', fullPage: true });

  // Focus canvas and send WASD keys repeatedly
  await page.focus('#game-canvas');

  // Hold right key for a while
  await page.keyboard.press('ArrowRight', { delay: 2000 });
  await page.waitForTimeout(500);

  await page.screenshot({ path: '/tmp/game_after.png', fullPage: true });

  // Evaluate canvas pixel data at center
  const pixelData = await page.evaluate(() => {
    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d');
    // sample center and player position area
    const centerImg = ctx.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data;
    return { width: canvas.width, height: canvas.height, centerPixel: centerImg };
  });

  console.log('Console errors:', errors.length > 0 ? errors : '(none)');
  console.log('Canvas:', JSON.stringify(pixelData));

  // Check game state via snapshot? We can access window.game if global
  const gameState = await page.evaluate(() => {
    try {
      // main.js doesn't expose game globally. But we can look at canvas content count.
      return { hudText: document.getElementById('hud')?.textContent };
    } catch (e) {
      return { error: e.message };
    }
  });
  console.log('HUD:', gameState);

  await browser.close();
})();
