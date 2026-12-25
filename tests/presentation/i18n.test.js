import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock fetch globally before importing the module
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('i18n module', () => {
  beforeEach(async () => {
    vi.resetModules();

    // Mock fetch responses for locale files (hierarchical structure like real JSON)
    mockFetch.mockImplementation((url) => {
      const lang = url.match(/\/locales\/([a-z]+)\.json$/)?.[1];
      const data = {
        en: { menu: { start: 'Start New Game', settings: 'Settings' } },
        pt: { menu: { start: 'Iniciar Nova Partida', settings: 'Configurações' } },
      };
      if (lang && data[lang]) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve(data[lang]) });
      }
      return Promise.resolve({ ok: false, status: 404 });
    });

    // Mock localStorage
    const store = {};
    global.localStorage = {
      getItem: vi.fn((key) => (key in store ? store[key] : null)),
      setItem: vi.fn((key, value) => {
        store[key] = value;
      }),
      removeItem: vi.fn((key) => {
        delete store[key];
      }),
      clear: vi.fn(() => {
        Object.keys(store).forEach((key) => delete store[key]);
      }),
      get length() {
        return Object.keys(store).length;
      },
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('t() returns English text by default', async () => {
    const { t, init } = await import('../../src/presentation/i18n.js');
    await init();
    expect(t('menu.start')).toBe('Start New Game');
    expect(t('menu.settings')).toBe('Settings');
  });

  it('t() returns translated text after setLang', async () => {
    const { t, setLang } = await import('../../src/presentation/i18n.js');
    await setLang('pt');
    expect(t('menu.start')).toBe('Iniciar Nova Partida');
    expect(t('menu.settings')).toBe('Configurações');
  });

  it('setLang() persists language in localStorage', async () => {
    const { setLang } = await import('../../src/presentation/i18n.js');
    await setLang('pt');
    expect(localStorage.setItem).toHaveBeenCalledWith('symbolstorm-lang', 'pt');
  });

  it('init() defaults to English when no saved language', async () => {
    const { init, getCurrentLang } = await import('../../src/presentation/i18n.js');
    await init();
    expect(getCurrentLang()).toBe('en');
  });

  it('init() loads saved language from localStorage', async () => {
    const { init, getCurrentLang } = await import('../../src/presentation/i18n.js');
    global.localStorage.getItem = vi.fn(() => 'pt');
    await init();
    expect(getCurrentLang()).toBe('pt');
  });

  it('getCurrentLang() returns current language', async () => {
    const { setLang, getCurrentLang } = await import('../../src/presentation/i18n.js');
    expect(getCurrentLang()).toBe('en');
    await setLang('pt');
    expect(getCurrentLang()).toBe('pt');
  });
});
