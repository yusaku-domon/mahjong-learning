import { defineConfig } from 'vitest/config';
import { offline } from './tools/offline.ts';

export default defineConfig({
  // Project Pages serves the build under /mahjong-learning/.
  base: './',
  plugins: [offline()],
  test: { include: ['tests/**/*.test.ts'] },
});
