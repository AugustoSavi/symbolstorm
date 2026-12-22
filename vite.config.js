import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    sourcemap: true,
    minify: 'esbuild',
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
