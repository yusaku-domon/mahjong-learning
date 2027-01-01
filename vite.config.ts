import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Project Pages serves the build under /mahjong-learning/.
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
});
