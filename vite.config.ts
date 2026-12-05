import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Относительные пути — статическую сборку можно разместить в любой папке сайта.
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
