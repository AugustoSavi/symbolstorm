/**
 * i18n helper for Symbolstorm
 * - init()                         → inicializa a língua (usa localStorage ou 'en' padrão)
 * - setLang(lang)                  → carrega traduções (se necessário), troca a língua e persiste em localStorage
 * - t(key)                         → retorna a string traduzida (suporta chaves hierárquicas)
 * - getCurrentLang()               → retorna código da língua atual (ex.: "en", "pt")
 */
let currentLang = 'en';
const translations = {};

/** Carrega o JSON da língua indicada via fetch (navegador compatível) */
export async function loadTranslations(lang) {
  if (translations[lang]) {
    return;
  }
  try {
    const response = await fetch(`/locales/${lang}.json`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    translations[lang] = await response.json();
  } catch (e) {
    console.error(`⚠️  Falha ao carregar /locales/${lang}.json`, e);
    translations[lang] = {};
  }
}

/** Inicializa o idioma (usa o salvo no localStorage ou 'en' padrão) */
export async function init() {
  const saved = localStorage.getItem('symbolstorm-lang');
  const lang = saved && ['en', 'pt'].includes(saved) ? saved : 'en';
  await loadTranslations(lang);
  currentLang = lang;
}

/** Define a língua, carrega as traduções se necessário e persiste em localStorage */
export async function setLang(lang) {
  await loadTranslations(lang);
  currentLang = lang;
  localStorage.setItem('symbolstorm-lang', lang);
}

/** Função de tradução (suporta chaves hierárquicas como "menu.start") */
export function t(key) {
  const parts = key.split('.');
  let value = translations[currentLang];
  for (const part of parts) {
    if (value === undefined) return key;
    value = value[part];
  }
  return value === undefined ? key : value;
}

/** Retorna o código da língua atual */
export function getCurrentLang() {
  return currentLang;
}
