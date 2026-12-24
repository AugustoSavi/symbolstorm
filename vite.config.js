import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  base: (() => {
    const raw = process.env.VITE_BASE_PATH || '/';
    return raw.endsWith('/') ? raw : `${raw}/`;
  })(),
  build: {
    outDir: 'dist',
    sourcemap: true,
    minify: 'oxc',
    target: 'es2022',
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    open: true,
  },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
});
