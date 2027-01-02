import { defineConfig } from 'vitest/config';
import { offline } from './tools/offline.ts';

export default defineConfig({
  // Project Pages serves the build under /mahjong-learning/.
  base: './',
  plugins: [offline()],
  // Some tests play whole hands, which takes the computers of GitHub longer than the usual 5 seconds.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 20_000 },
});
