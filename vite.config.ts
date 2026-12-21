import { defineConfig } from 'vitest/config';

export default defineConfig({
  // relative asset paths: the same build works at /bridge-game/ and at the /bridge-game/dev/ preview
  base: './',
  build: {
    target: 'es2022',
  },
  server: {
    open: false,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
});
