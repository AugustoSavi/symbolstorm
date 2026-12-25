/**
 * i18n helper for Symbolstorm
 * - init()                         → inicializa a língua (usa localStorage ou 'en' padrão)
 * - setLang(lang)                  → troca a língua e persiste em localStorage
 * - t(key)                         → retorna a string traduzida (suporta chaves hierárquicas)
 * - getCurrentLang()               → retorna código da língua atual (ex.: "en", "pt")
 */
let currentLang = 'en';
const translations = { en: {} };

/** Carrega o JSON da língua indicada via fetch (navegador compatível) */
async function loadTranslations(lang) {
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
  const lang = saved ? saved : 'en';
  await loadTranslations(lang);
  setLang(lang); // define a língua no contexto atual
}

/** Define a língua e persiste em localStorage */
export function setLang(lang) {
  if (!translations[lang]) {
    console.warn(`🔴  Idioma "${lang}" ainda não carregado`);
    return;
  }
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
