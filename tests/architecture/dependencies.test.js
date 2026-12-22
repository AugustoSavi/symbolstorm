import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
const source = resolve(root, 'src');
const config = resolve(root, 'config');
const allowedLayers = {
  'main.js': ['application', 'presentation', 'infrastructure'],
  domain: ['domain'],
  application: ['application', 'domain'],
  infrastructure: ['infrastructure', 'application', 'domain'],
  presentation: ['presentation', 'application'],
};

function runtimeImports(code) {
  const uncommented = code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/[^\n]*/gm, '');
  const declarations =
    /^\s*(?:import\s+(?:(?:[\w$*,\s{}]+)\s+from\s+)?|export\s+(?:\*[^\n]*?|\{[^}]*\})\s+from\s+)["']([^"']+)["']/gm;
  const dynamic = /\bimport\s*\(\s*["']([^"']+)["']/g;
  return [...uncommented.matchAll(declarations), ...uncommented.matchAll(dynamic)].map(
    (match) => match[1],
  );
}

function scanDependencies() {
  const files = readdirSync(source, { recursive: true })
    .filter((file) => /(?<!\.test)\.js$/.test(file))
    .sort();
  const graph = new Map(files.map((file) => [file, []]));
  const violations = [];
  for (const [file, edges] of graph) {
    const path = resolve(source, file);
    const layer = file.split(sep)[0];
    for (const specifier of runtimeImports(readFileSync(path, 'utf8'))) {
      const destination = resolve(dirname(path), specifier);
      if (
        specifier.startsWith('.') &&
        destination.startsWith(config + sep) &&
        destination.endsWith('.json') &&
        existsSync(destination)
      ) {
        continue;
      }
      const target = [destination, `${destination}.js`, resolve(destination, 'index.js')]
        .map((candidate) => relative(source, candidate))
        .find((candidate) => specifier.startsWith('.') && graph.has(candidate));
      if (!target || !allowedLayers[layer]?.includes(target.split(sep)[0])) {
        violations.push(`${file} → ${specifier}`);
      }
      if (target) edges.push(target);
    }
  }
  return { graph, violations };
}

function findCycle(graph, file, active = new Set(), visited = new Set()) {
  if (active.has(file)) return [...active, file].join(' → ');
  if (visited.has(file)) return null;
  active.add(file);
  for (const target of graph.get(file)) {
    const cycle = findCycle(graph, target, active, visited);
    if (cycle) return cycle;
  }
  active.delete(file);
  visited.add(file);
  return null;
}

describe('source architecture', () => {
  it('recognizes runtime imports, including re-exports, without counting JSDoc references', () => {
    expect(
      runtimeImports(`
        /** @type {import('./types.js').Port} */
        import {
          read,
        } from './read.js';
        import './setup.js';
        export { write } from './write.js';
        export * from './catalog.js';
        const load = () => import('./lazy.js');
      `),
    ).toEqual(['./read.js', './setup.js', './write.js', './catalog.js', './lazy.js']);
  });

  it('keeps runtime imports within the allowed layers and local JSON config', () => {
    expect(scanDependencies().violations).toEqual([]);
  });

  it('keeps the runtime module graph acyclic', () => {
    const { graph } = scanDependencies();
    const visited = new Set();
    for (const file of graph.keys()) {
      expect(findCycle(graph, file, new Set(), visited), `Cycle starting from ${file}`).toBeNull();
    }
  });
});
