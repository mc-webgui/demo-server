import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Every .html in pages/ is a page of its own.
const pages = resolve(import.meta.dirname, 'pages');
const input = Object.fromEntries(
  readdirSync(pages).filter((f) => f.endsWith('.html')).map((f) => [f.replace(/\.html$/, ''), resolve(pages, f)]),
);

export default defineConfig({
  root: pages,
  base: './',
  build: { outDir: resolve(import.meta.dirname, 'dist'), emptyOutDir: true, rollupOptions: { input } },
});
