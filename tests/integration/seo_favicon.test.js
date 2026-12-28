/**
 * @vitest
 * Static SEO asset checks: the site exposes raster favicons (ICO + PNG)
 * reachable from the site root so search engines like Google can display
 * the favicon in search results.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));

const htmlPages = [
  'index.html',
  'public/about/index.html',
  'public/circles/index.html',
  'public/guide/index.html',
  'public/privacy/index.html',
  'public/weapons/index.html',
];

const faviconAssets = [
  'public/favicon.ico',
  'public/favicon-48x48.png',
  'public/favicon-96x96.png',
  'public/apple-touch-icon.png',
];

describe('SEO favicon assets', () => {
  it('ships ICO and PNG favicons in the public root', () => {
    for (const asset of faviconAssets) {
      expect(existsSync(resolve(root, asset)), asset).toBe(true);
    }
  });

  it('references the root favicon.ico and PNG icons from every HTML page', () => {
    for (const page of htmlPages) {
      const html = readFileSync(resolve(root, page), 'utf8');
      expect(html, `${page} should reference favicon.ico`).toContain('href="/favicon.ico"');
      expect(html, `${page} should reference the 48x48 PNG`).toContain(
        'href="/favicon-48x48.png"',
      );
      expect(html, `${page} should reference the 96x96 PNG`).toContain(
        'href="/favicon-96x96.png"',
      );
    }
  });
});
