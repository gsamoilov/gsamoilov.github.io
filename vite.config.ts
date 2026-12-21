import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  // /study is a separate site of its own: its own page, styles and script
  build: { target: 'es2022', rollupOptions: { input: { main: 'index.html', study: 'study.html' } } },
  // tests/deno runs under Deno (Edge Function logic), not Vitest
  test: { exclude: ['node_modules/**', 'tests/deno/**'] },
});
