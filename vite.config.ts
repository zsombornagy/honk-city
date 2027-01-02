/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';

// Relative paths, so the build works under any GitHub Pages address.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // Some tests drive for minutes. The machine that publishes the game is several times slower than a new laptop, and
  // with the usual five seconds a test that is only slow would keep a release from going online.
  // The sidebar in tools/todo-list is tested by Claude Code itself.
  test: { testTimeout: 60_000, exclude: [...configDefaults.exclude, 'tools/**'] },
});
