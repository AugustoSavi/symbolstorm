import { test, expect } from './helpers.js';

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

async function dimensions(page) {
  return page.evaluate(() => {
    const app = document.querySelector('#app').getBoundingClientRect();
    const canvas = document.querySelector('#game-canvas');
    const rect = canvas.getBoundingClientRect();
    return {
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      app: { x: app.x, y: app.y, width: app.width, height: app.height },
      canvas: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        pixelsX: canvas.width,
        pixelsY: canvas.height,
      },
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
}

function expectViewportBox(box, viewport) {
  expect(box.x).toBeCloseTo(0, 1);
  expect(box.y).toBeCloseTo(0, 1);
  expect(box.width).toBeCloseTo(viewport.width, 1);
  expect(box.height).toBeCloseTo(viewport.height, 1);
}

for (const screen of screens) {
  test.describe(screen.name, () => {
    test.use({
      viewport: screen.viewport,
      deviceScaleFactor: screen.deviceScaleFactor,
      hasTouch: screen.hasTouch,
    });

    test('app fills viewport without horizontal overflow', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#main-menu')).toBeVisible();
      const size = await dimensions(page);
      expect(size.viewport).toEqual({ ...screen.viewport, dpr: screen.deviceScaleFactor });
      expectViewportBox(size.app, screen.viewport);
      expect(size.scrollWidth).toBeLessThanOrEqual(screen.viewport.width);
    });

    test('canvas fills viewport in CSS and uses device pixels', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#main-menu')).toBeVisible();
      const size = await dimensions(page);
      expectViewportBox(size.canvas, screen.viewport);
      expect(size.canvas.pixelsX).toBe(
        Math.round(screen.viewport.width * screen.deviceScaleFactor),
      );
      expect(size.canvas.pixelsY).toBe(
        Math.round(screen.viewport.height * screen.deviceScaleFactor),
      );
    });

    test('resize updates app and canvas CSS and backing dimensions', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#main-menu')).toBeVisible();
      const resized = { width: screen.viewport.height, height: screen.viewport.width };
      await page.setViewportSize(resized);
      await expect
        .poll(async () => {
          const size = await dimensions(page);
          return {
            app: size.app,
            canvas: size.canvas,
            dpr: size.viewport.dpr,
          };
        })
        .toEqual({
          app: { x: 0, y: 0, ...resized },
          canvas: {
            x: 0,
            y: 0,
            ...resized,
            pixelsX: resized.width * screen.deviceScaleFactor,
            pixelsY: resized.height * screen.deviceScaleFactor,
          },
          dpr: screen.deviceScaleFactor,
        });
    });
  });
}
