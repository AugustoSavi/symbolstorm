import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  base: '/symbolstorm/',  // <-- caminho base para o site no GitHub Pages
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