#!/usr/bin/env node

import { readFileSync, existsSync } from 'fs';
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

function validateSitemap(config) {
  const sitemapPath = resolve(`${PUBLIC_DIR}/sitemap.xml`);
  try {
    const content = readFileSync(sitemapPath, 'utf-8');
    const lines = content.split('\n');
    const urls = [];
    
    // Find all <loc> values following each <url> block.
    let urlIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim().startsWith('<url>')) {
        urlIndex = i;
      } else if (lines[i].trim().startsWith('<loc>')) {
        const locMatch = lines[i].match(/<loc>(.*?)<\/loc>/);
        if (locMatch) {
          urls.push(locMatch[1]);
        }
      }
    }
    
    const expected = config.pages.map(page => config.site.url + page.path);
    const missing = expected.filter(expectedUrl => !urls.includes(expectedUrl));
    const extra = urls.filter(url => !expected.includes(url));
    
    if (missing.length > 0) {
      console.error(`❌ Missing URLs in sitemap: ${missing.length}`);
      missing.forEach(url => console.error(`  - ${url}`));
      return false;
    }
    
    if (extra.length > 0) {
      console.error(`❌ Extra URLs in sitemap: ${extra.length}`);
      extra.forEach(url => console.error(`  - ${url}`));
      return false;
    }
    
    console.log(`✅ Sitemap validation passed (${urls.length} URLs)`);
    return true;
  } catch (error) {
    console.error('Error reading sitemap:', error.message);
    return false;
  }
}

function validateRobotsTxt() {
  const robotsPath = resolve(`${PUBLIC_DIR}/robots.txt`);
  try {
    const content = readFileSync(robotsPath, 'utf-8');
    const lines = content.split('\n');
    
    // Check for required Sitemap line
    let hasSitemap = false;
    for (const line of lines) {
      if (line.trim().startsWith('Sitemap:') && line.includes('http')) {
        hasSitemap = true;
        break;
      }
    }
    
    if (!hasSitemap) {
      console.error('❌ Sitemap reference missing in robots.txt');
      return false;
    }
    
    console.log('✅ robots.txt validation passed');
    return true;
  } catch (error) {
    console.error('Error reading robots.txt:', error.message);
    return false;
  }
}

function validateFiles() {
  const requiredFiles = [
    'sitemap.xml',
    'robots.txt',
    'llms.txt',
    'share-image.svg'
  ];
  
  let allFound = true;
  
  for (const file of requiredFiles) {
    const filePath = resolve(`${PUBLIC_DIR}/${file}`);
    if (!existsSync(filePath)) {
      console.error(`❌ Missing file: ${file}`);
      allFound = false;
    }
  }
  
  if (!allFound) {
    console.error('❌ Some required SEO files are missing');
    return false;
  }
  
  console.log('✅ All required SEO files found');
  return true;
}

function main() {
  console.log('🔍 Starting SEO validation...');
  const config = loadConfig();
  
  const sitemapValid = validateSitemap(config);
  const robotsValid = validateRobotsTxt();
  const filesValid = validateFiles();
  
  if (sitemapValid && robotsValid && filesValid) {
    console.log('✅ All validations passed');
    process.exit(0);
  } else {
    console.error('❌ Validation failed');
    process.exit(1);
  }
}

main();
