#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

const CONFIG_PATH = resolve(__dirname, '../seo/config.json');
const PUBLIC_DIR = resolve(__dirname, '../public');

function loadConfig() {
  try {
    const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'));
    return config;
  } catch (error) {
    console.error('Error loading SEO config:', error.message);
    process.exit(1);
  }
}

function generateSitemap(config) {
  const sitemapEntries = [];
  sitemapEntries.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  sitemapEntries.push('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  
  config.pages.forEach(page => {
    sitemapEntries.push(`  <url>`);
    sitemapEntries.push(`    <loc>${config.site.url}${page.path}</loc>`);
    sitemapEntries.push(`    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>`);
    sitemapEntries.push(`    <changefreq>${page.changefreq}</changefreq>`);
    sitemapEntries.push(`    <priority>${page.priority}</priority>`);
    sitemapEntries.push(`  </url>`);
  });
  
  sitemapEntries.push('</urlset>');
  return sitemapEntries.join('\n');
}

function generateSitemapFile(config) {
  const content = generateSitemap(config);
  const sitemapPath = resolve(`${PUBLIC_DIR}/sitemap.xml`);
  writeFileSync(sitemapPath, content, 'utf8');
  console.log(`✅ Sitemap generated at ${sitemapPath}`);
}

function generateRobotsTxt(config) {
  const content = `User-agent: *
Allow: /

# Disallowed paths
Disallow: /dist/
Disallow: /node_modules/
Disallow: /coverage/
Disallow: /test-results/
Disallow: /tests/
Disallow: /__pycache__/
Disallow: *.map

Sitemap: ${config.site.url}/sitemap.xml
`;
  const robotsPath = resolve(`${PUBLIC_DIR}/robots.txt`);
  writeFileSync(robotsPath, content, 'utf8');
  console.log(`✅ robots.txt generated at ${robotsPath}`);
}

function generateLLMSFile(config) {
  const content = `# Symbolstorm - llms.txt
> Este arquivo é um índice opcional para ferramentas de IA. Não é obrigatório para indexação.

## Descrição

Symbolstorm é um jogo de ação roguelite gratuito jogado diretamente no navegador. Ele representa todo o mundo — jogador, inimigos, armas, projéteis e efeitos — usando glifos coloridos ASCII (7-bit) e Unicode (single grapheme) com renderização isométrica em Canvas 2D.

## Mecânicas

- Sobrevivência contra hordas de inimigos
- Ataques automáticos de armas (o jogador controla movimento e posicionamento)
- Sistema de experiência, níveis e upgrades
- Glyph Fusion (combinação de armas para criar armas evoluídas)
- Nove círculos de mapa inspirados no Inferno de Dante
- Elite e chefes com ataques de área telegrafados
- Música dinâmica: consonante, harmônica com tensão crescente
- Progressão permanente: Glyph Fragments, Data Cores, Corrupted Essence, e ouro entre runs

## Páginas disponíveis

- /: Página principal com o jogo
- /guide/: Guia de como jogar
- /weapons/: Armas, upgrades e Glyph Fusion
- /circles/: Os nove círculos, mapas e progressão
- /about/: História, conceito e tecnologias
- /privacy/: Política de privacidade

## Repositório

https://github.com/AugustoSavi/symbolstorm

## Tecnologias

JavaScript ES Modules, Vite, HTML5 Canvas 2D, Vitest, Playwright
`;
  const llmsPath = resolve(`${PUBLIC_DIR}/llms.txt`);
  writeFileSync(llmsPath, content, 'utf8');
  console.log(`✅ llms.txt generated at ${llmsPath}`);
}

function main() {
  console.log('🔧 Starting SEO content generation...');
  const config = loadConfig();
  generateSitemapFile(config);
  generateRobotsTxt(config);
  generateLLMSFile(config);
  console.log('✅ SEO files generated successfully!');
}

main();
