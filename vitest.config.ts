import { defineConfig } from 'vitest/config';

// `npm run bench` sets BENCH=1 and runs the timing files in bench/ instead of the tests.
export default defineConfig({
  test: {
    include: process.env.BENCH ? ['bench/**/*.bench.ts'] : ['tests/**/*.test.ts'],
    testTimeout: 60000,
  },
});
